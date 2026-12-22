import { useSyncExternalStore } from "react";
import { GROOVES, keyAt, LAYERS, MONSOON, SIDE_B, VOICES, chordNote, gridOf, hz, scaleNote, type Groove, type Layer, type StationId, type Voice } from "../data";
import { Deck } from "./deck";
import { Lead, drum, impulse, loopLength, makeNoise, pluck, press, stepPos, type Hit, type LeadKind } from "./synth";
import { makeMidi } from "./midi";
import { encodeWav, findPeaks, pcm16, wavBytes, type Take } from "./wav";
import { zip } from "./zip";
import { loadWorklets, warmWorklets } from "./worklets";

export type Status = "asleep" | "starting" | "playing" | "paused" | "blocked" | "unsupported";
export type LineNote = { s: number; i: number; v: number; p: number; born: number };
export type PathPoint = { s: number; y: number; x: number };
export type WavePath = { id: number; start: number; len: number; pts: PathPoint[]; born: number };
export type SoundEvent =
  | { t: number; kind: "drum"; voice: Voice; v: number; step: number }
  | { t: number; kind: "string"; i: number; v: number; p: number; auto: boolean }
  | { t: number; kind: "groove" };

const SR = 44100;
const LOOKAHEAD = 0.12;
const RAMP = 0.005; // three of these is the 15 ms every start, stop and mute takes
const PATH_STEPS = 32;

type State = {
  status: Status; station: StationId; played: Partial<Record<StationId, true>>;
  groove: number; volume: number; muteAll: boolean; mutes: Record<Layer, boolean>;
  /** The tempo set by hand, or null for the record's own. `asked` is one still being pressed. */
  tempo: number | null; asked: number | null; click: boolean;
  fast: boolean; pitch: number; cut: boolean; beat: boolean; braked: boolean;
  grid: Uint8Array; edited: boolean; keepBeat: boolean; undo: Uint8Array | null;
  write: boolean; swing: number; kit: 0 | 1 | 2; roll: boolean;
  tone: 0 | 1 | 2; follow: boolean; octave: -1 | 0 | 1; lineLoop: boolean; lines: LineNote[];
  lead: LeadKind; echo: 0 | 1 | 2; waveLoop: boolean; paths: WavePath[];
  track: { name: string; bpm: number | null } | null; trackError: string | null;
  pulling: number | null; ready: boolean[];
  rec: { phase: "idle" | "armed" | "rolling"; bars: 8 | 16; t0: number; t1: number };
  take: Take | null; tapePlaying: boolean;
  say: string;
};

/** The two levellers every sound goes through last. */
function levels(ctx: BaseAudioContext) {
  const comp = ctx.createDynamicsCompressor(), lim = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.008; comp.release.value = 0.16;
  lim.threshold.value = -2; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.06;
  comp.connect(lim);
  return { comp, lim };
}
/** They look ahead, by an amount each browser picks, so it is measured with a single click. */
async function lagOf(sr: number) {
  const ctx = new OfflineAudioContext(1, 4096, sr), { comp, lim } = levels(ctx), b = ctx.createBuffer(1, 1, sr), s = ctx.createBufferSource();
  b.getChannelData(0)[0] = 0.5; s.buffer = b; s.connect(comp); lim.connect(ctx.destination); s.start();
  const d = (await ctx.startRendering()).getChannelData(0);
  let at = 0; for (let i = 1; i < d.length; i++) if (Math.abs(d[i]) > Math.abs(d[at])) at = i;
  return at;
}

/**
 * The sound of Side B, kept outside React. One instance for the page.
 *
 * Everything is scheduled from the deck's clock: the record is the song and
 * the timekeeper, and drums, strings and melodies ask it when a step will sound.
 */
class Engine {
  s: State = {
    status: "asleep", station: "vinyl", played: {}, groove: SIDE_B.startGroove, volume: SIDE_B.defaultVolume, muteAll: false,
    mutes: { record: false, drums: false, lines: false, waves: false },
    tempo: null, asked: null, click: false,
    fast: false, pitch: 0, cut: false, beat: true, braked: false,
    grid: gridOf(GROOVES[SIDE_B.startGroove]), edited: false, keepBeat: true, undo: null,
    write: false, swing: GROOVES[SIDE_B.startGroove].swing, kit: 1, roll: false,
    tone: 1, follow: false, octave: 0, lineLoop: false, lines: [],
    lead: 0, echo: 0, waveLoop: false, paths: [],
    track: null, trackError: null, pulling: null, ready: GROOVES.map(() => false),
    rec: { phase: "idle", bars: 8, t0: 0, t1: 0 }, take: null, tapePlaying: false, say: "",
  };
  ctx: AudioContext | null = null;
  deck: Deck | null = null;
  /** Smoothed light, 0 to about 1. Read by the record and the colour field. */
  light = { low: 0, mid: 0, high: 0, power: 0.35, colors: GROOVES[SIDE_B.startGroove].light as [string, string] };
  levels: Record<Layer, number> = { record: 0, drums: 0, lines: 0, waves: 0 };

  private version = 0;
  private subs = new Set<() => void>();
  private hears = new Set<(e: SoundEvent) => void>();
  private frames = new Set<(now: number, dt: number) => void>();
  private queue: SoundEvent[] = [];
  private raf = 0;
  private lastFrame = 0;
  private presses = new Map<string, Promise<AudioBuffer>>();
  private pressRate = SR;
  private worklet = false;
  private booting: Promise<void> | null = null;

  private noise!: AudioBuffer;
  private layer = {} as Record<Layer, GainNode>;
  private meter = {} as Record<Layer, AnalyserNode>;
  private cutGain!: GainNode; private drumIn!: GainNode; private kitFilter!: BiquadFilterNode; private kitShape!: WaveShaperNode;
  private send!: GainNode; private echoDelay!: DelayNode; private echoWet!: GainNode;
  private clear!: GainNode; private radio!: GainNode; private hiss!: GainNode; private whistle!: OscillatorNode; private whistleGain!: GainNode;
  private black!: GainNode; private tapeGain!: GainNode; private duck!: GainNode; private master!: GainNode; private out!: AudioNode;
  private mixAn!: AnalyserNode;
  private tap: AudioWorkletNode | ScriptProcessorNode | null = null;
  private partTaps: AudioWorkletNode[] = [];
  private partChunks: Record<Layer, { frame: number; pcm: Int16Array }[]> = { record: [], drums: [], lines: [], waves: [] };
  private chunks: { frame: number; l: Float32Array; r: Float32Array }[] = [];

  private nextStep = 0;
  /** Added to a deck's own step count, so two-bar loops keep their place when the record changes. */
  private songBase = 0;
  private pending: { deck: Deck; at: number; groove: number; grid: Uint8Array | null; swing: number; song: number; track: State["track"]; tempo: number | null } | null = null;
  private hits: (Hit & { step: number })[] = [];
  private openHat: Hit | null = null;
  private skip = new Set<string>();
  private held = new Map<Voice, number>();
  private strings: { src: AudioBufferSourceNode; g: GainNode }[] = [];
  private plucks = new Map<string, AudioBuffer>();
  private leads = new Map<number, Lead>();
  private pathLeads = new Map<number, Lead>();
  private pathId = 1;
  private hidden = false;
  private onView = true;
  private tapeSrc: AudioBufferSourceNode | null = null;
  private tapeStart = { at: 0, from: 0 };
  tapePos = 0;
  private bins = new Uint8Array(1024);
  private wave = new Float32Array(256);

  /* ---------- store ---------- */
  subscribe = (f: () => void) => { this.subs.add(f); return () => this.subs.delete(f); };
  snapshot = () => this.version;
  set(p: Partial<State>) { Object.assign(this.s, p); this.version++; this.subs.forEach((f) => f()); }
  onSound(f: (e: SoundEvent) => void) { this.hears.add(f); return () => { this.hears.delete(f); }; }
  /** One animation loop for all of Side B. Handlers get the audio time being heard. */
  onFrame(f: (heard: number, dt: number) => void) {
    this.frames.add(f);
    if (!this.raf) { this.lastFrame = performance.now(); this.raf = requestAnimationFrame(this.frame); }
    return () => { this.frames.delete(f); };
  }
  get groove(): Groove { return GROOVES[this.s.groove]; }
  get rate() { return (this.s.fast ? 1.35 : 1) * (1 + this.s.pitch / 100); }
  get bpm() { return (this.s.track?.bpm ?? this.s.tempo ?? this.groove.bpm) * this.rate; }
  get on() { return this.s.status === "playing"; }

  /* ---------- records ---------- */
  /** Render a groove in the background. Needs no press, so it can happen early. */
  press(i: number, bpm: number | null = null) {
    const id = `${i}:${bpm ?? ""}`;
    let p = this.presses.get(id);
    if (!p) {
      p = press(bpm ? { ...GROOVES[i], bpm } : GROOVES[i], this.pressRate).then((b) => {
        if (!bpm) { const ready = [...this.s.ready]; ready[i] = true; this.set({ ready }); }
        return b;
      });
      // A pressing at another tempo is several megabytes, so only the newest is kept.
      if (bpm) for (const k of this.presses.keys()) if (!k.endsWith(":")) this.presses.delete(k);
      this.presses.set(id, p);
    }
    return p;
  }
  private retimer = 0;
  /** A new tempo in the same key: the record is pressed again and swapped in at the next bar. */
  setTempo(v: number) {
    if (this.s.track || this.s.rec.phase !== "idle") return;
    const bpm = Math.max(60, Math.min(180, Math.round(v))), i = this.s.groove, tempo = bpm === GROOVES[i].bpm ? null : bpm;
    if (!this.ctx) { this.set({ tempo }); return; }
    this.set({ asked: bpm });
    clearTimeout(this.retimer);
    this.retimer = window.setTimeout(async () => {
      const id = ++this.pullId, buffer = await this.press(i, tempo);
      await this.booting;
      if (id !== this.pullId) return;
      this.waiting = { buffer, groove: i, track: null, tempo, same: true };
      this.commit();
    }, 220);
  }

  /* ---------- power ---------- */
  power() {
    if (this.s.status === "unsupported") return;
    if (this.ctx) { if (!this.on) this.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC || !window.OfflineAudioContext) { this.set({ status: "unsupported" }); return; }
    // Created inside the press itself, before anything is awaited.
    let ctx: AudioContext;
    try { ctx = new AC({ sampleRate: SR, latencyHint: "interactive" }); } catch { ctx = new AC(); }
    this.ctx = ctx;
    void ctx.resume();
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "playback";
    this.build(ctx);
    this.crackle(0.4);
    this.set({ status: "starting", say: "Side B is on" });
    this.lastFrame = performance.now();
    if (!this.raf) this.raf = requestAnimationFrame(this.frame);
    this.booting = this.boot(ctx);
    window.setTimeout(() => { if (ctx.state !== "running" && !this.hidden) this.set({ status: "blocked" }); }, 900);
    ctx.onstatechange = () => {
      if (ctx.state === "running") { if (this.s.status === "blocked" && this.deck) this.set({ status: "playing" }); }
      else if (this.on && !this.hidden && !this.suspending) this.set({ status: "paused" });
    };
    document.addEventListener("visibilitychange", this.visibility);
  }

  private async boot(ctx: AudioContext) {
    if (ctx.sampleRate !== this.pressRate) { this.pressRate = ctx.sampleRate; this.presses.clear(); }
    try { await loadWorklets(ctx); this.worklet = true; } catch { this.worklet = false; }
    this.addTap(ctx);
    void lagOf(ctx.sampleRate).then((n) => (this.lag = n), () => {});
    const i = this.s.groove, buf = await this.press(i, this.s.tempo);
    const g = GROOVES[i];
    const d = new Deck(ctx, buf, this.cutGain, this.worklet, buf.length / 64, g.swing);
    d.start(this.rate);
    this.deck = d;
    this.nextStep = 0;
    window.setInterval(this.schedule, 25);
    this.set({ status: ctx.state === "running" ? "playing" : "blocked" });
    for (let k = 1; k < 3; k++) window.setTimeout(() => void this.press((i + k) % GROOVES.length), 1500 * k);
  }

  private suspending = false;
  private async rest() {
    this.suspending = true;
    this.duck.gain.setTargetAtTime(0, this.ctx!.currentTime, this.hidden ? 0.05 : RAMP);
    await new Promise((r) => setTimeout(r, this.hidden ? 210 : 30));
    if (this.suspending) await this.ctx!.suspend();
    this.suspending = false;
  }
  pause() { if (this.on) { this.set({ status: "paused" }); void this.rest(); } }
  resume() {
    this.suspending = false;
    void this.ctx!.resume().then(() => {
      const now = this.ctx!.currentTime;
      this.queue = this.queue.filter((e) => e.t >= now);
      this.setDuck();
    });
    if (this.s.braked) { this.set({ braked: false }); this.setMotor(); }
    this.set({ status: this.deck ? "playing" : "starting" });
  }
  toggle() { if (!this.ctx || !this.on) this.power(); else this.pause(); }
  private visibility = () => {
    this.hidden = document.visibilityState === "hidden";
    if (!this.on) return;
    if (this.hidden) void this.rest();
    else this.resume();
  };
  /** Music drops to 40 percent once the console has scrolled away. */
  setOnView(v: boolean) { this.onView = v; this.setDuck(); }
  private setDuck() { this.duck?.gain.setTargetAtTime(this.onView ? 1 : 0.4, this.ctx!.currentTime, this.onView ? RAMP : 0.12); }
  /** Fade everything away and stop. Used when the checkout opens. */
  fadeOut(seconds = 0.4) {
    if (!this.on) return;
    this.duck.gain.setTargetAtTime(0, this.ctx!.currentTime, seconds / 4);
    window.setTimeout(() => { if (this.on) this.pause(); }, seconds * 1000);
  }

  /* ---------- wiring ---------- */
  private ready: { sr: number; noise: AudioBuffer; room: AudioBuffer } | null = null;
  /** Everything slow that does not need a press, done before one. */
  prepare(sampleRate = SR) {
    if (!this.ready) warmWorklets();
    if (this.ready?.sr !== sampleRate) this.ready = { sr: sampleRate, noise: makeNoise({ sampleRate }), room: impulse({ sampleRate }) };
  }
  private build(ctx: AudioContext) {
    const gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    this.prepare(ctx.sampleRate);
    this.noise = this.ready!.noise;
    const mix = gain(0.5);
    for (const l of LAYERS) {
      this.layer[l] = gain(); this.meter[l] = ctx.createAnalyser(); this.meter[l].fftSize = 256;
      this.layer[l].connect(mix); this.layer[l].connect(this.meter[l]);
    }
    this.cutGain = gain(); this.cutGain.connect(this.layer.record);

    this.drumIn = gain(); this.kitFilter = ctx.createBiquadFilter(); this.kitShape = ctx.createWaveShaper();
    this.kitFilter.type = "lowpass"; this.kitShape.oversample = "2x";
    this.drumIn.connect(this.kitFilter).connect(this.kitShape).connect(this.layer.drums);
    this.applyKit();

    const verb = ctx.createConvolver();
    // Loading the reverb takes a moment, so it comes in behind the first sound.
    window.setTimeout(() => (verb.buffer = this.ready!.room), 60);
    this.send = gain(); this.send.connect(verb).connect(mix);
    const linesWet = gain(0.25), wavesWet = gain(0.35);
    this.layer.lines.connect(linesWet).connect(this.send); this.layer.waves.connect(wavesWet).connect(this.send);
    this.echoDelay = ctx.createDelay(2); this.echoWet = gain(0);
    const fb = gain(0.35);
    this.layer.waves.connect(this.echoWet).connect(this.echoDelay); this.echoDelay.connect(fb).connect(this.echoDelay); this.echoDelay.connect(mix);

    // The radio: the same music through a small, distant speaker.
    this.clear = gain(1); this.radio = gain(0); this.black = gain(1);
    const mono = gain(); mono.channelCount = 1; mono.channelCountMode = "explicit";
    const hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter();
    hp.type = "highpass"; hp.frequency.value = 500; lp.type = "lowpass"; lp.frequency.value = 2500;
    mix.connect(this.clear).connect(this.black);
    mix.connect(mono).connect(hp).connect(lp).connect(this.radio).connect(this.black);
    this.hiss = gain(0); this.whistleGain = gain(0);
    const ns = ctx.createBufferSource(), nb = ctx.createBiquadFilter();
    ns.buffer = this.noise; ns.loop = true; nb.type = "bandpass"; nb.frequency.value = 1200; nb.Q.value = 0.6;
    ns.connect(nb).connect(this.hiss).connect(this.black); ns.start();
    this.whistle = ctx.createOscillator(); this.whistle.connect(this.whistleGain).connect(this.black); this.whistle.start();

    const { comp, lim } = levels(ctx);
    this.black.connect(comp);
    this.out = lim;
    this.mixAn = ctx.createAnalyser(); this.mixAn.fftSize = 2048; this.mixAn.smoothingTimeConstant = 0;
    this.duck = gain(this.onView ? 1 : 0.4); this.master = gain(this.s.muteAll ? 0 : this.s.volume); this.tapeGain = gain(1);
    this.bus = gain(1);
    lim.connect(this.bus).connect(this.duck); this.tapeGain.connect(this.duck);
    this.duck.connect(this.mixAn); this.duck.connect(this.master).connect(ctx.destination);
    for (const l of LAYERS) this.layer[l].gain.value = this.s.mutes[l] ? 0 : 1;
  }
  private bus!: GainNode;

  private addTap(ctx: AudioContext) {
    const take = (frame: number, l: Float32Array, r: Float32Array) => { if (this.s.rec.phase !== "idle") { this.chunks.push({ frame, l, r }); this.checkRec(); } };
    if (this.worklet) {
      const n = new AudioWorkletNode(ctx, "tap", { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 2, channelCountMode: "explicit" });
      n.port.onmessage = ({ data }) => take(data.frame, data.l, data.r);
      this.out.connect(n); n.connect(ctx.destination); // silent; keeps it running
      this.tap = n;
      // The same again for each part on its own, before the effects.
      for (const layer of LAYERS) {
        const p = new AudioWorkletNode(ctx, "tap", { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 2, channelCountMode: "explicit" });
        p.port.onmessage = ({ data }) => {
          if (this.s.rec.phase === "idle") return;
          const pcm = new Int16Array(data.l.length * 2);
          // Half volume, the level each part has in the mix.
          for (let i = 0; i < data.l.length; i++) { pcm[i * 2] = pcm16(data.l[i] * 0.5); pcm[i * 2 + 1] = pcm16(data.r[i] * 0.5); }
          this.partChunks[layer].push({ frame: data.frame, pcm });
        };
        this.layer[layer].connect(p); p.connect(ctx.destination);
        this.partTaps.push(p);
      }
    } else {
      const n = ctx.createScriptProcessor(4096, 2, 2);
      n.onaudioprocess = (e) => take(Math.round((e.playbackTime - e.inputBuffer.duration) * ctx.sampleRate), e.inputBuffer.getChannelData(0).slice(), e.inputBuffer.getChannelData(1).slice());
      this.out.connect(n); n.connect(ctx.destination);
      this.tap = n;
    }
  }

  private crackle(seconds: number) {
    const ctx = this.ctx!, t = ctx.currentTime;
    const n = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * 0.025 + (Math.random() < 0.0012 ? (Math.random() * 2 - 1) * 0.6 : 0);
    // The thump of the needle landing.
    for (let i = 0; i < 1800; i++) d[i] += Math.sin(i * 0.011) * Math.exp(-i / 420) * 0.35;
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = b; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.8, t + 0.01); g.gain.setValueAtTime(0.8, t + seconds * 0.6); g.gain.linearRampToValueAtTime(0, t + seconds);
    s.connect(g).connect(this.duck); s.start(t); s.onended = () => g.disconnect();
  }
  /** Short soft tap: a sleeve landing, a dial detent. */
  knock(f = 900, level = 0.5, len = 0.03) {
    if (!this.on) return;
    const ctx = this.ctx!, t = ctx.currentTime, s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise; lp.type = "lowpass"; lp.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.001); g.gain.exponentialRampToValueAtTime(0.001, t + len + 0.02);
    s.connect(lp).connect(g).connect(this.bus); s.start(t, Math.random()); s.stop(t + len + 0.03); s.onended = () => g.disconnect();
  }

  /* ---------- time ---------- */
  /** The audio time reaching the listener's ears right now. */
  heard() {
    const ctx = this.ctx;
    if (!ctx) return 0;
    const ts = ctx.getOutputTimestamp?.();
    if (ts?.contextTime && ts.performanceTime) return Math.min(ctx.currentTime, ts.contextTime + (performance.now() - ts.performanceTime) / 1000);
    return ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
  }
  /** The audio time that was being heard when an input event happened. */
  heardAtEvent(stamp: number) {
    const ts = this.ctx?.getOutputTimestamp?.();
    if (ts?.contextTime && ts.performanceTime) return ts.contextTime + (stamp - ts.performanceTime) / 1000;
    return this.heard() - (performance.now() - stamp) / 1000;
  }
  deckAt(t: number) { return this.pending && t >= this.pending.at ? this.pending.deck : this.deck; }
  /** Straight step count under the needle, counted from the start of this record. */
  stepAt(t: number) { return this.deckAt(t)?.stepAt(t) ?? 0; }
  /** The same count, but kept running across records, for two-bar loops. */
  songAt(t: number) { const p = this.pending; return this.stepAt(t) + (p && t >= p.at ? p.song : this.songBase); }
  get stepDur() { const d = this.deck; return d ? d.step / this.ctx!.sampleRate / this.rate : 60 / this.bpm / 4; }

  private frame = (now: number) => {
    if (!this.frames.size) { this.raf = 0; return; }
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    const t = this.heard();
    if (this.pending && t >= this.pending.at + 0.08) this.settle();
    this.queue.sort((a, b) => a.t - b.t);
    while (this.queue.length && this.queue[0].t <= t) {
      const e = this.queue.shift()!;
      if (t - e.t < 0.15 || e.kind === "groove") this.hears.forEach((f) => f(e));
    }
    this.listen(dt);
    if (this.s.tapePlaying) this.tapePos = Math.min(this.s.take!.seconds, this.tapeStart.from + (t - this.tapeStart.at));
    this.frames.forEach((f) => f(t, dt));
  };

  /** Light follows the mix: fast up, slow down. */
  private listen(dt: number) {
    const L = this.light, on = this.on || this.s.status === "starting";
    L.power += ((on ? 1 : 0.35) - L.power) * Math.min(1, dt * (on ? 5 : 3));
    const follow = (key: "low" | "mid" | "high", v: number) => { L[key] += (v - L[key]) * (1 - Math.exp(-dt / (v > L[key] ? 0.01 : 0.18))); };
    if (!on || !this.ctx) { follow("low", 0); follow("mid", 0); follow("high", 0); for (const l of LAYERS) this.levels[l] *= 0.9; return; }
    this.mixAn.getByteFrequencyData(this.bins);
    const per = this.ctx.sampleRate / 2048;
    const band = (a: number, b: number) => { let m = 0, n = 0; for (let i = Math.max(1, Math.floor(a / per)); i <= b / per; i++) { m += this.bins[i]; n++; } return m / n / 255; };
    follow("low", Math.max(0, band(30, 150) - 0.45) * 1.8); follow("mid", Math.max(0, band(150, 2000) - 0.3) * 1.7); follow("high", Math.max(0, band(2000, 10000) - 0.12) * 2);
    for (const l of LAYERS) {
      this.meter[l].getFloatTimeDomainData(this.wave);
      let p = 0;
      for (const v of this.wave) p = Math.max(p, Math.abs(v));
      this.levels[l] = p > this.levels[l] ? p : this.levels[l] * Math.exp(-dt / 0.18);
    }
  }

  /* ---------- the scheduler ---------- */
  private schedule = () => {
    const ctx = this.ctx, deck = this.deck;
    if (!ctx || !deck || ctx.state !== "running") return;
    const until = ctx.currentTime + LOOKAHEAD;
    for (let guard = 0; guard < 64; guard++) {
      let d = this.pending && this.usingNext ? this.pending.deck : deck;
      let at = d.stepTime(this.nextStep, this.swingFor(d));
      if (this.pending && !this.usingNext && at >= this.pending.at - 0.002) {
        // The next record's first step is this bar line.
        this.usingNext = true; this.nextStep = 0;
        d = this.pending.deck; at = d.stepTime(0, this.swingFor(d));
      }
      if (!(at < until)) break;
      if (at > ctx.currentTime - 0.03) this.play(this.nextStep, Math.max(at, ctx.currentTime), d);
      this.nextStep++;
    }
    this.hits = this.hits.filter((h) => h.time > ctx.currentTime - 1.2);
  };
  private usingNext = false;
  private swingFor(d: Deck) { return this.pending && d === this.pending.deck ? this.pending.swing : this.s.swing; }
  private song(step: number) { return step + (this.usingNext && this.pending ? this.pending.song : this.songBase); }

  private play(step: number, t: number, d: Deck) {
    const next = this.pending && d === this.pending.deck ? this.pending : null;
    const grid = next?.grid ?? this.s.grid, track = next ? next.track : this.s.track;
    const col = ((step % 16) + 16) % 16, song = this.song(step), gi = next?.groove ?? this.s.groove;
    if (this.s.click && col % 4 === 0 && (!track || track.bpm)) this.tick(t, col === 0);
    const drums = this.s.beat && (!track || track.bpm);
    if (drums) VOICES.forEach((voice, r) => {
      const v = grid[r * 16 + col];
      if (!v || this.skip.delete(`${step}:${voice}`)) return;
      this.strike(voice, v === 2 ? 1 : 0.7, t, step, gi);
    });
    if (this.s.roll) this.held.forEach((v, voice) => this.strike(voice, v * 0.9, t, step, gi));
    const two = ((song % PATH_STEPS) + PATH_STEPS) % PATH_STEPS;
    for (const n of this.s.lines) if (n.s === two && song > n.born) this.string(n.i, n.v, n.p, t, true, Math.floor(step / 16), gi);
    const dur = this.stepDur;
    for (const p of this.s.paths) {
      if (song < p.born) continue;
      const rel = (((two - p.start) % PATH_STEPS) + PATH_STEPS) % PATH_STEPS;
      if (rel === 0) {
        this.pathLeads.get(p.id)?.stop(t, 0.05);
        this.pathLeads.set(p.id, new Lead(this.ctx!, this.layer.waves, this.s.lead, this.waveHz(p.pts[0].y, gi), this.waveCut(p.pts[0].x), t));
      }
      const lead = this.pathLeads.get(p.id);
      if (!lead || rel > p.len) continue;
      for (const q of p.pts) if (Math.floor(q.s) === rel) { const at = t + (q.s - rel) * dur; lead.pitch(this.waveHz(q.y, gi), at); lead.cut(this.waveCut(q.x), at); }
      if (Math.floor(p.len) === rel) { lead.stop(t + (p.len - rel) * dur); this.pathLeads.delete(p.id); }
    }
  }

  private lastTick = 0;
  /** The metronome. It joins after the tape, so it is heard and never recorded. */
  private tick(t: number, one: boolean) {
    if (Math.abs(t - this.lastTick) < 0.1) return;
    this.lastTick = t;
    const ctx = this.ctx!, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "square"; o.frequency.value = one ? 1760 : 1175;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 0.001); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.045);
    o.connect(g).connect(this.duck); o.start(t); o.stop(t + 0.05); o.onended = () => g.disconnect();
  }

  /** After a change of speed, take back what was scheduled at the old speed. */
  private replan() {
    const ctx = this.ctx!, d = this.deck;
    if (!d) return;
    const soon = ctx.currentTime + 0.008;
    let first = Infinity;
    for (const h of this.hits) if (h.time > soon && h.step >= 0) { h.kill(ctx.currentTime); first = Math.min(first, h.step); }
    this.hits = this.hits.filter((h) => h.time <= soon || h.step < 0);
    this.queue = this.queue.filter((e) => !(e.kind === "drum" && e.t > soon && e.step >= 0));
    if (first < this.nextStep) this.nextStep = first;
  }
  private setMotor() {
    const want = this.s.braked ? 0 : this.rate;
    this.deck?.setMotor(want); this.pending?.deck.setMotor(want);
    this.replan();
    this.setEcho();
  }

  /* ---------- drums ---------- */
  private strike(voice: Voice, v: number, t: number, step: number, gi = this.s.groove) {
    const g = GROOVES[gi];
    if (voice === "hat" && this.openHat) { this.openHat.out.gain.setTargetAtTime(0, t, 0.004); this.openHat = null; }
    while (this.hits.length >= 24) this.hits.shift()!.kill(this.ctx!.currentTime);
    const h = drum(this.ctx!, this.drumIn, voice === "snare" || voice === "clap" ? this.send : null, this.noise, voice, v, t,
      { percHz: g.percHz, hand: gi === MONSOON, tight: this.s.kit === 2 ? 0.6 : 1 });
    if (voice === "open") this.openHat = h;
    this.hits.push(Object.assign(h, { step }));
    this.queue.push({ t, kind: "drum", voice, v, step });
  }
  /** A pad, played by hand: at once, never moved to the beat. */
  pad(voice: Voice, v: number) {
    if (!this.on) { this.power(); if (!this.ctx) return; }
    this.touch("drums");
    this.held.set(voice, v);
    this.strike(voice, v, this.ctx!.currentTime, -1);
    if (!this.s.write || !this.deck) return;
    const near = Math.round(this.stepAt(this.heard())), i = VOICES.indexOf(voice) * 16 + (((near % 16) + 16) % 16);
    const grid = this.s.grid.slice(); grid[i] = v > 0.85 ? 2 : 1;
    // Do not sound it a second time when the grid reaches the step just written.
    if (near >= this.nextStep) this.skip.add(`${near}:${voice}`);
    this.set({ grid, edited: true });
  }
  padUp(voice: Voice) { this.held.delete(voice); }
  setCell(i: number, v: number) {
    if (this.s.grid[i] === v) return;
    const grid = this.s.grid.slice(); grid[i] = v;
    this.touch("drums"); this.set({ grid, edited: true, undo: null });
  }
  setGrid(grid: Uint8Array, undo: Uint8Array | null = null) { this.touch("drums"); this.set({ grid, edited: true, undo }); }
  deal() {
    const r = Math.random, w = new Uint8Array(96), clap = r() < 0.4;
    w[0] = 2;
    for (const s of [4, 12]) w[(clap ? 5 : 1) * 16 + s] = 2;
    const off = [2, 3, 6, 7, 10, 11, 14, 15];
    const extra = (row: number, n: number, from: number[]) => { for (let k = 0; k < n; k++) { const i = row * 16 + from[Math.floor(r() * from.length)]; if (!w[i]) w[i] = r() < 0.2 ? 2 : 1; } };
    const some = () => 2 + Math.floor(r() * 3);
    extra(0, some(), [6, 7, 8, 10, 11, 14]);
    if (!clap) extra(1, 1, [7, 9, 15]);
    for (let s = 0; s < 16; s += r() < 0.3 ? 1 : 2) w[32 + s] = 1;
    extra(3, 1 + Math.floor(r() * 2), [2, 6, 10, 14]);
    extra(4, some(), off);
    this.setGrid(w);
  }
  applyKit() {
    const k = this.s.kit;
    this.kitFilter.frequency.value = k === 0 ? 6000 : 20000;
    const drive = [1.6, 0, 4][k], c = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; c[i] = drive ? Math.tanh(x * drive) / Math.tanh(drive) : x; }
    this.kitShape.curve = drive ? c : null;
  }

  /* ---------- strings ---------- */
  stringMidi(i: number, bar: number, gi = this.s.groove) {
    const g = GROOVES[gi];
    return (this.s.follow ? chordNote(g, ((bar % 4) + 4) % 4, i) : scaleNote(g, i)) + 12 * this.s.octave;
  }
  private pluckBuffer(midi: number, v: number, p: number) {
    const vb = Math.min(2, Math.floor(v * 3)), pb = Math.min(2, Math.floor(p * 6)), key = `${midi}|${vb}|${pb}|${this.s.tone}`;
    let b = this.plucks.get(key);
    if (!b) {
      b = pluck(this.ctx!, hz(midi), [0.35, 0.65, 1][vb], [0.09, 0.25, 0.46][pb], this.s.tone);
      this.plucks.set(key, b);
      if (this.plucks.size > 130) this.plucks.delete(this.plucks.keys().next().value!);
    }
    return b;
  }
  /** Prepare likely notes while idle, so a first fast strum is not late. */
  warmStrings() {
    if (!this.ctx) return;
    const jobs = Array.from({ length: 13 * 2 }, (_, k) => [k % 13, k < 13 ? 0.5 : 0.9] as const);
    const go = () => { const j = jobs.shift(); if (!j || !this.ctx) return; this.pluckBuffer(this.stringMidi(j[0], 0), j[1], 0.3); window.setTimeout(go, 6); };
    go();
  }
  private string(i: number, v: number, p: number, t: number, auto: boolean, bar: number, gi = this.s.groove) {
    const ctx = this.ctx!, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = this.pluckBuffer(this.stringMidi(i, bar, gi), v, p);
    src.detune.value = 1200 * Math.log2(this.rate);
    g.gain.value = 0.9;
    src.connect(g).connect(this.layer.lines); src.start(t);
    const one = { src, g };
    src.onended = () => { g.disconnect(); this.strings = this.strings.filter((x) => x !== one); };
    this.strings.push(one);
    if (this.strings.length > 16) { const old = this.strings.shift()!; old.g.gain.setTargetAtTime(0, ctx.currentTime, 0.003); try { old.src.stop(ctx.currentTime + 0.02); } catch { /* ended */ } }
    this.queue.push({ t, kind: "string", i, v, p, auto });
  }
  pluckString(i: number, v: number, p: number) {
    if (!this.on) this.power();
    if (!this.ctx) return;
    this.touch("lines");
    const heard = this.stepAt(this.heard());
    this.string(i, v, p, this.ctx.currentTime, false, Math.floor(heard / 16));
    if (!this.s.lineLoop || !this.deck) return;
    const born = Math.round(heard) + this.songBase, s = ((born % PATH_STEPS) + PATH_STEPS) % PATH_STEPS;
    const rest = this.s.lines.filter((n) => !(n.s === s && n.i === i));
    this.set({ lines: [...rest, { s, i, v, p, born }].slice(-48) });
  }

  /* ---------- waves ---------- */
  waveMidi(y: number, gi = this.s.groove) { return scaleNote(GROOVES[gi], 5 + Math.max(0, Math.min(10, y))); }
  private waveHz(y: number, gi?: number) { return hz(this.waveMidi(y, gi)) * this.rate; }
  private waveCut(x: number) { return 500 * 12 ** Math.max(0, Math.min(1, x)); }
  private drawing = new Map<number, { start: number; from: number; pts: PathPoint[] }>();
  waveDown(id: number, y: number, x: number) {
    if (!this.on) this.power();
    if (!this.ctx || this.leads.size >= 4) return;
    this.touch("waves");
    this.leads.set(id, new Lead(this.ctx, this.layer.waves, this.s.lead, this.waveHz(y), this.waveCut(x), this.ctx.currentTime));
    if (this.s.waveLoop && this.deck) { const from = this.stepAt(this.heard()) + this.songBase; this.drawing.set(id, { start: Math.round(from), from, pts: [{ s: 0, y, x }] }); }
  }
  waveMove(id: number, y: number, x: number, turned: boolean) {
    const l = this.leads.get(id);
    if (!l) return;
    const t = this.ctx!.currentTime;
    if (turned) l.pitch(this.waveHz(y), t);
    l.cut(this.waveCut(x), t);
    const d = this.drawing.get(id);
    if (d) { const s = this.stepAt(this.heard()) + this.songBase - d.from; if (s < PATH_STEPS - 0.5 && (turned || s - d.pts[d.pts.length - 1].s > 0.2)) d.pts.push({ s, y, x }); }
  }
  /** Returns the loop it became, if any. */
  waveUp(id: number): WavePath | null {
    const l = this.leads.get(id), d = this.drawing.get(id);
    this.leads.delete(id); this.drawing.delete(id);
    if (!l) return null;
    l.stop(this.ctx!.currentTime);
    if (!d) return null;
    const len = Math.min(PATH_STEPS - 0.5, this.stepAt(this.heard()) + this.songBase - d.from);
    if (len < 0.6) return null;
    const born = (Math.floor((d.start + len) / 16) + 1) * 16;
    const path: WavePath = { id: this.pathId++, start: ((d.start % PATH_STEPS) + PATH_STEPS) % PATH_STEPS, len, pts: d.pts, born };
    const gone = this.s.paths.length >= 4 ? this.s.paths[0] : null;
    if (gone) this.dropPath(gone.id);
    this.set({ paths: [...this.s.paths, path] });
    return path;
  }
  dropPath(id: number) {
    this.pathLeads.get(id)?.stop(this.ctx?.currentTime ?? 0); this.pathLeads.delete(id);
    this.set({ paths: this.s.paths.filter((p) => p.id !== id) });
  }
  clearPaths() { [...this.s.paths].forEach((p) => this.dropPath(p.id)); }
  setEcho() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.stepDur * (this.s.echo === 2 ? 3 : 2);
    this.echoDelay.delayTime.setTargetAtTime(Math.min(1.9, d), t, 0.05);
    this.echoWet.gain.setTargetAtTime(this.s.echo ? 0.5 : 0, t, 0.01);
  }

  /* ---------- deck controls ---------- */
  touch(id: StationId) { if (!this.s.played[id]) this.set({ played: { ...this.s.played, [id]: true } }); }
  grab() { this.touch("vinyl"); this.deck?.grab(); }
  move(samples: number) { this.deck?.move(samples); }
  drop() { this.deck?.drop(); if (this.waiting) this.commit(); }
  setSpeed(fast: boolean) { this.set({ fast }); this.setMotor(); }
  setPitch(pitch: number) { this.set({ pitch }); this.setMotor(); }
  setCut(cut: boolean) { if (this.s.cut !== cut) { this.set({ cut }); this.cutGain?.gain.setTargetAtTime(cut ? 0 : 1, this.ctx!.currentTime, 0.002); } }
  brake() {
    if (!this.on) return this.power();
    const braked = !this.s.braked;
    this.set({ braked }); this.setMotor();
    if (braked) { this.leads.forEach((l) => l.stop(this.ctx!.currentTime)); this.pathLeads.forEach((l) => l.stop(this.ctx!.currentTime + 0.5, 0.6)); this.pathLeads.clear(); }
  }
  setVolume(volume: number) { this.set({ volume: Math.max(0, Math.min(1, volume)), muteAll: false }); this.applyMaster(); }
  muteAll() { this.set({ muteAll: !this.s.muteAll }); this.applyMaster(); }
  private applyMaster() { this.master?.gain.setTargetAtTime(this.s.muteAll ? 0 : this.s.volume, this.ctx!.currentTime, RAMP); }
  mute(l: Layer) { this.set({ mutes: { ...this.s.mutes, [l]: !this.s.mutes[l] } }); this.layer[l]?.gain.setTargetAtTime(this.s.mutes[l] ? 0 : 1, this.ctx!.currentTime, RAMP); }

  /* ---------- changing the record ---------- */
  private waiting: { buffer: AudioBuffer; groove: number; track: State["track"]; tempo: number | null; same?: boolean } | null = null;
  private pullId = 0;
  async pull(i: number) {
    this.touch("crates");
    const id = ++this.pullId;
    clearTimeout(this.retimer);
    this.set({ pulling: i, asked: null });
    if (!this.ctx) this.power();
    const buffer = await this.press(i);
    await this.booting;
    if (id !== this.pullId) return;
    this.waiting = { buffer, groove: i, track: null, tempo: null };
    this.commit();
  }
  /** Hand over at the next bar line, through a short crossfade. */
  private commit() {
    const w = this.waiting, ctx = this.ctx, old = this.deck;
    if (!w || !ctx || !old) return;
    if (old.held) return; // not out from under someone's hand
    if (this.pending) { window.setTimeout(() => this.commit(), 60); return; }
    const g = GROOVES[w.groove], baked = w.track ? 0.5 : g.swing, swing = w.same ? this.s.swing : baked;
    const stopped = this.s.braked || ctx.state !== "running" || Math.abs(old.motorAt(ctx.currentTime) - this.rate) > 0.004;
    if (stopped && !this.s.braked && ctx.state === "running") { window.setTimeout(() => this.commit(), 60); return; }
    this.waiting = null;
    const grid = w.same || (this.s.edited && this.s.keepBeat) ? null : gridOf(g);
    const next = new Deck(ctx, w.buffer, this.cutGain, this.worklet, w.track ? loopLength(g.bpm, ctx.sampleRate) / 64 : w.buffer.length / 64, baked);
    const LEAD = 0.06;
    let at: number, song = 0;
    if (stopped) { at = ctx.currentTime + LEAD + 0.02; }
    else {
      let bar = Math.ceil(old.stepAt(ctx.currentTime + LOOKAHEAD + LEAD + 0.04) / 16);
      if (w.track) at = ctx.currentTime + LOOKAHEAD + LEAD + 0.04;
      else { at = old.timeOf(old.origin + bar * 16 * old.step); while (at < ctx.currentTime + LEAD + 0.02) at = old.timeOf(old.origin + ++bar * 16 * old.step); }
      song = this.songBase + bar * 16;
    }
    next.gain.gain.setValueAtTime(0, at - LEAD); next.gain.gain.linearRampToValueAtTime(1, at + LEAD);
    old.gain.gain.setValueAtTime(1, at - LEAD); old.gain.gain.linearRampToValueAtTime(0, at + LEAD);
    next.cue(this.rate, at, LEAD);
    if (this.s.braked) next.setMotor(0);
    this.pending = { deck: next, at, groove: w.groove, grid, swing, song, track: w.track, tempo: w.tempo };
    this.usingNext = false;
    this.queue.push({ t: at, kind: "groove" });
    if (this.s.braked) this.resume();
  }
  private settle() {
    const p = this.pending!;
    this.deck?.end(0.2);
    if (!this.usingNext) { this.nextStep = 0; }
    this.usingNext = false; this.pending = null; this.deck = p.deck; this.songBase = p.song;
    this.light.colors = GROOVES[p.groove].light;
    this.set({ groove: p.groove, swing: p.swing, track: p.track, tempo: p.tempo, asked: null, pulling: null, ...(p.grid ? { grid: p.grid, edited: false } : {}), beat: p.track ? this.s.beat : true,
      say: p.track ? `Playing ${p.track.name}` : p.groove === this.s.groove && !this.s.track ? `${Math.round((p.tempo ?? GROOVES[p.groove].bpm) * this.rate)} beats a minute` : `Now playing ${GROOVES[p.groove].name}` });
    this.setEcho();
    if (this.s.station === "lines") this.warmStrings();
  }

  /* ---------- the visitor's own track ---------- */
  async load(file: File) {
    if (!this.ctx) this.power();
    this.set({ trackError: null });
    try {
      const all = await this.ctx!.decodeAudioData(await file.arrayBuffer());
      const n = Math.min(all.length, all.sampleRate * 240), ch = Math.min(2, all.numberOfChannels);
      const buffer = new AudioBuffer({ numberOfChannels: ch, length: n, sampleRate: all.sampleRate });
      for (let c = 0; c < ch; c++) buffer.copyToChannel(all.getChannelData(c).subarray(0, n), c);
      await this.booting;
      this.touch("vinyl");
      this.waiting = { buffer, groove: this.s.groove, track: { name: file.name.replace(/\.[^.]+$/, "").slice(0, 40), bpm: null }, tempo: null };
      this.commit();
    } catch { this.set({ trackError: "That file would not play. Try MP3 or WAV." }); }
  }
  eject() { this.taps = []; void this.pull(this.s.groove); }
  private taps: number[] = [];
  tapTempo(stamp: number) {
    const t = this.heardAtEvent(stamp), d = this.deck;
    if (!d || !this.s.track) return 0;
    if (this.taps.length && t - this.taps[this.taps.length - 1] > 2) this.taps = [];
    this.taps.push(t);
    if (this.taps.length < 4) return this.taps.length;
    const gap = (this.taps[3] - this.taps[0]) / 3, bpm = Math.max(40, Math.min(220, 60 / gap / this.rate));
    d.step = (60 / bpm / 4) * this.ctx!.sampleRate;
    d.origin = d.slipAt(this.taps[0]);
    this.nextStep = Math.ceil((d.slipAt(this.ctx!.currentTime + 0.02) - d.origin) / d.step);
    this.taps = [];
    this.set({ track: { ...this.s.track, bpm }, beat: true });
    return 4;
  }

  /* ---------- tempo game and radio ---------- */
  setBlack(dark: boolean, at?: number) {
    if (!this.ctx) return;
    const t = at ?? this.ctx.currentTime;
    this.black.gain.cancelScheduledValues(this.ctx.currentTime);
    this.black.gain.setTargetAtTime(dark ? 0 : 1, t, dark ? 0.045 : RAMP);
  }
  /** `lock` is how well a station is tuned; `clear` is 1 only on India. */
  tune(lock: number, clear: number, near: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, k = 0.03;
    this.clear.gain.setTargetAtTime(clear, t, k);
    this.radio.gain.setTargetAtTime((1 - clear) * (0.12 + 0.98 * lock), t, k);
    this.hiss.gain.setTargetAtTime((1 - clear) * (0.02 + 0.13 * (1 - lock)), t, k);
    this.whistle.frequency.setTargetAtTime(500 + 1500 * Math.min(1, near), t, k);
    this.whistleGain.gain.setTargetAtTime((1 - clear) * 0.012 * Math.sin(Math.PI * Math.min(1, lock * 1.02)), t, k);
  }
  untune() { this.tune(1, 1, 0); }

  /* ---------- tape ---------- */
  nextBar(min = 0.05) {
    const d = this.deck!, now = this.ctx!.currentTime;
    let bar = Math.ceil(d.stepAt(now + min) / 16), at = d.timeOf(d.origin + bar * 16 * d.step);
    while (at < now + min) at = d.timeOf(d.origin + ++bar * 16 * d.step);
    return Number.isFinite(at) ? at : now + min;
  }
  record() {
    const { rec } = this.s;
    if (!this.on || !this.deck) return;
    if (rec.phase === "armed") { this.tapOn(false); this.set({ rec: { ...rec, phase: "idle" }, say: "Recording cancelled" }); return; }
    if (rec.phase === "rolling") { const t1 = Math.min(rec.t1, this.nextBar()); this.set({ rec: { ...rec, t1 } }); return; }
    this.stopTape();
    // A new record or tempo on its way in goes first, so a take never changes halfway.
    if (this.s.asked !== null || this.s.pulling !== null || this.waiting || this.pending) {
      this.set({ rec: { ...rec, phase: "armed", t0: Infinity, t1: Infinity }, say: "Recording from the next bar after the change" });
      const wait = window.setInterval(() => {
        if (this.s.rec.phase !== "armed" || this.s.rec.t0 !== Infinity) return clearInterval(wait);
        if (this.s.asked !== null || this.s.pulling !== null || this.waiting || this.pending) return;
        clearInterval(wait); this.arm();
      }, 40);
      return;
    }
    this.arm();
  }
  private arm() {
    const { rec } = this.s;
    this.chunks = []; this.used = new Set(); for (const l of LAYERS) this.partChunks[l] = [];
    const t0 = this.nextBar(0.35), t1 = t0 + rec.bars * 16 * this.stepDur;
    this.tapOn(true);
    this.set({ rec: { ...rec, phase: "armed", t0, t1 }, say: `Recording ${rec.bars} bars from the next bar` });
  }
  used = new Set<StationId>();
  private tapOn(v: boolean) { if (this.tap instanceof AudioWorkletNode) this.tap.port.postMessage(v); this.partTaps.forEach((p) => p.port.postMessage(v)); }
  private checkRec() {
    const { rec } = this.s, now = this.ctx!.currentTime;
    if (rec.phase === "armed" && now >= rec.t0) this.set({ rec: { ...rec, phase: "rolling" } });
    if (rec.phase === "rolling") {
      this.used.add(this.s.station);
      const last = this.chunks[this.chunks.length - 1];
      if (last && (last.frame + last.l.length) / this.ctx!.sampleRate >= rec.t1 && !this.closing) this.closing = window.setTimeout(() => { this.closing = 0; if (this.s.rec.phase === "rolling") this.finish(); }, 90); // the parts arrive on their own lines
    }
  }
  private closing = 0;
  /** How late the mix leaves the levellers, in frames. A take is moved back by it, so it starts on the beat with its parts. */
  private lag = 0;
  /** The notes as they stand, with the key they are heard in. */
  midi() {
    const { track } = this.s, k = keyAt(this.groove, this.rate);
    return makeMidi({ groove: this.groove, bpm: this.bpm, shift: k.shift, swing: this.s.swing, grid: this.s.grid, lines: this.s.lines, paths: this.s.paths, string: (i, bar) => this.stringMidi(i, bar), own: !!track });
  }
  /** Everything for a music program in one file. */
  pack() {
    const t = this.s.take, p = t?.pack;
    if (!t || !p) return null;
    const NAME: Record<Layer, string> = { record: "record", drums: "drums", lines: "strings", waves: "melody" }, enc = new TextEncoder();
    const parts = LAYERS.flatMap((l) => (p.parts[l] ? [{ name: `${NAME[l]}.wav`, data: wavBytes(p.parts[l]!, t.sr) }] : []));
    const facts = [t.name, "", `Tempo: ${+p.bpm.toFixed(2)} BPM`, p.key && `Key: ${p.key}`, `Length: ${p.bars} bars of 4/4`, `Audio: WAV, 16 bit, ${t.sr / 1000} kHz`, "", "mix.wav is what you heard.", "The other WAV files are the parts alone, without echo or reverb. Start them together and they line up.", "notes.mid is four bars of the notes."].filter((x) => x !== null);
    return zip([{ name: "mix.wav", data: encodeWav(t) }, ...parts, { name: "notes.mid", data: p.midi }, { name: "about.txt", data: enc.encode(facts.join("\r\n")) }]);
  }
  private finish() {
    const { rec } = this.s, sr = this.ctx!.sampleRate, a = Math.round(rec.t0 * sr), n = Math.max(1, Math.round((rec.t1 - rec.t0) * sr));
    const l = new Float32Array(n), r = new Float32Array(n);
    for (const c of this.chunks) {
      const off = c.frame - a - this.lag, from = Math.max(0, -off), to = Math.min(c.l.length, n - off);
      if (to > from) { l.set(c.l.subarray(from, to), off + from); r.set(c.r.subarray(from, to), off + from); }
    }
    const f = Math.floor(sr * 0.005);
    for (let i = 0; i < f; i++) { const g = i / f; l[i] *= g; r[i] *= g; l[n - 1 - i] *= g; r[n - 1 - i] *= g; }
    this.chunks = []; this.tapOn(false);
    const parts: Partial<Record<Layer, Int16Array<ArrayBuffer>>> = {};
    if (this.partTaps.length) for (const layer of LAYERS) {
      const out = new Int16Array(n * 2);
      let loud = 0;
      for (const c of this.partChunks[layer]) {
        const off = c.frame - a, from = Math.max(0, -off), to = Math.min(c.pcm.length / 2, n - off);
        if (to > from) { const bit = c.pcm.subarray(from * 2, to * 2); out.set(bit, (off + from) * 2); for (let i = 0; i < bit.length; i += 8) loud = Math.max(loud, Math.abs(bit[i])); }
      }
      this.partChunks[layer] = [];
      if (loud > 30) parts[layer] = out; // a silent part is left out
    }
    const key = keyAt(this.groove, this.rate), bars = Math.round((rec.t1 - rec.t0) / (this.stepDur * 16));
    const pack = { bpm: this.bpm, key: this.s.track ? null : key.name + (Math.abs(key.cents) > 2 ? `, ${Math.abs(key.cents)} cents ${key.cents > 0 ? "sharp" : "flat"}` : ""), bars, midi: this.midi(), parts };
    const NAMES: Partial<Record<StationId, string>> = { vinyl: "Scratched", drums: "Hands On", lines: "Strung", waves: "Drawn", tempo: "In the Dark", india: "Tuned In" };
    const how = [...this.used].map((u) => NAMES[u]).filter(Boolean).pop() ?? "Untouched";
    const name = `${this.s.track?.name ?? this.groove.name}, ${how}`.slice(0, 28);
    this.touch("tape"); this.tapePos = 0;
    this.set({ take: { l, r, sr, seconds: n / sr, name, peaks: findPeaks(l, r, 220), file: this.groove.name, ...(this.partTaps.length ? { pack } : {}) }, rec: { ...rec, phase: "idle" }, station: "tape", say: `Recorded ${Math.round(n / sr)} seconds` });
  }
  playTape() {
    const { take } = this.s, ctx = this.ctx;
    if (!take || !ctx) return;
    if (this.s.tapePlaying) return this.stopTape();
    if (!this.on) this.resume();
    if (this.tapePos >= take.seconds - 0.05) this.tapePos = 0;
    const b = new AudioBuffer({ numberOfChannels: 2, length: take.l.length, sampleRate: take.sr });
    b.copyToChannel(take.l as Float32Array<ArrayBuffer>, 0); b.copyToChannel(take.r as Float32Array<ArrayBuffer>, 1);
    const s = ctx.createBufferSource(), t = ctx.currentTime + 0.03;
    s.buffer = b; s.connect(this.tapeGain);
    this.bus.gain.setTargetAtTime(0, ctx.currentTime, RAMP);
    this.tapeGain.gain.cancelScheduledValues(0); this.tapeGain.gain.setValueAtTime(1, t);
    s.start(t, this.tapePos);
    s.onended = () => { if (this.tapeSrc === s) this.stopTape(); };
    this.tapeSrc = s; this.tapeStart = { at: t, from: this.tapePos };
    this.set({ tapePlaying: true });
  }
  stopTape() {
    if (!this.tapeSrc) return;
    const s = this.tapeSrc, t = this.ctx!.currentTime;
    this.tapeSrc = null;
    this.tapeGain.gain.setTargetAtTime(0, t, RAMP); try { s.stop(t + 0.03); } catch { /* ended */ }
    this.bus.gain.setTargetAtTime(1, t + 0.02, RAMP);
    this.set({ tapePlaying: false });
  }
  /** Wind the tape by hand. Makes the sound of tape passing the head fast. */
  wind(seconds: number) {
    const { take } = this.s;
    if (!take) return;
    this.stopTape();
    this.tapePos = Math.max(0, Math.min(take.seconds, this.tapePos + seconds));
    if (this.on && Math.abs(seconds) > 0.01) this.knock(3800, Math.min(0.12, Math.abs(seconds) * 0.4), 0.03);
  }
  wav() { return this.s.take ? new Blob([encodeWav(this.s.take)], { type: "audio/wav" }) : null; }

  go(station: StationId) {
    if (station === this.s.station) return;
    if (this.s.station === "india") this.untune();
    if (this.s.station === "tempo") this.setBlack(false);
    if (this.s.station === "tape") this.stopTape();
    this.setCut(false); this.held.clear(); this.leads.forEach((l) => l.stop(this.ctx!.currentTime)); this.leads.clear(); this.drawing.clear();
    this.deck?.drop();
    this.set({ station });
  }

  /** For tests: how far each scheduled drum hit is from where the record says it belongs. */
  timing() { const d = this.deck; return d ? this.hits.filter((h) => h.step >= 0).map((h) => (h.time - d.stepTime(h.step, this.s.swing)) * 1000) : []; }
}

export const sb = new Engine();
export const useSideB = () => { useSyncExternalStore(sb.subscribe, sb.snapshot, () => 0); return sb.s; };
export { stepPos };
if (typeof window !== "undefined") (window as unknown as { sb: Engine }).sb = sb;
