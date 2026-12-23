import { BEAT, clamp, uid, type Effect } from "../model";
import { fall, filter, noise, seeded } from "./dsp";
import { Knobs } from "./knobs";
import { k, w } from "@/content/say";

/*
  THE EFFECTS
  Every effect is a row in one table: its settings, what they say, and how it is
  wired. Settings run from 0 to 1, so saving, knobs and automation treat all of
  them alike. Whatever moves with the beat is worked out from the place in the
  piece, so a file sounds exactly like what was played.
*/
export type Param = { name: string; def: number; show: (v: number) => string; /** Fixed choices in place of a range. */ pick?: readonly string[]; /** Can't move while it plays: it would have to be built again. */ fixed?: boolean };
/** A short stretch of the piece, ready to be scheduled. */
export type Slice = { from: number; to: number; at: (tick: number) => number; kicks: number[] };
type Wire = (u: Unit, ctx: BaseAudioContext, bpm: number) => void;
export type EffectDef = { id: string; name: string; about: string; group: string; params: readonly Param[]; wire: Wire };

/* ---------- what settings mean ---------- */
const exp = (a: number, b: number) => (v: number) => a * (b / a) ** v, inv = (a: number, b: number, x: number) => Math.log(x / a) / Math.log(b / a);
const freq = exp(20, 20000), atF = (x: number) => inv(20, 20000, x), gain = (v: number) => 10 ** (v / 20);
export const hzText = (f: number) => (f >= 1000 ? `${(f / 1000).toFixed(f < 10000 ? 1 : 0)} kHz` : `${Math.round(f)} Hz`), dbText = (d: number) => `${d > 0.05 ? "+" : ""}${d.toFixed(1)} dB`, msText = (s: number) => (s < 1 ? `${Math.round(s * 1000)} ms` : `${s.toFixed(1)} s`), pctText = (v: number) => `${Math.round(v * 100)}%`;
const range = (name: string, def: number, show: (v: number) => string): Param => ({ name, def, show });
const choice = (name: string, pick: readonly string[], def: number): Param => ({ name, pick, def: def / (pick.length - 1), show: (v) => w(pick[chosen(v, pick.length)]) });
export const chosen = (v: number, n: number) => clamp(Math.round(v * (n - 1)), 0, n - 1);
const mixP = (def: number) => range(k("Mix"), def, pctText), hzP = (name: string, x: number) => range(name, atF(x), (v) => hzText(freq(v)));
/** Speeds that keep to the beat, in ticks. */
const RATES = [["4 bars", BEAT * 16], ["2 bars", BEAT * 8], ["1 bar", BEAT * 4], ["1/2", BEAT * 2], ["1/4", BEAT], ["1/4 T", 64], ["1/8", BEAT / 2], ["1/8 T", 32], ["1/16", BEAT / 4], ["1/32", BEAT / 8]] as const, RATE_NAMES = [k("4 bars"), k("2 bars"), k("1 bar"), "1/2", "1/4", "1/4 T", "1/8", "1/8 T", "1/16", "1/32"];
const TIMES = [["1/32", 12], ["1/16", 24], ["1/8 T", 32], ["1/16 D", 36], ["1/8", 48], ["1/4 T", 64], ["1/8 D", 72], ["1/4", 96], ["1/4 D", 144], ["1/2", 192]] as const;
const rateP = (def: number) => choice(k("Speed"), RATE_NAMES, def), rateOf = (v: number) => RATES[chosen(v, RATES.length)][1];
/** Shapes a control can follow, from 0 to 1 over one turn. */
const SHAPES = [k("Smooth"), k("On and off"), k("Falling"), k("Rising")], shape = (n: number, x: number) => (n === 0 ? 0.5 - 0.5 * Math.cos(2 * Math.PI * x) : n === 1 ? (x < 0.5 ? 0 : 1) : n === 2 ? x : 1 - x);

/* ---------- one effect at work ---------- */
export class Unit {
  readonly in: GainNode; readonly out: GainNode;
  private knobs = new Knobs<number>();
  private nodes: AudioNode[] = []; private srcs: AudioScheduledSourceNode[] = [];
  /** Settings that can't simply slide, such as a new room. */
  fixed: { i: number[]; f: (v: number[]) => void; slow?: boolean }[] = [];
  tempo: ((bpm: number, t: number) => void) | null = null;
  /** Schedules whatever follows the beat. */
  run: ((s: Slice, v: number[]) => void) | null = null;
  /** Back to where it stands while nothing plays. */
  rest: ((t: number) => void) | null = null;
  /** How much it holds the sound down, in decibels. */
  held: (() => number) | null = null;
  v: number[]; /** The settings as they are at this point of the music. */ live: number[]; private bpm: number; private wait = 0;
  constructor(readonly def: EffectDef, readonly ctx: BaseAudioContext, v: number[], bpm: number) {
    this.in = ctx.createGain(); this.out = ctx.createGain(); this.v = def.params.map((p, i) => v[i] ?? p.def); this.live = [...this.v]; this.bpm = bpm;
    def.wire(this, ctx, bpm); for (const x of this.fixed) x.f(this.v);
  }
  add<T extends AudioNode>(n: T): T { this.nodes.push(n); return n; }
  gain(v = 1) { const g = this.add(this.ctx.createGain()); g.gain.value = v; return g; }
  biquad(type: BiquadFilterType, f: number, q = 0.707) { const b = this.add(this.ctx.createBiquadFilter()); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  lfo(i: number, f: (v: number) => number, to: AudioParam, depth: number) { const o = this.ctx.createOscillator(), g = this.gain(depth); this.tie(i, o.frequency, f); o.connect(g).connect(to); o.start(); this.srcs.push(o); return g; }
  osc(f: number) { const o = this.ctx.createOscillator(); o.frequency.value = f; o.start(); this.srcs.push(o); return o; }
  /** Lets one setting move one control. */
  tie(i: number, p: AudioParam, f: (v: number) => number) { this.knobs.tie(i, p, f, this.v[i]); }
  /** Straight through beside the wet sound, in the amount a setting gives. */
  dry(i: number) { const g = this.gain(); this.in.connect(g).connect(this.out); this.tie(i, g.gain, (v) => Math.cos((v * Math.PI) / 2)); const wet = this.gain(); wet.connect(this.out); this.tie(i, wet.gain, (v) => Math.sin((v * Math.PI) / 2)); return wet; }

  set(v: number[], bpm: number, t: number, moving: (i: number) => boolean) {
    const now = this.def.params.map((p, i) => v[i] ?? p.def), was = this.v;
    this.v = now;
    now.forEach((x, i) => { if (!moving(i)) { this.knobs.set(i, x, t); this.live[i] = x; } });
    const due = this.fixed.filter((x) => x.i.some((i) => now[i] !== was[i]));
    if (due.length) { if (due.some((x) => x.slow) && t > 0) { clearTimeout(this.wait); this.wait = window.setTimeout(() => due.forEach((x) => x.f(this.v)), 140); } else due.forEach((x) => x.f(now)); }
    if (bpm !== this.bpm) { this.bpm = bpm; this.tempo?.(bpm, t); }
    if (this.run && this.rest && now.some((x, i) => x !== was[i])) this.rest(t);
  }
  slide(i: number, a: number, b: number, t0: number, t1: number) { this.knobs.slide(i, a, b, t0, t1); this.live[i] = a; }
  /** Ends every movement and goes back to the settings themselves. */
  still(t: number) { this.live = [...this.v]; this.knobs.still((i) => this.v[i], t); this.rest?.(t); }
  drop() { clearTimeout(this.wait); for (const s of this.srcs) s.stop(); for (const n of [this.in, this.out, ...this.nodes, ...this.srcs]) n.disconnect(); }
}
/** Moves controls dot to dot while the piece plays, and lets them settle when it stops. */
function ride(u: Unit, on: readonly (readonly [p: AudioParam, rest: number])[], plan: (s: Slice, v: number[], put: (i: number, value: number, time: number) => void) => void, over?: () => void) {
  let armed = false;
  u.run = (s, v) => { if (!armed) { armed = true; for (const [p, rest] of on) p.setValueAtTime(rest, s.at(s.from)); } plan(s, v, (i, value, time) => on[i][0].linearRampToValueAtTime(value, time)); };
  u.rest = (t) => { armed = false; over?.(); for (const [p, rest] of on) { p.cancelScheduledValues(t); p.setTargetAtTime(rest, t, 0.02); } };
}
/** Every moment in a stretch that gets a dot. */
const dots = (s: Slice, f: (tick: number, time: number) => void) => { for (let t = Math.ceil(s.from / 3) * 3; t < s.to; t += 3) f(t, s.at(t)); };

/** Browsers make up for a compressor's work on their own. This takes that back, so its Level is the only level. */
const plainly = (t: number, r: number, knee: number) => gain(0.6 * (t + (knee * (1 + 1 / r)) / 2 - (t + knee) / r));

/* ---------- curves and rooms ---------- */
const curves = new Map<string, Float32Array<ArrayBuffer>>();
function curve(name: string, f: (x: number) => number) { let c = curves.get(name); if (!c) { c = new Float32Array(4097); for (let i = 0; i < 4097; i++) c[i] = f(i / 2048 - 1); curves.set(name, c); } return c; }
const BENDS: [string, (x: number) => number][] = [[k("Warm"), (x) => Math.tanh(x * 3) / Math.tanh(3)], [k("Tube"), (x) => (x < 0 ? -(1 - Math.exp(3 * x)) : Math.tanh(4 * x)) * 0.95], [k("Hard"), (x) => clamp(x * 4, -1, 1)], [k("Fold"), (x) => Math.sin(x * Math.PI * 2.5)], [k("Fuzz"), (x) => Math.sign(x) * (1 - Math.exp(-Math.abs(x) * 14))]];
const rooms = new Map<string, AudioBuffer>();
function space(sr: number, v: number) {
  const n = Math.round(v * 24), key = `${n}/${sr}`; let b = rooms.get(key);
  if (!b) {
    const long = roomSeconds(n / 24), size = Math.ceil(sr * long);
    b = new AudioBuffer({ numberOfChannels: 2, length: size, sampleRate: sr });
    for (let c = 0; c < 2; c++) { const x = noise(sr, long, seeded(97 + c)); fall(x, sr, long * 0.95, 0.006); filter(x, sr, "high", 180); b.copyToChannel(x.subarray(0, size) as Float32Array<ArrayBuffer>, c); }
    if (rooms.size > 8) rooms.delete(rooms.keys().next().value!); rooms.set(key, b);
  }
  return b;
}
const roomSeconds = exp(0.25, 8);

/* ---------- the table ---------- */
const SHAPE = k("Shape the sound"), LEVEL = k("Loudness"), COLOUR = k("Colour"), SPACE = k("Space and movement");
export const EQ_BANDS = [{ f: 1, g: 2, q: -1, type: "lowshelf" }, { f: 3, g: 4, q: 5, type: "peaking" }, { f: 6, g: 7, q: 8, type: "peaking" }, { f: 9, g: 10, q: -1, type: "highshelf" }] as const;
export const eqGain = (v: number) => (v - 0.5) * 36, eqQ = exp(0.3, 12), eqCut = (v: number, top: number) => (v <= 0.001 ? 10 : v >= 0.999 ? top : freq(v)), eqFreq = freq;
/** Only ever add to the end. Saved pieces count on the order. */
export const EFFECTS: readonly EffectDef[] = [
  { id: "eq", name: k("Equaliser"), about: k("Turn the low, middle and high parts up or down"), group: SHAPE,
    params: [range(k("Low cut"), 0, (v) => (v <= 0.001 ? w("Off") : hzText(freq(v)))), hzP(k("Low"), 100), range(k("Low level"), 0.5, (v) => dbText(eqGain(v))), hzP(k("Low middle"), 450), range(k("Low middle level"), 0.5, (v) => dbText(eqGain(v))), range(k("Low middle width"), 0.33, (v) => eqQ(v).toFixed(1)), hzP(k("High middle"), 2500), range(k("High middle level"), 0.5, (v) => dbText(eqGain(v))), range(k("High middle width"), 0.33, (v) => eqQ(v).toFixed(1)), hzP(k("High"), 8000), range(k("High level"), 0.5, (v) => dbText(eqGain(v))), range(k("High cut"), 1, (v) => (v >= 0.999 ? w("Off") : hzText(freq(v))))],
    wire: (u, ctx) => { const top = ctx.sampleRate / 2.05, a = u.biquad("highpass", 10), z = u.biquad("lowpass", top); u.tie(0, a.frequency, (v) => eqCut(v, top)); u.tie(11, z.frequency, (v) => Math.min(top, eqCut(v, top))); let at: AudioNode = u.in.connect(a); for (const b of EQ_BANDS) { const f = u.biquad(b.type, 1000); u.tie(b.f, f.frequency, freq); u.tie(b.g, f.gain, eqGain); if (b.q > 0) u.tie(b.q, f.Q, eqQ); at = at.connect(f); } at.connect(z).connect(u.out); } },
  { id: "comp", name: k("Compressor"), about: k("Evens out loud and quiet moments"), group: LEVEL,
    params: [range(k("Threshold"), 0.6, (v) => dbText((v - 1) * 60)), range(k("Ratio"), 0.46, (v) => `${exp(1, 20)(v).toFixed(1)}:1`), range(k("Attack"), 0.4, (v) => msText(exp(0.001, 0.3)(v))), range(k("Release"), 0.5, (v) => msText(exp(0.02, 1)(v))), range(k("Level"), 0.58, (v) => dbText((v - 0.5) * 36))],
    wire: (u, ctx) => { const c = u.add(ctx.createDynamicsCompressor()), g = u.gain(), back = u.gain(); c.knee.value = 6; u.fixed.push({ i: [0, 1], f: (v) => { back.gain.value = plainly((v[0] - 1) * 60, exp(1, 20)(v[1]), 6); } }); u.tie(0, c.threshold, (v) => (v - 1) * 60); u.tie(1, c.ratio, exp(1, 20)); u.tie(2, c.attack, exp(0.001, 0.3)); u.tie(3, c.release, exp(0.02, 1)); u.tie(4, g.gain, (v) => gain((v - 0.5) * 36)); u.in.connect(c).connect(back).connect(g).connect(u.out); u.held = () => c.reduction; } },
  { id: "drive", name: k("Drive"), about: k("Warmth, grit or full distortion"), group: COLOUR,
    params: [range(k("Drive"), 0.35, pctText), choice(k("Kind"), BENDS.map((b) => b[0]), 0), hzP(k("Tone"), 9000), mixP(1)],
    wire: (u, ctx) => { const wet = u.dry(3), pre = u.gain(), s = u.add(ctx.createWaveShaper()), lp = u.biquad("lowpass", 9000), post = u.gain(); s.oversample = "2x"; u.fixed.push({ i: [1], f: (v) => { const b = BENDS[chosen(v[1], BENDS.length)]; s.curve = curve(b[0], b[1]); } }); u.tie(0, pre.gain, exp(0.25, 12)); u.tie(0, post.gain, (v) => 0.5 - 0.3 * v); u.tie(2, lp.frequency, freq); u.in.connect(pre).connect(s).connect(lp).connect(post).connect(wet); } },
  { id: "lofi", name: k("Lo-fi"), about: k("Worn tape and an old sampler"), group: COLOUR,
    params: [{ ...range(k("Crush"), 0.4, (v) => w("{n} bit", { n: Math.round(16 - v * 13) })), fixed: true }, hzP(k("Air"), 4500), range(k("Wobble"), 0.3, pctText), mixP(1)],
    wire: (u, ctx) => { const wet = u.dry(3), s = u.add(ctx.createWaveShaper()), lp = u.biquad("lowpass", 4500), hp = u.biquad("highpass", 90), d = u.add(ctx.createDelay(0.1)), a = u.gain(), b = u.gain(); u.fixed.push({ i: [0], f: (v) => { const n = 2 ** (Math.round(16 - v[0] * 13) - 1); s.curve = n > 2000 ? null : curve(`bits${n}`, (x) => Math.round(x * n) / n); } }); u.tie(1, lp.frequency, freq); u.tie(2, d.delayTime, (v) => 0.001 + v * 0.008); u.osc(0.55).connect(a).connect(d.delayTime); u.osc(5.3).connect(b).connect(d.delayTime); u.tie(2, a.gain, (v) => v * 0.0045); u.tie(2, b.gain, (v) => v * 0.0003); u.in.connect(s).connect(lp).connect(hp).connect(d).connect(wet); } },
  { id: "filter", name: k("Filter"), about: k("Sweeps, and wobbles in time"), group: SHAPE,
    params: [choice(k("Kind"), [k("Low pass"), k("High pass"), k("Band pass"), k("Notch")], 0), hzP(k("Cutoff"), 1200), range(k("Resonance"), 0.25, pctText), range(k("Wobble"), 0, pctText), rateP(6), choice(k("Shape"), SHAPES, 0)],
    wire: (u) => { const a = u.biquad("lowpass", 1000), b = u.biquad("lowpass", 1000), KINDS = ["lowpass", "highpass", "bandpass", "notch"] as const; u.fixed.push({ i: [0], f: (v) => { a.type = b.type = KINDS[chosen(v[0], 4)]; } }); for (const f of [a, b]) u.tie(1, f.frequency, freq); u.tie(2, a.Q, exp(0.5, 18)); b.Q.value = 0.6; u.in.connect(a).connect(b).connect(u.out);
      ride(u, [[a.detune, 0], [b.detune, 0]], (s, v, put) => { const r = rateOf(v[4]), kind = chosen(v[5], 4); if (v[3]) dots(s, (t, x) => { const y = -v[3] * 4800 * shape(kind, (t % r) / r); put(0, y, x); put(1, y, x); }); }); } },
  { id: "pump", name: k("Pump"), about: k("Ducks out of the way of the kick"), group: LEVEL,
    params: [range(k("Depth"), 0.7, pctText), choice(k("Follows"), [k("The kick drum"), k("Every beat"), k("Every half beat"), k("Every bar")], 0), range(k("Length"), 0.5, (v) => msText(exp(0.06, 0.8)(v)))],
    wire: (u) => { const g = u.gain(); u.in.connect(g).connect(u.out); let last = -9; const at = (t: number, v: number[]) => 1 - v[0] * (1 - clamp((t - last) / exp(0.06, 0.8)(v[2]), 0, 1)) ** 2;
      ride(u, [[g.gain, 1]], (s, v, put) => {
        const every = [0, BEAT, BEAT / 2, BEAT * 4][chosen(v[1], 4)], hits: number[] = every ? [] : [...s.kicks]; if (every) for (let t = Math.ceil(s.from / every) * every; t < s.to; t += every) hits.push(s.at(t));
        const all: [time: number, hit: boolean][] = hits.map((h) => [h, true]); dots(s, (_, x) => all.push([x, false]));
        for (const [x, hit] of all.sort((m, n) => m[0] - n[0])) if (hit) { put(0, at(x, v), x); last = x + 0.005; put(0, 1 - v[0], last); } else if (x > last) put(0, at(x, v), x);
      }, () => { last = -9; }); } },
  { id: "motion", name: k("Movement"), about: k("Chops the sound, or moves it from side to side"), group: SPACE,
    params: [choice(k("Moves"), [k("Loudness"), k("Left and right")], 0), rateP(6), range(k("Depth"), 0.8, pctText), choice(k("Shape"), SHAPES, 1)],
    wire: (u, ctx) => { const g = u.gain(), p = u.add(ctx.createStereoPanner()); u.in.connect(g).connect(p).connect(u.out);
      ride(u, [[g.gain, 1], [p.pan, 0]], (s, v, put) => { const r = rateOf(v[1]), side = chosen(v[0], 2), kind = chosen(v[3], 4); dots(s, (t, x) => { const y = shape(kind, (t % r) / r); put(side, side ? (y * 2 - 1) * v[2] : 1 - v[2] * y, x); }); }); } },
  { id: "chorus", name: k("Chorus"), about: k("Makes one sound feel like several"), group: SPACE,
    params: [range(k("Speed"), 0.3, (v) => `${exp(0.1, 6)(v).toFixed(1)} Hz`), range(k("Depth"), 0.45, pctText), mixP(0.5)],
    wire: (u, ctx) => { const wet = u.dry(2), join = u.add(ctx.createChannelMerger(2)), mono = u.gain(); mono.channelCount = 1; mono.channelCountMode = "explicit"; u.in.connect(mono); [[0.014, 1], [0.021, -1]].forEach(([base, sign], c) => { const d = u.add(ctx.createDelay(0.1)); d.delayTime.value = base; const g = u.lfo(0, exp(0.1, 6), d.delayTime, 0); u.tie(1, g.gain, (v) => sign * v * 0.007); mono.connect(d).connect(join, 0, c); }); join.connect(wet); } },
  { id: "flanger", name: k("Flanger"), about: k("A jet passing over"), group: SPACE,
    params: [range(k("Speed"), 0.3, (v) => `${exp(0.05, 3)(v).toFixed(2)} Hz`), range(k("Depth"), 0.6, pctText), range(k("Feedback"), 0.6, pctText), mixP(0.5)],
    wire: (u, ctx) => { const wet = u.dry(3), d = u.add(ctx.createDelay(0.1)), back = u.gain(); d.delayTime.value = 0.0055; const g = u.lfo(0, exp(0.05, 3), d.delayTime, 0); u.tie(1, g.gain, (v) => v * 0.0024); u.tie(2, back.gain, (v) => v * 0.9); u.in.connect(d); d.connect(back).connect(d); d.connect(wet); } },
  { id: "phaser", name: k("Phaser"), about: k("A slow, hollow sweep"), group: SPACE,
    params: [range(k("Speed"), 0.35, (v) => `${exp(0.05, 5)(v).toFixed(2)} Hz`), range(k("Depth"), 0.7, pctText), hzP(k("Centre"), 900), mixP(0.5)],
    wire: (u) => { const wet = u.dry(3); let at: AudioNode = u.in; for (let i = 0; i < 6; i++) { const f = u.biquad("allpass", 900, 0.6); u.tie(2, f.frequency, freq); const g = u.lfo(0, exp(0.05, 5), f.detune, 0); u.tie(1, g.gain, (v) => v * 2200); at = at.connect(f); } at.connect(wet); } },
  { id: "robot", name: k("Robot"), about: k("Metallic, like an old radio play"), group: COLOUR,
    params: [range(k("Pitch"), 0.35, (v) => hzText(exp(20, 1500)(v))), mixP(0.7)],
    wire: (u) => { const wet = u.dry(1), g = u.gain(0), o = u.osc(80); u.tie(0, o.frequency, exp(20, 1500)); o.connect(g.gain); u.in.connect(g).connect(wet); } },
  { id: "delay", name: k("Delay"), about: k("Repeats that keep to the beat"), group: SPACE,
    params: [choice(k("Time"), TIMES.map((t) => t[0]), 6), range(k("Repeats"), 0.4, pctText), hzP(k("Tone"), 4000), choice(k("Where"), [k("In place"), k("Side to side")], 1), mixP(0.35)],
    wire: (u, ctx, bpm0) => { const wet = u.dry(4), split = u.add(ctx.createChannelSplitter(2)), join = u.add(ctx.createChannelMerger(2)), stereo = u.gain(); let bpm = bpm0; stereo.channelCount = 2; stereo.channelCountMode = "explicit";
      const lines = [0, 1].map(() => ({ d: u.add(ctx.createDelay(4)), f: u.biquad("lowpass", 4000), h: u.biquad("highpass", 120), g: u.gain(), own: u.gain(), other: u.gain() })), cross = u.gain(0), right = u.gain();
      u.in.connect(stereo).connect(split); split.connect(lines[0].d, 0); split.connect(cross, 1).connect(lines[0].d); split.connect(right, 1).connect(lines[1].d);
      lines.forEach((x, c) => { x.d.connect(x.f).connect(x.h).connect(x.g); x.h.connect(join, 0, c); u.tie(1, x.g.gain, (v) => v * 0.95); u.tie(2, x.f.frequency, freq); x.g.connect(x.own).connect(x.d); x.g.connect(x.other).connect(lines[1 - c].d); });
      join.connect(wet);
      const time = (v: number[], t = 0) => { const s = Math.min(3.9, (TIMES[chosen(v[0], TIMES.length)][1] / BEAT) * (60 / bpm)); for (const x of lines) if (t) x.d.delayTime.setTargetAtTime(s, t, 0.02); else x.d.delayTime.value = s; };
      u.fixed.push({ i: [0], f: (v) => time(v) }, { i: [3], f: (v) => { const pp = chosen(v[3], 2); cross.gain.value = pp; right.gain.value = 1 - pp; for (const x of lines) { x.own.gain.value = 1 - pp; x.other.gain.value = pp; } } }); u.tempo = (b, t) => { bpm = b; time(u.v, t); }; } },
  { id: "reverb", name: k("Reverb"), about: k("From a small room to a cathedral"), group: SPACE,
    params: [{ ...range(k("Size"), 0.55, (v) => msText(roomSeconds(v))), fixed: true }, hzP(k("Tone"), 6000), range(k("Gap"), 0.1, (v) => msText(v * 0.2)), mixP(0.3)],
    wire: (u, ctx) => { const wet = u.dry(3), d = u.add(ctx.createDelay(0.3)), c = u.add(ctx.createConvolver()), lp = u.biquad("lowpass", 6000), g = u.gain(1.5); u.fixed.push({ i: [0], slow: true, f: (v) => { c.buffer = space(ctx.sampleRate, v[0]); } }); u.tie(1, lp.frequency, freq); u.tie(2, d.delayTime, (v) => v * 0.2); u.in.connect(d).connect(c).connect(lp).connect(g).connect(wet); } },
  { id: "width", name: k("Width"), about: k("Narrow to the middle, or spread out wide"), group: SHAPE,
    params: [range(k("Width"), 0.5, (v) => pctText(v * 2)), range(k("Level"), 0.5, (v) => dbText((v - 0.5) * 36))],
    wire: (u, ctx) => { const split = u.add(ctx.createChannelSplitter(2)), join = u.add(ctx.createChannelMerger(2)), stereo = u.gain(), g = u.gain(); stereo.channelCount = 2; stereo.channelCountMode = "explicit"; stereo.channelInterpretation = "speakers"; u.in.connect(stereo).connect(split); for (const a of [0, 1]) for (const b of [0, 1]) { const x = u.gain(); u.tie(0, x.gain, (v) => (a === b ? 0.5 + v : 0.5 - v)); split.connect(x, a); x.connect(join, 0, b); } u.tie(1, g.gain, (v) => gain((v - 0.5) * 36)); join.connect(g).connect(u.out); } },
  { id: "limiter", name: k("Limiter"), about: k("Louder, without breaking up"), group: LEVEL,
    params: [range(k("Push"), 0.3, (v) => dbText(v * 24)), range(k("Release"), 0.4, (v) => msText(exp(0.02, 1)(v))), range(k("Ceiling"), 0.95, (v) => dbText((v - 1) * 20))],
    wire: (u, ctx) => { const g = u.gain(), back = u.gain(plainly(-3, 20, 0)), c = u.add(ctx.createDynamicsCompressor()), s = u.add(ctx.createWaveShaper()), top = u.gain(); c.threshold.value = -3; c.knee.value = 0; c.ratio.value = 20; c.attack.value = 0.001; s.curve = curve("ceiling", (x) => (Math.abs(x) < 0.8 ? x : Math.sign(x) * (0.8 + 0.2 * Math.tanh((Math.abs(x) - 0.8) / 0.2)))); u.tie(0, g.gain, (v) => gain(v * 24)); u.tie(1, c.release, exp(0.02, 1)); u.tie(2, top.gain, (v) => gain((v - 1) * 20)); u.in.connect(g).connect(c).connect(back).connect(s).connect(top).connect(u.out); u.held = () => c.reduction; } },
];
export const effectOf = (id: string) => EFFECTS.find((e) => e.id === id);
/** A new effect, as it comes. Settings can be given by their place in the table. */
export const effect = (kind: string, over: Record<number, number> = {}): Effect => ({ id: uid(), kind, on: true, v: effectOf(kind)!.params.map((p, i) => Math.round((over[i] ?? p.def) * 1000) / 1000) });
/** How much longer than the last note a chain can go on, in seconds. */
export const tailOf = (fx: readonly Effect[]) => fx.reduce((n, e) => Math.max(n, !e.on ? 0 : e.kind === "reverb" ? roomSeconds(e.v[0]) : e.kind === "delay" ? 3 + e.v[1] * 9 : 0), 0);

/* ---------- ready chains ---------- */
const at = (id: string, name: string, about: string, make: () => Effect[]) => ({ id, name, about, make });
export const CHAINS = [
  at("punch", k("Punchy drums"), k("Tight, loud and clear"), () => [effect("comp", { 0: 0.66, 1: 0.5, 2: 0.55, 3: 0.3, 4: 0.56 }), effect("drive", { 0: 0.22, 3: 0.35 }), effect("eq", { 2: 0.58, 4: 0.42, 10: 0.58 })]),
  at("tape", k("Dusty tape"), k("Soft, worn and a little out of tune"), () => [effect("lofi", { 0: 0.35, 1: atF(3800), 2: 0.4 }), effect("drive", { 0: 0.25, 3: 0.4 })]),
  at("phone", k("Telephone"), k("Thin, as if from the next room"), () => [effect("eq", { 0: atF(500), 7: 0.68, 11: atF(3200) }), effect("drive", { 0: 0.45, 3: 0.6 })]),
  at("water", k("Under water"), k("Dark and far away"), () => [effect("filter", { 1: atF(420), 2: 0.3 }), effect("reverb", { 0: 0.7, 3: 0.35 })]),
  at("dream", k("Dream"), k("Wide, with a long tail"), () => [effect("chorus", { 0: 0.2, 1: 0.6 }), effect("delay", { 0: 6 / 9, 1: 0.45, 4: 0.3 }), effect("reverb", { 0: 0.8, 3: 0.45 })]),
  at("dub", k("Dub echo"), k("Dark repeats, from side to side"), () => [effect("delay", { 0: 8 / 9, 1: 0.7, 2: atF(1600), 4: 0.45 })]),
  at("pump", k("Club pump"), k("Breathes with the kick"), () => [effect("pump")]),
  at("gate", k("Chopped"), k("Cut into eighths"), () => [effect("motion", { 1: 8 / 9, 2: 1 })]),
  at("wobble", k("Wobble"), k("A bass that talks"), () => [effect("drive", { 0: 0.4, 1: 0.25 }), effect("filter", { 1: atF(3500), 2: 0.55, 3: 0.8, 4: 7 / 9 })]),
  at("voice", k("Clear voice"), k("Up front, with some air"), () => [effect("eq", { 0: atF(110), 4: 0.44, 7: 0.56, 10: 0.6 }), effect("comp", { 0: 0.62, 1: 0.45, 2: 0.3, 4: 0.56 }), effect("reverb", { 0: 0.45, 3: 0.16 })]),
  at("wall", k("Wall of sound"), k("Thick and very wide"), () => [effect("drive", { 0: 0.35, 3: 0.5 }), effect("chorus", { 1: 0.7, 2: 0.6 }), effect("width", { 0: 0.75 })]),
  at("finish", k("Finished master"), k("A last polish over the whole piece"), () => [effect("eq", { 0: atF(28), 2: 0.53, 10: 0.55 }), effect("comp", { 0: 0.72, 1: 0.2, 2: 0.6, 3: 0.5 }), effect("limiter", { 0: 0.2 })]),
] as const;
