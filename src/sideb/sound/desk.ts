import { backwards, loaded } from "../files";
import { MOST_FX, REST, autoOf, heard, lineAt, notesIn, tickSeconds, warp, type Auto, type Effect, type Layer, type Part, type Piece } from "../model";
import { CLOSED, OPEN, pad } from "./drums";
import { noise, seeded, fall, filter } from "./dsp";
import { Unit, effectOf, type Slice } from "./fx";
import { Knobs } from "./knobs";
import { isWide, play, toneOf, type Sample, type Voice } from "./tones";
import { turned } from "./dials";

/*
  THE MIXING DESK
  Every layer has a strip: tone, its chain of effects, left and right, loudness,
  then a little to the room and to the echo. All of them meet in the master,
  which has a chain of its own. The same desk plays live and makes the file.
*/
export type Knob = "vol" | "pan" | "tone" | "room" | "echo";
export type Sound = { buffer: AudioBuffer; /** Seconds of the original for each second of this one. */ speed: number; /** How fast it is played. */ rate: number; gain: number };
const RAMP = 0.012;
/** Three quarters up is the level it was made at. */
export const loudness = (v: number) => (v / 0.75) ** 2;
export const decibels = (v: number) => (v <= 0.001 ? -Infinity : 40 * Math.log10(v / 0.75));

const rooms = new Map<number, AudioBuffer>();
function room(sr: number) {
  let b = rooms.get(sr);
  if (!b) {
    b = new AudioBuffer({ numberOfChannels: 2, length: Math.floor(sr * 1.9), sampleRate: sr });
    for (let c = 0; c < 2; c++) { const x = noise(sr, 1.9, seeded(41 + c)); fall(x, sr, 1.7, 0.004); filter(x, sr, "low", 5200); filter(x, sr, "high", 220); b.copyToChannel(x.subarray(0, b.length) as Float32Array<ArrayBuffer>, c); }
    rooms.set(sr, b);
  }
  return b;
}
const cuts = new Map<string, AudioBuffer>();
function padBuffer(kit: string, i: number, sr: number) { const k = `${kit}${i}/${sr}`; let b = cuts.get(k); if (!b) { const x = pad(kit, i, sr); b = new AudioBuffer({ length: x.length, numberOfChannels: 1, sampleRate: sr }); b.copyToChannel(x as Float32Array<ArrayBuffer>, 0); cuts.set(k, b); } return b; }
/** What one drum pad plays: the kit's own sound, another kit's, or one from this device. */
export function padSound(l: Layer, p: number, sr: number): { buffer: AudioBuffer; from: number; to: number; gain: number } | null {
  const x = l.pads?.[p];
  if (x?.own) { const f = loaded(x.own.file); return f ? { buffer: f.buffer, from: x.own.from, to: Math.min(f.buffer.duration, x.own.to), gain: f.gain } : null; }
  if (p > 9 && !x?.kit) return null;
  const buffer = padBuffer(x?.kit ?? l.sound, x?.kit ? x.pad ?? 0 : p, sr);
  return { buffer, from: 0, to: buffer.duration, gain: 1 };
}
export function sampleOf(l: Layer): Sample | null { const o = l.own, f = o && loaded(o.file); return o && f ? { buffer: f.buffer, from: o.from, to: Math.min(f.buffer.duration, o.to), key: o.key, loop: o.loop, gain: f.gain } : null; }

/** Pads that stand somewhere, or bring stereo of their own, put the whole kit in stereo. */
const spreads = (l: Layer) => Object.values(l.pads ?? {}).some((x) => x.own || (x.pan ?? 0.5) !== 0.5);
const isMono = (l: Layer) => (l.kind === "drums" ? !spreads(l) : l.kind === "tone" && (l.own ? loaded(l.own.file)?.buffer.numberOfChannels === 1 : !isWide(toneOf(l.sound), l.patch)));

/** Holds the top down so many layers together never break up. */
export function master(ctx: BaseAudioContext, to: AudioNode) {
  const input = ctx.createGain(), c = ctx.createDynamicsCompressor(), out = ctx.createGain();
  input.gain.value = 0.62; c.threshold.value = -8; c.knee.value = 8; c.ratio.value = 10; c.attack.value = 0.003; c.release.value = 0.14;
  input.connect(c).connect(out).connect(to);
  return { input, out };
}

/** Effects one after another. Only what changed is taken apart. */
class Chain {
  readonly in: GainNode; readonly out: GainNode; private units = new Map<number, Unit>(); private order = "";
  constructor(private ctx: BaseAudioContext) { this.in = ctx.createGain(); this.out = ctx.createGain(); this.in.connect(this.out); }
  /** A sound from one point in the middle is a little quieter on each side. With effects on, that is done here, so adding one never makes a layer louder. */
  sync(fx: readonly Effect[], bpm: number, t: number, moving: (id: number, i: number) => boolean, mono = false) {
    const on = fx.filter((e) => e.on && effectOf(e.kind)).slice(0, MOST_FX), order = on.map((e) => `${e.id}${e.kind}`).join();
    this.in.channelCount = 2; this.in.channelCountMode = order ? "explicit" : "max"; this.in.gain.value = order && mono ? Math.SQRT1_2 : 1;
    if (order !== this.order) {
      this.order = order; this.in.disconnect(); for (const u of this.units.values()) u.out.disconnect();
      for (const [id, u] of this.units) if (!on.some((e) => e.id === id && e.kind === u.def.id)) { u.drop(); this.units.delete(id); }
      let at: AudioNode = this.in;
      for (const e of on) { let u = this.units.get(e.id); if (!u) this.units.set(e.id, (u = new Unit(effectOf(e.kind)!, this.ctx, e.v, bpm))); at.connect(u.in); at = u.out; }
      at.connect(this.out);
    }
    for (const e of on) this.units.get(e.id)!.set(e.v, bpm, t, (i) => moving(e.id, i));
  }
  get(id: number) { return this.units.get(id); }
  get follows() { return [...this.units.values()].some((u) => u.def.id === "pump"); }
  run(s: Slice) { for (const u of this.units.values()) u.run?.(s, u.live); }
  still(t: number) { for (const u of this.units.values()) u.still(t); }
  drop() { for (const u of this.units.values()) u.drop(); this.in.disconnect(); this.out.disconnect(); }
}
type Strip = { in: GainNode; chain: Chain; knobs: Knobs<Knob>; gate: GainNode; meter: AnalyserNode | null; voice?: { all: GainNode; sides: GainNode }; open: Voice | null; last: { key: number; voice: Voice } | null };
const SETS: Record<Knob, (l: Layer) => number> = { vol: (l) => l.vol, pan: (l) => (l.pan + 1) / 2, tone: (l) => (l.tone + 1) / 2, room: (l) => l.room, echo: (l) => l.echo }, KNOBS = Object.keys(SETS) as Knob[];

export class Desk {
  /** Where every layer meets, before the master's effects. */
  readonly bus: GainNode;
  private strips = new Map<number, Strip>(); private piece: Piece | null = null; private riding = false;
  private verb: ConvolverNode; private delay: DelayNode; private chain: Chain; private knobs = new Knobs<"vol">();
  private live = new Set<Voice>();
  /** Controls a hand is moving right now, and those it has just let go. Lines and settings wait for it. */
  private grips = new Set<string>(); private loose = new Set<string>();
  private songs = new Set<{ src: AudioBufferSourceNode; g: GainNode; end: number }>();
  constructor(readonly ctx: BaseAudioContext, to: AudioNode, private metered = false) {
    this.bus = ctx.createGain(); this.chain = new Chain(ctx); const vol = ctx.createGain(); this.bus.connect(this.chain.in); this.chain.out.connect(vol).connect(to); this.knobs.tie("vol", vol.gain, loudness, REST.vol);
    this.verb = ctx.createConvolver(); this.verb.buffer = room(ctx.sampleRate); const wet = ctx.createGain(); wet.gain.value = 0.9; this.verb.connect(wet).connect(this.bus);
    this.delay = ctx.createDelay(2); const back = ctx.createGain(), lp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter(), echo = ctx.createGain();
    back.gain.value = 0.38; lp.type = "lowpass"; lp.frequency.value = 3600; hp.type = "highpass"; hp.frequency.value = 260; echo.gain.value = 0.8;
    this.delay.connect(lp).connect(hp).connect(back).connect(this.delay); hp.connect(echo).connect(this.bus);
  }

  /** Brings every strip in line with the piece. What a line is moving is left to the line. */
  sync(p: Piece, now = 0) {
    this.piece = p;
    const on = heard(p), smooth = now > 0, to = (x: AudioParam, v: number) => { if (smooth) x.setTargetAtTime(v, now, RAMP); else x.value = v; }, m = p.master ?? REST;
    const moving = (autos: readonly Auto[] | undefined) => (id: number, i: number) => this.riding && !!autoOf(autos, `fx:${id}:${i}`);
    to(this.delay.delayTime, Math.min(1.9, (60 / p.bpm) * 0.75));
    for (const [id, s] of this.strips) if (!p.layers.some((l) => l.id === id)) { s.gate.gain.setTargetAtTime(0, now, RAMP); this.strips.delete(id); setTimeout(() => { s.gate.disconnect(); s.chain.drop(); }, 200); }
    for (const l of p.layers) {
      const s = this.strip(l);
      for (const k of KNOBS) if (!this.grips.has(`${l.id}:${k}`) && (!this.riding || !autoOf(l.autos, k))) s.knobs.set(k, SETS[k](l), now);
      to(s.gate.gain, on(l) ? 1 : 0); s.chain.sync(l.fx ?? [], p.bpm, now, moving(l.autos), isMono(l));
      if (s.voice) { to(s.voice.all.gain, l.song!.voice ? 1 : 0); to(s.voice.sides.gain, l.song!.voice ? 0 : 1); }
    }
    if (!this.riding || !autoOf(m.autos, "vol")) this.knobs.set("vol", m.vol, now);
    this.chain.sync(m.fx, p.bpm, now, moving(m.autos));
  }
  private strip(l: Layer) {
    const old = this.strips.get(l.id);
    if (old) return old;
    const c = this.ctx, g = () => c.createGain(), b = (type: BiquadFilterType) => { const f = c.createBiquadFilter(); f.type = type; f.Q.value = 0.6; return f; }, top = c.sampleRate / 2.05;
    const s: Strip = { in: g(), chain: new Chain(c), knobs: new Knobs(), gate: g(), meter: null, open: null, last: null }, low = b("lowpass"), high = b("highpass"), pan = c.createStereoPanner(), vol = g(), room = g(), echo = g();
    s.gate.gain.value = 0;
    if (l.kind === "song") {
      // A singer stands in the middle. What differs between left and right stays, with the bass and the air put back.
      const all = g(), sides = g(), sum = g(), split = c.createChannelSplitter(2), join = c.createChannelMerger(2), mono = g(), half = (v: number) => { const x = g(); x.gain.value = v; return x; };
      s.in.channelCount = 2; s.in.channelCountMode = "explicit"; s.in.connect(all).connect(sum); s.in.connect(split);
      ([[0, 0.5, 0], [1, -0.5, 0], [0, -0.5, 1], [1, 0.5, 1]] as const).forEach(([from, v, to]) => { const x = half(v); split.connect(x, from); x.connect(join, 0, to); });
      mono.channelCount = 1; mono.channelCountMode = "explicit"; const l1 = b("lowpass"), l2 = b("lowpass"), h1 = b("highpass"); l1.frequency.value = l2.frequency.value = 130; h1.frequency.value = 9500;
      s.in.connect(mono); mono.connect(l1).connect(l2).connect(sides); mono.connect(h1).connect(sides); join.connect(sides); sides.connect(sum); sum.connect(low);
      s.voice = { all, sides };
    } else s.in.connect(low);
    const t = (v: number) => v * 2 - 1, tie = (k: Knob, p: AudioParam, f: (v: number) => number) => s.knobs.tie(k, p, f, SETS[k](l));
    tie("tone", low.frequency, (v) => (t(v) < 0 ? 180 * (top / 180) ** (1 + t(v)) : top)); tie("tone", high.frequency, (v) => (t(v) > 0 ? 20 * 90 ** t(v) : 10)); tie("pan", pan.pan, t); tie("vol", vol.gain, loudness); tie("room", room.gain, (v) => v ** 1.5); tie("echo", echo.gain, (v) => v ** 1.4 * 0.9);
    low.connect(high).connect(s.chain.in); s.chain.out.connect(pan).connect(vol).connect(s.gate).connect(this.bus);
    s.gate.connect(room).connect(this.verb); s.gate.connect(echo).connect(this.delay);
    if (this.metered) { s.meter = c.createAnalyser(); s.meter.fftSize = 512; s.gate.connect(s.meter); }
    this.strips.set(l.id, s);
    return s;
  }
  meter(id: number) { return this.strips.get(id)?.meter ?? null; }
  /** How hard a compressor or limiter is working, in decibels. */
  held(id: number, layer: number | null) { const u = (layer === null ? this.chain : this.strips.get(layer)?.chain)?.get(id); return u?.held?.() ?? 0; }

  /** Everything that moves with the music, for one short stretch of it. `whole` is the piece the kicks are heard in. */
  run(from: number, to: number, at: (tick: number) => number, whole = this.piece!) {
    const p = this.piece; if (!p) return;
    const t0 = Math.max(0, at(from)), t1 = at(to), first = !this.riding, m = p.master ?? REST; this.riding = true;
    let kicks: number[] = [];
    if (this.chain.follows || [...this.strips.values()].some((s) => s.chain.follows)) { const on = heard(whole); kicks = whole.layers.filter((l) => l.kind === "drums" && on(l) && !l.pads?.[0]?.mute).flatMap((l) => [...notesIn(l, from, to)].filter((n) => n.p === 0).map((n) => Math.max(0, at(n.t)))).sort((a, b) => a - b); }
    const slice: Slice = { from, to, at: (t) => Math.max(0, at(t)), kicks };
    const lines = (who: string, autos: readonly Auto[] | undefined, chain: Chain, knob: (k: string, a: number, b: number) => void) => { for (const x of autos ?? []) if (x.on && x.dots.length && !this.grips.has(`${who}:${x.to}`)) { const a = lineAt(x.dots, from), b = lineAt(x.dots, to); if (!this.loose.delete(`${who}:${x.to}`) && !first && a === b && a === lineAt(x.dots, from - 24)) continue; const [k, id, i] = x.to.split(":"); if (k === "fx") chain.get(+id)?.slide(+i, a, b, t0, t1); else knob(k, a, b); } };
    for (const l of p.layers) { const s = this.strips.get(l.id); if (!s) continue; lines(String(l.id), l.autos, s.chain, (k, a, b) => s.knobs.slide(k as Knob, a, b, t0, t1)); s.chain.run(slice); }
    lines("", m.autos, this.chain, (_, a, b) => this.knobs.slide("vol", a, b, t0, t1)); this.chain.run(slice);
  }
  /** The next stretch starts somewhere else, so every line has to say where it is again. */
  jump() { this.riding = false; }
  /** The music has stopped: every control goes back to where it is set. */
  still(t: number) {
    this.riding = false; const p = this.piece; if (!p) return;
    for (const l of p.layers) { const s = this.strips.get(l.id); s?.knobs.still((k) => SETS[k](l), t); s?.chain.still(t); }
    this.knobs.still(() => (p.master ?? REST).vol, t); this.chain.still(t);
  }

  /** A hand takes hold of one control and moves it. */
  grip(l: Layer, k: Knob, v: number, t: number) { this.grips.add(`${l.id}:${k}`); this.strip(l).knobs.set(k, v, t); }
  ungrip(l: Layer, k: Knob, t: number) { const key = `${l.id}:${k}`; if (!this.grips.delete(key)) return; if (this.riding && autoOf(l.autos, k)) this.loose.add(key); else this.strips.get(l.id)?.knobs.set(k, SETS[k](l), t); }
  /** Another version of a layer is being tried out, so this one steps aside until then. */
  aside(id: number, from: number, to: number) { const g = this.strips.get(id)?.gate.gain, l = this.piece?.layers.find((x) => x.id === id); if (!g || !l || !heard(this.piece!)(l)) return; g.cancelScheduledValues(from); g.setTargetAtTime(0, from, RAMP); g.setTargetAtTime(1, to, RAMP); }
  back(t: number) { const p = this.piece; if (p) { const on = heard(p); for (const l of p.layers) this.strips.get(l.id)?.gate.gain.cancelScheduledValues(t).setTargetAtTime(on(l) ? 1 : 0, t, RAMP); } }

  /** One note or one hit. With no length it lasts until it is let go. */
  start(l: Layer, p: number, v: number, t: number, len: number | null): Voice {
    const s = this.strip(l); t = Math.max(0, t);
    let voice: Voice;
    if (l.kind === "drums") {
      voice = this.hit(l, s, p, v, t);
      if ((p === CLOSED || p === OPEN) && s.open && s.open.start < t) s.open.kill(t);
      if (p === OPEN) s.open = voice; else if (p === CLOSED) s.open = null;
    } else {
      const tone = toneOf(l.sound), one = (turned(l.patch, "mono") ?? 0) > 0, last = s.last;
      if (one && last && last.voice.start < t) last.voice.kill(t);
      voice = play(this.ctx, tone, p, v, t, len, s.in, { patch: l.patch, last: last?.key ?? null, own: tone.id === "own" ? sampleOf(l) : null, gone: () => this.live.delete(voice) });
      s.last = { key: p, voice };
    }
    if (voice.end > t) this.live.add(voice);
    return voice;
  }
  private hit(l: Layer, s: Strip, p: number, v: number, t: number): Voice {
    const c = this.ctx, x = l.pads?.[p], sound = x?.mute ? null : padSound(l, p, c.sampleRate);
    if (!sound) return { start: t, end: t, off: () => {}, kill: () => {} };
    const src = c.createBufferSource(), g = c.createGain(), level = 0.62 * (0.12 + 0.88 * (v / 127) ** 1.5) * sound.gain * ((x?.vol ?? 0.5) / 0.5) ** 2, rate = 2 ** (((x?.tune ?? 0.5) - 0.5) * 2), all = sound.to - sound.from, long = Math.max(0.01, all * (x?.len ?? 1) ** 2), end = t + long / rate;
    src.buffer = x?.rev ? backwards(sound.buffer) : sound.buffer; src.playbackRate.value = rate; g.gain.value = level; src.connect(g);
    if (spreads(l)) { const pan = c.createStereoPanner(); pan.pan.value = (x?.pan ?? 0.5) * 2 - 1; g.connect(pan).connect(s.in); } else g.connect(s.in);
    src.start(t, x?.rev ? sound.buffer.duration - sound.to : sound.from);
    if (long < all || x?.own) { const f = Math.min(0.03, (end - t) / 3); g.gain.setTargetAtTime(0, end - f, f / 3); }
    src.stop(end + 0.002);
    const kill = (at: number, r = 0.012) => { if (at >= voice.end) return; g.gain.cancelScheduledValues(at); g.gain.setTargetAtTime(0, at, r); try { src.stop(Math.min(end + 0.002, at + r * 7)); } catch { /* it has stopped */ } voice.end = at + r * 7; }, voice: Voice = { start: t, end, off: () => {}, kill };
    src.onended = () => { g.disconnect(); this.live.delete(voice); };
    return voice;
  }
  /** Part of a song, from a place inside it. */
  song(l: Layer, x: Part, sound: Sound, tick: number, until: number, t: number, p: Piece) {
    const spt = tickSeconds(p.bpm), k = sound.rate, sec = (a: number) => (warp(x.at + a, p.swing) - warp(x.at, p.swing)) * spt, into = sec(tick - x.at), len = sec(until - x.at) - into, whole = sec(x.len), back = !!l.song?.back;
    let from = x.from / sound.speed + into * k;
    if (back) from = sound.buffer.duration - x.from / sound.speed - (whole - into) * k;
    if (x.mute || len <= 0.01 || from >= sound.buffer.duration) return;
    t = Math.max(0, t); if (from < 0) { t -= from / k; from = 0; }
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain(), end = Math.min(t + len, t + (sound.buffer.duration - from) / k), rise = Math.max(0.004, sec(x.in ?? 0)), fall = Math.max(0.006, sec(x.out ?? 0)), level = (at: number) => sound.gain * Math.max(0, Math.min(1, at / rise, (whole - at) / fall)), put = (at: number) => g.gain.linearRampToValueAtTime(level(at), t + at - into);
    src.buffer = back ? backwards(sound.buffer) : sound.buffer; src.playbackRate.value = k; src.connect(g).connect(this.strip(l).in);
    g.gain.setValueAtTime(0, t); put(into + 0.004); for (const at of [rise, whole - fall].sort((a, b) => a - b)) if (at > into + 0.004 && t + at - into < end - 0.006) put(at); put(into + end - t - 0.006); g.gain.linearRampToValueAtTime(0, end);
    src.start(t, Math.max(0, from)); src.stop(end + 0.01);
    const me = { src, g, end }; this.songs.add(me); src.onended = () => { g.disconnect(); this.songs.delete(me); };
  }
  hushSongs(t: number) { for (const s of this.songs) { if (s.end <= t) continue; s.g.gain.cancelScheduledValues(t); s.g.gain.setTargetAtTime(0, t, 0.004); try { s.src.stop(t + 0.03); } catch { /* it has stopped */ } s.end = t; } }
  hush(t: number) { for (const v of this.live) v.kill(t); this.hushSongs(t); for (const s of this.strips.values()) s.last = null; }
}
