import { again, fit, soundOf } from "./files";
import { BEAT, END, STEP, barOf, barsOf, clamp, filesOf, notesIn, tickSeconds, unwarp, warp, type Layer, type Note, type Piece } from "./model";
import { Desk, master, type Knob } from "./sound/desk";
import { turned } from "./sound/dials";
import { isReady, struck, toneOf, type Voice } from "./sound/tones";

/*
  THE PLAYER
  Looks a moment ahead and books every note on the audio clock, so timing never
  depends on how busy the page is. It reads the piece as it goes: whatever is
  changed is heard the next time the line reaches it.
*/
const RATE = 48000, AHEAD = 0.14, HIDDEN = 1.4;
type Mark = { time: number; tick: number; spt: number; swing: number };
export type Caught = { key: string; t: number; d: number | null; p: number; v: number; /** Already on the beat. */ sure?: boolean };
/** A finger that stays down and plays in time. What it plays is asked anew for every beat. */
export type Pulse = { layer: () => Layer | null; every: number; notes: (tick: number) => readonly number[]; /** Nothing at 0. */ loud: (tick: number) => number; /** Ticks between the notes of one stroke, as a hand crosses the strings. */ spread?: number };
export type Status = "off" | "on" | "blocked" | "none";
type Host = {
  piece: () => Piece; loop: () => [number, number] | null; click: () => boolean;
  status: (s: Status) => void; playing: (v: boolean) => void; counted: () => void;
};

export class Player {
  ctx: AudioContext | null = null;
  desk: Desk | null = null;
  playing = false;
  /** Where play starts, and where the line rests when nothing plays. */
  spot = 0;
  caught: Caught[] | null = null;
  /** The same, for what is played on the water or the strings without the Record button. */
  sketch: Caught[] | null = null;
  /** While counting in, the tick the music starts on. */
  counting: number | null = null;
  /** Sound is being recorded: the piece may run on past its end. */
  taping = false;
  /** The moment the music started after the count, and every time it was held up since. */
  began = 0; readonly stalls: { at: number; by: number }[] = [];
  private out!: GainNode; private input!: AudioNode; private aside: Desk | null = null; private clicks!: GainNode; private meter!: AnalyserNode;
  private cursor = 0; private time = 0; private marks: Mark[] = []; private timer = 0; private bye = 0;
  private hands = new Map<string, Voice>(); private bins = new Float32Array(1024); private openEnd = false;
  constructor(private host: Host) {}

  /** Called inside a press, before anything is awaited, or phones stay silent. */
  wake(): AudioContext | null {
    if (this.ctx) { if (this.ctx.state !== "running") void this.ctx.resume(); return this.ctx; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC || !window.OfflineAudioContext) { this.host.status("none"); return null; }
    let ctx: AudioContext;
    try { ctx = new AC({ sampleRate: RATE, latencyHint: "interactive" }); } catch { ctx = new AC(); }
    this.ctx = ctx; void ctx.resume();
    this.mode(false);
    this.out = ctx.createGain(); this.meter = ctx.createAnalyser(); this.meter.fftSize = 1024; this.out.connect(this.meter); this.out.connect(ctx.destination);
    this.clicks = ctx.createGain(); this.clicks.gain.value = 0.5; this.clicks.connect(ctx.destination);
    this.input = master(ctx, this.out).input; this.desk = new Desk(ctx, this.input, true); this.desk.sync(this.host.piece());
    ctx.onstatechange = () => { this.host.status(ctx.state === "running" ? "on" : "blocked"); if (ctx.state !== "running" && this.playing) this.stop(); };
    setTimeout(() => { if (ctx.state !== "running") this.host.status("blocked"); }, 900);
    void this.warm(this.host.piece());
    return ctx;
  }
  /** Phones want to know whether a page only plays, or listens too. */
  mode(recording: boolean) { const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession; if (session) try { session.type = recording ? "play-and-record" : "playback"; } catch { /* as it was */ } }
  /** Something from outside is heard with the rest. */
  listen(n: AudioNode) { n.connect(this.out); }
  /** How far behind the ear is. */
  get behind() { return this.ctx ? Math.min(0.3, this.ctx.outputLatency || this.ctx.baseLatency || 0) : 0; }
  private warming = 0;
  /** Works out the notes a piece needs before they are due, a few at a time. */
  async warm(p: Piece) {
    const sr = this.ctx?.sampleRate, me = ++this.warming;
    if (!sr) return;
    for (const l of p.layers) if (l.kind === "tone") { const t = toneOf(l.sound); if (t.struck) { const up = turned(l.patch, "tune") ?? 0; for (const k of new Set(l.parts.flatMap((x) => x.notes.map((n) => n.p)))) { const m = clamp(k + up, 21, 108); if (isReady(t, m, sr)) continue; struck(t, m, sr); await new Promise((ok) => setTimeout(ok, 0)); if (me !== this.warming) return; } } }
  }

  /* ---------- transport ---------- */
  play(from = this.spot, count = false) {
    if (this.playing && this.taping && !count) return; // a recording holds the line where it is
    const ctx = this.wake();
    if (!ctx || !this.desk) return;
    clearTimeout(this.bye);
    if (this.playing) this.halt();
    const p = this.host.piece(), loop = this.host.loop(), bar = barOf(p), end = barsOf(p) * bar;
    if (loop && (from >= loop[1] || from < loop[0]) && !count) from = loop[0]; else if (!loop && !count && end && from >= end) from = 0;
    this.openEnd = (!!this.caught || this.taping) && !loop;
    this.counting = count ? from : null;
    this.playing = true; this.spot = from;
    this.cursor = count ? from - bar : from; this.time = ctx.currentTime + 0.06; this.marks = []; this.stalls.length = 0; this.began = this.time + (count ? bar * tickSeconds(p.bpm) : 0);
    this.desk.sync(p, ctx.currentTime); this.desk.jump(); this.host.playing(true);
    if (!count) this.songsFrom(this.cursor, this.time);
    this.pump(); this.timer = window.setInterval(() => this.pump(), 25);
  }
  private halt() { clearInterval(this.timer); this.playing = false; this.counting = null; const t = this.ctx!.currentTime; this.desk!.hush(t); this.desk!.still(t); for (const v of this.hands.values()) v.kill(t); this.hands.clear(); }
  /** Recording that starts while playing may run past the end of the piece. */
  arm() { this.caught = []; if (this.playing) this.openEnd = !this.host.loop(); }
  /** Stops where it is. */
  stop() { clearTimeout(this.bye); if (!this.playing) return; const at = this.counting ?? this.tick(); this.halt(); this.spot = Math.max(0, Math.floor(at)); this.host.playing(false); }
  seek(t: number) { t = Math.max(0, Math.round(t)); if (this.playing && this.counting === null) this.play(t); else if (!this.playing) this.spot = t; }

  private pump() {
    const ctx = this.ctx!, desk = this.desk!, now = ctx.currentTime, p = this.host.piece(), spt = tickSeconds(p.bpm), loop = this.host.loop(), bar = barOf(p), end = Math.max(bar, barsOf(p) * bar);
    if (this.time < now - 0.05) { const by = now + 0.03 - this.time; if (this.counting === null) this.stalls.push({ at: this.time, by }); else this.began += by; this.time = now + 0.03; } // the page was asleep
    while (this.time < now + (document.hidden ? HIDDEN : AHEAD)) {
      const m = this.marks[this.marks.length - 1];
      if (!m || m.spt !== spt || m.swing !== p.swing || Math.abs(m.time + (warp(this.cursor, p.swing) - warp(m.tick, p.swing)) * spt - this.time) > 0.0005) this.marks.push({ time: this.time, tick: this.cursor, spt, swing: p.swing });
      const from = this.cursor, stop = loop && from < loop[1] ? loop[1] : this.openEnd ? END : Math.max(end, from + 1), to = Math.min(stop, from + STEP), at = (t: number) => this.time + (warp(t, p.swing) - warp(from, p.swing)) * spt;
      if (this.counting !== null && from >= this.counting) { this.counting = null; this.songsFrom(from, this.time); this.host.counted(); }
      const quiet = this.counting !== null;
      if (!quiet) desk.run(from, to, at);
      if (!quiet) for (const l of p.layers) {
        if (l.kind === "song") { const s = soundOf(l.song!, p.bpm); if (s) for (const x of l.parts) if (x.at >= from && x.at < to && x.at !== this.begun) desk.song(l, x, s, x.at, Math.min(x.at + x.len, stop), at(x.at), p); }
        else for (const n of notesIn(l, from, to)) desk.start(l, n.p, n.v, at(n.t), at(n.t + n.d) - at(n.t));
      }
      this.begun = -1;
      if (quiet || this.host.click()) for (let t = Math.ceil(from / BEAT) * BEAT; t < to; t += BEAT) this.tap(at(t), ((t % bar) + bar) % bar === 0);
      if ((quiet || this.host.click()) && bar % BEAT) { const t = Math.ceil(from / bar) * bar; if (t < to && t % BEAT) this.tap(at(t), true); }
      this.time = at(to); this.cursor = to;
      if (to >= stop) {
        if (loop) { desk.hushSongs(this.time); desk.jump(); this.cursor = loop[0]; this.songsFrom(loop[0], this.time); continue; }
        // The end. The last notes ring out, and the line goes back to the start.
        clearInterval(this.timer); this.bye = window.setTimeout(() => { this.playing = false; this.spot = 0; this.desk?.still(this.ctx!.currentTime + 0.05); this.host.playing(false); }, Math.max(0, (this.time - now) * 1000));
        return;
      }
    }
    while (this.marks.length > 2 && this.marks[1].time < now - 1) this.marks.shift();
  }
  private begun = -1;
  /** Songs that are already under way at this place start from inside. */
  private songsFrom(t: number, time: number) {
    const p = this.host.piece(), loop = this.host.loop(), stop = loop && t < loop[1] ? loop[1] : Infinity;
    for (const l of p.layers) if (l.kind === "song") { const s = soundOf(l.song!, p.bpm); if (s) for (const x of l.parts) if (x.at <= t && x.at + x.len > t) this.desk!.song(l, x, s, t, Math.min(x.at + x.len, stop), time, p); }
    this.begun = t;
  }
  private tap(t: number, one: boolean) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.frequency.value = one ? 1760 : 1175; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(one ? 0.5 : 0.32, t + 0.001); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.05);
    o.connect(g).connect(this.clicks); o.start(t); o.stop(t + 0.06); o.onended = () => g.disconnect();
  }

  /** The tick being heard at this moment. */
  tick() {
    if (!this.playing || !this.ctx) return this.spot;
    const t = this.ctx.currentTime - this.behind;
    let m = this.marks[0]; for (const x of this.marks) if (x.time <= t) m = x;
    return m ? unwarp(warp(m.tick, m.swing) + Math.max(0, t - m.time) / m.spt, m.swing) : this.spot;
  }
  /* ---------- a finger that plays in time ---------- */
  private pulses = new Map<string, Pulse & { done: number; own: Mark; fired: boolean; last?: () => void }>(); private beat = 0;
  /** Starts at once when it is only just late for a beat, and with the next one otherwise. */
  pulse(key: string, x: Pulse) {
    const ctx = this.wake(); if (!ctx || !this.desk) return;
    const p = this.host.piece(), now = ctx.currentTime, own = { time: now + 0.004, tick: 0, spt: tickSeconds(p.bpm), swing: p.swing }; if (!this.playing) this.desk.sync(p, now);
    const at = this.playing ? this.placeAt(now) : 0, late = at - Math.floor(at / x.every) * x.every, one = { ...x, done: now, own, fired: false }; this.pulses.set(key, one);
    if (this.playing && late > 0 && late < x.every * 0.45) this.fire(one, at - late, now + 0.004, now + 0.004 + (x.every - late) * own.spt * 0.92);
    if (!this.beat) this.beat = window.setInterval(() => this.beats(), 12); this.beats();
  }
  /** The finger is gone. One that was too quick for a beat still gets the next one. */
  unpulse(key: string, done?: () => void) { const x = this.pulses.get(key); if (x && !x.fired && this.playing) { x.last = done ?? (() => {}); return; } this.drop(key); done?.(); }
  private drop(key: string) { this.pulses.delete(key); if (!this.pulses.size) { clearInterval(this.beat); this.beat = 0; } }
  private placeAt(t: number) { let m = this.marks[0]; for (const x of this.marks) if (x.time <= t) m = x; return m ? unwarp(warp(m.tick, m.swing) + Math.max(0, t - m.time) / m.spt, m.swing) : this.spot; }
  private fire(x: Pulse & { fired?: boolean }, t: number, from: number, to: number) {
    const l = x.layer(), loud = x.loud(t); if (!l || !this.desk || loud <= 0) return; const v = Math.round(clamp(loud, 1, 127)), d = Math.round(x.every * 0.92), gap = x.spread ?? 0, spt = tickSeconds(this.host.piece().bpm); x.fired = true; let i = 0;
    for (const p of x.notes(t)) { const late = i++ * gap; this.desk.start(l, p, v, from + late * spt, Math.max(0.03, to - from)); if (this.playing && this.counting === null) { const c: Caught = { key: "", t: t + late, d, p, v, sure: true }; this.caught?.push(c); this.sketch?.push({ ...c }); } }
  }
  private beats() {
    const until = this.ctx!.currentTime + (document.hidden ? 1.2 : 0.045);
    for (const [key, x] of [...this.pulses]) {
      if (x.last && (x.fired || !this.playing)) { this.drop(key); x.last(); continue; }
      const marks = this.playing ? this.marks : [x.own], a = x.done; x.done = until;
      marks.forEach((m, i) => {
        const lo = Math.max(a, m.time), hi = Math.min(until, marks[i + 1]?.time ?? Infinity); if (hi <= lo) return;
        const tick = (t: number) => unwarp(warp(m.tick, m.swing) + (t - m.time) / m.spt, m.swing), time = (t: number) => m.time + (warp(t, m.swing) - warp(m.tick, m.swing)) * m.spt;
        for (let t = Math.ceil((tick(lo) - 1e-6) / x.every) * x.every; time(t) < hi - 1e-9; t += x.every) if ((this.counting === null || t >= this.counting) && !(x.last && x.fired)) this.fire(x, t, time(t), time(t + x.every * 0.92));
      });
    }
  }
  /** Moves one control of a layer by hand. Nothing in the piece changes. */
  grip(l: Layer, k: Knob, v: number) { if (this.ctx && this.desk) this.desk.grip(l, k, v, this.ctx.currentTime); }
  ungrip(l: Layer, k: Knob) { if (this.ctx && this.desk) this.desk.ungrip(l, k, this.ctx.currentTime); }

  /** How loud everything is, from 0 to 1. */
  level(id?: number) {
    const a = id === undefined ? this.meter : this.desk?.meter(id);
    if (!a || !this.ctx) return 0;
    const n = a.fftSize; a.getFloatTimeDomainData(this.bins);
    let top = 0; for (let i = 0; i < n; i++) { const v = Math.abs(this.bins[i]); if (v > top) top = v; }
    return Math.min(1, top);
  }

  /* ---------- after a change ---------- */
  changed(was: Piece, p: Piece) {
    if (!this.desk || !this.ctx) return;
    this.desk.sync(p, this.ctx.currentTime);
    void this.warm(p);
    const songs = (x: Piece) => x.layers.filter((l) => l.kind === "song").map((l) => [l.parts, l.song]), a = songs(was), b = songs(p);
    if (a.length || b.length) {
      if (this.playing && this.counting === null && (was.bpm !== p.bpm || was.swing !== p.swing || a.length !== b.length || a.some((x, i) => x[0] !== b[i][0] || x[1] !== b[i][1]))) this.resong();
      this.fitSongs(p);
    }
  }
  private resong() { const t = this.time; this.desk!.hushSongs(this.ctx!.currentTime); this.songsFrom(this.cursor, t); }
  private fitting = 0;
  private fitSongs(p: Piece) {
    clearTimeout(this.fitting);
    this.fitting = window.setTimeout(() => { for (const l of p.layers) if (l.song) void fit(l.song, p.bpm)?.then(() => { if (this.playing && this.host.piece().bpm === p.bpm) this.resong(); }, () => {}); }, 450);
  }
  /** Opens the songs of a piece again after a refresh. Returns the ones that are missing. */
  async reopen(p: Piece) {
    const ctx = this.ctx ?? new OfflineAudioContext(2, 1, RATE), gone: string[] = [];
    for (const id of new Set(p.layers.flatMap(filesOf))) if (!(await again(ctx, id))) gone.push(id);
    this.fitSongs(p);
    return gone;
  }

  /* ---------- playing by hand ---------- */
  down(key: string, l: Layer, p: number, v = 100) {
    const ctx = this.wake();
    if (!ctx || !this.desk || l.kind === "song") return;
    this.up(key); if (!this.playing) this.desk.sync(this.host.piece(), ctx.currentTime);
    this.hands.set(key, this.desk.start(l, p, v, ctx.currentTime + 0.004, null));
    if ((this.caught || this.sketch) && this.playing) { const t = this.tick(); if (this.counting === null || t > this.counting - 40) for (const list of [this.caught, this.sketch]) list?.push({ key, t: Math.max(this.counting ?? 0, t), d: null, p, v }); }
  }
  up(key: string) {
    const v = this.hands.get(key);
    if (!v) return;
    this.hands.delete(key); v.off(this.ctx!.currentTime + 0.004);
    for (const list of [this.caught, this.sketch]) { const c = list?.filter((x) => x.key === key && x.d === null).pop(); if (!c) continue; let d = this.tick() - c.t; const loop = this.host.loop(); if (d < 0 && loop) d += loop[1] - loop[0]; c.d = Math.max(6, d); }
  }
  upAll() { for (const k of [...this.hands.keys()]) this.up(k); }
  /** How hard an effect holds the sound down, for the picture beside its settings. */
  held(id: number, layer: number | null) { return this.desk?.held(id, layer) ?? 0; }
  /** Something that isn't in the piece, to choose by ear. While the piece plays, it keeps time with it. Gives back how long it lasts, in seconds. */
  hear(l: Layer, notes: readonly Note[], loop: number, bars = 2, instead?: number) {
    const ctx = this.wake(); if (!ctx || l.kind === "song") return 0;
    this.quiet(); this.aside ??= new Desk(ctx, this.input);
    const p = this.host.piece(), spt = tickSeconds(p.bpm), now = ctx.currentTime + 0.03, from = this.playing && this.counting === null ? this.tick() % loop : 0, to = Math.min(from + barOf(p) * bars, loop), at = (t: number) => (warp(t, p.swing) - warp(from, p.swing)) * spt;
    this.aside.sync({ ...p, layers: [{ ...l, mute: false, solo: false }], master: undefined }, ctx.currentTime);
    for (const n of notes) if (n.t >= from && n.t < to) this.aside.start(l, n.p, n.v, now + at(n.t), Math.max(0.03, at(n.t + n.d) - at(n.t)));
    if (instead !== undefined) { this.desk?.aside(instead, now - 0.03, now + at(to)); this.lent = true; }
    return at(to);
  }
  private lent = false;
  /** Whatever was being tried out stops. */
  quiet() { if (!this.ctx) return; this.aside?.hush(this.ctx.currentTime); if (this.lent) { this.lent = false; this.desk?.back(this.ctx.currentTime); } }
  /** A short sound of one note, for writing by eye. */
  sample(l: Layer, p: number, v = 96) { const ctx = this.wake(); if (ctx && this.desk && l.kind !== "song" && !this.playing) this.desk.start(l, p, v, ctx.currentTime + 0.004, 0.28); }
}
