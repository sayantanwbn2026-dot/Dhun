import { hz } from "../model";
import { drive, fall, filter, finish, make, mix, noise, ring, seeded, string, type Rand } from "./dsp";
import { k } from "@/content/say";

/*
  THE INSTRUMENTS
  Two families. What is struck or plucked is worked out in full, note by note,
  and then only played back. What is held is built from oscillators, so it
  lasts as long as the key does.
*/
type Osc = { wave: OscillatorType | "organ" | "reed" | "hollow"; ratio?: number; cents?: number; level: number; pan?: number };
type Held = {
  osc: Osc[]; attack: number; decay: number; sustain: number; release: number;
  /** Where the filter rests, how far the note opens it, and how fast that closes. */
  cut: number; open?: number; close?: number; q?: number; follow?: number; steep?: boolean;
  shake?: { rate: number; cents: number; after: number }; breath?: number; mouth?: [number, number, number][];
};
type Struck = { make: (sr: number, midi: number, r: Rand) => Float32Array; release: number; soft: number };
export type Tone = { id: string; name: string; group: string; low: number; high: number; home: number; gain: number; held?: Held; struck?: Struck };

function piano(sr: number, m: number, r: Rand) {
  const f = hz(m), top = Math.min(sr * 0.44, 10500), odd = 0.00038 * 2 ** ((m - 60) / 11), long = Math.min(9, 7.5 * 2 ** (-(m - 60) / 17)), parts: [number, number, number][] = [];
  for (let n = 1; n <= 26; n++) {
    const fn = n * f * Math.sqrt(1 + odd * n * n);
    if (fn > top) break;
    const level = (Math.abs(Math.sin((Math.PI * n) / 7.6)) + 0.08) * n ** -0.85 * Math.exp(-fn / 4200), d = long / (1 + 0.32 * (n - 1));
    // Each key has more than one string. They drift apart, then together.
    parts.push([fn * 0.99985, level * 0.6, d], [fn * 1.0003, level * 0.4, d * 1.35], [fn, level * 0.8, d * 0.18]);
  }
  const x = ring(sr, Math.min(4.6, long * 0.8), parts);
  mix(x, fall(filter(noise(sr, 0.05, r), sr, "low", 900), sr, 0.045), 0.22);
  for (let i = 0, n = sr * 0.0015; i < n; i++) x[i] *= i / n;
  return finish(x, sr, 0.8);
}
function electric(sr: number, m: number) {
  const f = hz(m), x = make(sr, 3.4), w = (2 * Math.PI * f) / sr, bright = Math.min(1.7, 0.7 + 300 / f), tine = Math.min(14 * f, sr * 0.4), wt = (2 * Math.PI * tine) / sr;
  for (let i = 0; i < x.length; i++) { const t = i / sr; x[i] = Math.sin(w * i + bright * Math.exp(-t * 2.4) * Math.sin(w * i)) * Math.exp(-t * (1.1 + f / 900)) + 0.11 * Math.sin(wt * i) * Math.exp(-t * 26); }
  for (let i = 0, n = sr * 0.002; i < n; i++) x[i] *= i / n;
  return finish(drive(x, 1.2), sr, 0.8);
}
const nylon = (sr: number, m: number, r: Rand) => { const x = string(sr, 2.8, hz(m), { soft: 0.42, pick: 0.19, hold: 1.4 + 130 / hz(m) }, r); filter(x, sr, "peak", 112, 1.6, 4); filter(x, sr, "peak", 225, 1.8, 3); return finish(filter(x, sr, "low", 5200), sr, 0.8); };
const steel = (sr: number, m: number, r: Rand) => { const x = string(sr, 3.2, hz(m), { soft: 0.95, pick: 0.11, hold: 2 + 180 / hz(m) }, r); filter(x, sr, "peak", 180, 1.4, 3); return finish(x, sr, 0.75); };
/** The flat bridge of a sitar makes the string buzz, and the strings under it answer. */
const sitar = (sr: number, m: number, r: Rand) => {
  const f = hz(m), x = string(sr, 3.6, f, { soft: 1, pick: 0.07, hold: 2.4 + 200 / f }, r), buzz = Float32Array.from(x);
  finish(buzz, sr, 1); drive(buzz, 5); filter(buzz, sr, "high", 1500); filter(buzz, sr, "peak", 3100, 1.2, 8);
  finish(x, sr, 0.8); mix(x, buzz, 0.24);
  const under = ring(sr, 3.4, [[f * 1.001, 0.5, 3], [f * 1.5, 0.35, 3], [f * 2.002, 0.4, 2.6], [f * 3, 0.2, 2]]);
  for (let i = 0; i < under.length; i++) under[i] *= Math.min(1, i / (sr * 0.16));
  return finish(mix(x, under, 0.12), sr, 0.75);
};
const finger = (sr: number, m: number, r: Rand) => { const f = hz(m), x = string(sr, 2.2, f, { soft: 0.3, pick: 0.28, hold: 1.5 }, r); filter(x, sr, "low", 1500); finish(x, sr, 0.7); mix(x, ring(sr, 1.6, [[f, 0.55, 1.5], [f * 2, 0.16, 0.8]])); return finish(drive(x, 1.3), sr, 0.9); };
const musicbox = (sr: number, m: number) => { const f = hz(m); return finish(ring(sr, 2.6, [[f, 1, 2.4], [f * 2.001, 0.3, 1.4], [f * 3.93, 0.32, 0.7], [f * 6.8, 0.16, 0.32], [f * 10.1, 0.08, 0.16]]), sr, 0.7); };
const marimba = (sr: number, m: number, r: Rand) => { const f = hz(m), d = Math.min(1.5, 0.95 * 2 ** (-(m - 60) / 20)), x = ring(sr, d * 1.1, [[f, 1, d], [f * 3.93, 0.3, d * 0.32], [f * 9.2, 0.12, d * 0.12]]); mix(x, fall(filter(noise(sr, 0.02, r), sr, "band", 1200), sr, 0.016), 0.2); return finish(x, sr, 0.8); };

export const TONES: readonly Tone[] = [
  { id: "piano", name: k("Piano"), group: k("Keys"), low: 28, high: 96, home: 60, gain: 0.56, struck: { make: piano, release: 0.22, soft: 0.7 } },
  { id: "electric", name: k("Electric piano"), group: k("Keys"), low: 28, high: 96, home: 60, gain: 0.22, struck: { make: electric, release: 0.18, soft: 0.6 } },
  { id: "organ", name: k("Organ"), group: k("Keys"), low: 36, high: 96, home: 60, gain: 0.3, held: { osc: [{ wave: "organ", level: 0.6, cents: -3, pan: -0.3 }, { wave: "organ", level: 0.6, cents: 4, pan: 0.3 }], attack: 0.006, decay: 0.1, sustain: 0.9, release: 0.07, cut: 5200, shake: { rate: 6.4, cents: 5, after: 0 } } },
  { id: "musicbox", name: k("Music box"), group: k("Keys"), low: 48, high: 103, home: 72, gain: 0.46, struck: { make: musicbox, release: 0.6, soft: 0.5 } },
  { id: "marimba", name: k("Marimba"), group: k("Keys"), low: 40, high: 96, home: 60, gain: 0.57, struck: { make: marimba, release: 0.3, soft: 0.6 } },

  { id: "finger", name: k("Bass guitar"), group: k("Bass"), low: 24, high: 60, home: 36, gain: 0.63, struck: { make: finger, release: 0.09, soft: 0.5 } },
  { id: "sub", name: k("Sub bass"), group: k("Bass"), low: 24, high: 60, home: 36, gain: 0.32, held: { osc: [{ wave: "sine", level: 0.8 }, { wave: "triangle", level: 0.35 }], attack: 0.008, decay: 0.3, sustain: 0.85, release: 0.09, cut: 900 } },
  { id: "acid", name: k("Synth bass"), group: k("Bass"), low: 24, high: 60, home: 36, gain: 0.6, held: { osc: [{ wave: "sawtooth", level: 0.5 }, { wave: "square", level: 0.3, ratio: 0.5 }], attack: 0.003, decay: 0.25, sustain: 0.6, release: 0.06, cut: 260, open: 2600, close: 0.16, q: 6, steep: true } },

  { id: "nylon", name: k("Guitar"), group: k("Strings"), low: 40, high: 88, home: 60, gain: 0.7, struck: { make: nylon, release: 0.12, soft: 0.55 } },
  { id: "steel", name: k("Steel guitar"), group: k("Strings"), low: 40, high: 88, home: 60, gain: 0.95, struck: { make: steel, release: 0.12, soft: 0.6 } },
  { id: "sitar", name: k("Sitar"), group: k("Strings"), low: 43, high: 86, home: 60, gain: 0.74, struck: { make: sitar, release: 0.35, soft: 0.7 } },
  { id: "strings", name: k("String section"), group: k("Strings"), low: 36, high: 96, home: 60, gain: 0.44, held: { osc: [{ wave: "sawtooth", level: 0.4, cents: -9, pan: -0.7 }, { wave: "sawtooth", level: 0.4, cents: 8, pan: 0.7 }, { wave: "sawtooth", level: 0.35, cents: 2 }], attack: 0.13, decay: 0.5, sustain: 0.85, release: 0.4, cut: 2600, follow: 0.4, shake: { rate: 5.2, cents: 7, after: 0.25 } } },

  { id: "pad", name: k("Soft pad"), group: k("Synths"), low: 36, high: 90, home: 60, gain: 0.36, held: { osc: [{ wave: "sawtooth", level: 0.4, cents: -11, pan: -0.8 }, { wave: "sawtooth", level: 0.4, cents: 11, pan: 0.8 }, { wave: "triangle", level: 0.5, ratio: 0.5 }], attack: 0.35, decay: 1, sustain: 0.85, release: 0.8, cut: 800, open: 700, close: 1.4, follow: 0.5 } },
  { id: "lead", name: k("Synth lead"), group: k("Synths"), low: 40, high: 96, home: 67, gain: 0.37, held: { osc: [{ wave: "sawtooth", level: 0.42, cents: -5, pan: -0.25 }, { wave: "sawtooth", level: 0.42, cents: 5, pan: 0.25 }, { wave: "square", level: 0.25, ratio: 0.5 }], attack: 0.006, decay: 0.35, sustain: 0.7, release: 0.16, cut: 1500, open: 3200, close: 0.3, q: 2.2, follow: 0.6, shake: { rate: 5.6, cents: 9, after: 0.3 } } },
  { id: "game", name: k("Game console"), group: k("Synths"), low: 40, high: 100, home: 67, gain: 0.23, held: { osc: [{ wave: "square", level: 0.6 }], attack: 0.002, decay: 0.2, sustain: 0.6, release: 0.03, cut: 9000, shake: { rate: 6, cents: 10, after: 0.2 } } },

  { id: "flute", name: k("Bamboo flute"), group: k("Winds and voices"), low: 55, high: 98, home: 72, gain: 0.17, held: { osc: [{ wave: "hollow", level: 0.8 }], attack: 0.06, decay: 0.3, sustain: 0.85, release: 0.12, cut: 4200, breath: 0.09, shake: { rate: 5, cents: 14, after: 0.3 } } },
  { id: "brass", name: k("Synth brass"), group: k("Winds and voices"), low: 40, high: 90, home: 60, gain: 0.44, held: { osc: [{ wave: "sawtooth", level: 0.45, cents: -6, pan: -0.4 }, { wave: "sawtooth", level: 0.45, cents: 6, pan: 0.4 }], attack: 0.02, decay: 0.3, sustain: 0.75, release: 0.12, cut: 700, open: 3000, close: 0.35, q: 1.1, follow: 0.5 } },
  { id: "voices", name: k("Voices"), group: k("Winds and voices"), low: 43, high: 84, home: 60, gain: 1.25, held: { osc: [{ wave: "reed", level: 0.5, cents: -8, pan: -0.5 }, { wave: "reed", level: 0.5, cents: 8, pan: 0.5 }], attack: 0.12, decay: 0.4, sustain: 0.9, release: 0.35, cut: 5000, breath: 0.012, mouth: [[720, 1, 7], [1130, 0.6, 9], [2500, 0.22, 10]], shake: { rate: 5.4, cents: 12, after: 0.35 } } },
];
export const toneOf = (id: string) => TONES.find((t) => t.id === id) ?? TONES[0];

/* ---------- one note ---------- */
export type Voice = { start: number; end: number; off: (t: number) => void; kill: (t: number) => void };
const ready = new Map<string, AudioBuffer>();
/** The finished sound of one key. Made once, then kept. */
export function struck(t: Tone, midi: number, sr: number) {
  const key = `${t.id}${midi}/${sr}`;
  let b = ready.get(key);
  if (!b) { const x = t.struck!.make(sr, midi, seeded(midi * 131 + 7)); b = new AudioBuffer({ length: x.length, numberOfChannels: 1, sampleRate: sr }); b.copyToChannel(x as Float32Array<ArrayBuffer>, 0); ready.set(key, b); }
  return b;
}
export const isReady = (t: Tone, midi: number, sr: number) => !t.struck || ready.has(`${t.id}${midi}/${sr}`);

const waves = new WeakMap<BaseAudioContext, Record<string, PeriodicWave>>(), hiss = new WeakMap<BaseAudioContext, AudioBuffer>();
function wave(ctx: BaseAudioContext, name: "organ" | "reed" | "hollow") {
  let w = waves.get(ctx);
  if (!w) {
    const of = (...a: number[]) => ctx.createPeriodicWave(new Float32Array(a.length + 1), Float32Array.from([0, ...a]));
    // The drawbars of an organ, the buzz of vocal cords, and the breath of a pipe.
    waves.set(ctx, (w = { organ: of(0.7, 1, 0.75, 0.55, 0, 0.25, 0, 0.3), reed: of(...Array.from({ length: 28 }, (_, i) => (i + 1) ** -1.25)), hollow: of(1, 0.22, 0.12, 0.05, 0.02) }));
  }
  return w[name];
}
const air = (ctx: BaseAudioContext) => { let b = hiss.get(ctx); if (!b) { const x = noise(ctx.sampleRate, 2, seeded(3)); b = new AudioBuffer({ length: x.length, numberOfChannels: 1, sampleRate: ctx.sampleRate }); b.copyToChannel(x as Float32Array<ArrayBuffer>, 0); hiss.set(ctx, b); } return b; };

/** Starts a note at time t. With no length it sounds until `off`. */
export function play(ctx: BaseAudioContext, tone: Tone, midi: number, vel: number, t: number, len: number | null, to: AudioNode, gone?: () => void): Voice {
  const v = vel / 127, level = tone.gain * (0.25 + 0.75 * v ** 1.4), amp = ctx.createGain(), nodes: AudioNode[] = [amp], srcs: AudioScheduledSourceNode[] = [];
  amp.connect(to);
  let ended = false;
  const over = () => { if (ended) return; ended = true; nodes.forEach((n) => n.disconnect()); gone?.(); };
  const voice = { start: t, end: Infinity } as Voice;
  const stop = (at: number) => { voice.end = at; srcs.forEach((s) => { try { s.stop(at); } catch { /* it has stopped */ } }); };

  if (tone.struck) {
    const s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), { release, soft } = tone.struck;
    s.buffer = struck(tone, midi, ctx.sampleRate);
    lp.type = "lowpass"; lp.Q.value = 0.5; lp.frequency.value = Math.min(ctx.sampleRate / 2.1, hz(midi) * 3 + 18000 * (1 - soft * (1 - v)) ** 3);
    amp.gain.value = level; s.connect(lp).connect(amp); s.start(t); srcs.push(s); nodes.push(lp); s.onended = over;
    voice.end = t + s.buffer.duration;
    const off = (at: number, r = release) => { if (at >= voice.end) return; amp.gain.setTargetAtTime(0, at, r / 4); stop(Math.min(voice.end, at + r * 1.8)); };
    voice.off = (at) => off(Math.max(at, t + 0.02)); voice.kill = (at) => { amp.gain.cancelScheduledValues(at); off(at, 0.02); };
    if (len !== null) off(t + Math.max(len, 0.03));
    return voice;
  }

  const h = tone.held!, f = hz(midi), lp = ctx.createBiquadFilter(), rest = Math.min(16000, h.cut * (f / 261.6) ** (h.follow ?? 0.25)), wide = h.osc.some((o) => o.pan);
  lp.type = "lowpass"; lp.Q.value = h.q ?? 0.5; nodes.push(lp);
  if (h.open) { lp.frequency.setValueAtTime(Math.min(18000, rest + h.open * (0.3 + 0.7 * v)), t); lp.frequency.setTargetAtTime(rest, t + 0.004, (h.close ?? 0.3) / 2.2); } else lp.frequency.value = rest;
  let last: AudioNode = lp;
  if (h.steep) { const b = ctx.createBiquadFilter(); b.type = "lowpass"; b.Q.value = 0.6; b.frequency.value = Math.min(18000, rest + (h.open ?? 0)); last.connect(b); last = b; nodes.push(b); }
  if (h.mouth) { const sum = ctx.createGain(); nodes.push(sum); for (const [mf, ml, mq] of h.mouth) { const b = ctx.createBiquadFilter(), g = ctx.createGain(); b.type = "bandpass"; b.frequency.value = mf; b.Q.value = mq; g.gain.value = ml; last.connect(b).connect(g).connect(sum); nodes.push(b, g); } last = sum; }
  last.connect(amp);

  let bend: GainNode | null = null;
  if (h.shake) { const l = ctx.createOscillator(); bend = ctx.createGain(); l.frequency.value = h.shake.rate; bend.gain.setValueAtTime(0, t); bend.gain.setTargetAtTime(h.shake.cents, t + h.shake.after, 0.2); l.connect(bend); l.start(t); srcs.push(l); nodes.push(bend); }
  for (const o of h.osc) {
    const s = ctx.createOscillator(), g = ctx.createGain();
    if (o.wave === "organ" || o.wave === "reed" || o.wave === "hollow") s.setPeriodicWave(wave(ctx, o.wave)); else s.type = o.wave;
    s.frequency.value = f * (o.ratio ?? 1); s.detune.value = o.cents ?? 0; g.gain.value = o.level; bend?.connect(s.detune); s.connect(g); nodes.push(g);
    if (wide) { const p = ctx.createStereoPanner(); p.pan.value = o.pan ?? 0; g.connect(p).connect(lp); nodes.push(p); } else g.connect(lp);
    s.start(t); srcs.push(s);
  }
  if (h.breath) { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = air(ctx); s.loop = true; b.type = "bandpass"; b.frequency.value = Math.min(9000, f * 2.4); b.Q.value = 1.4; g.gain.setValueAtTime(h.breath * 3, t); g.gain.setTargetAtTime(h.breath, t + 0.03, 0.05); s.connect(b).connect(g).connect(lp); s.start(t, (midi * 0.017) % 1); srcs.push(s); nodes.push(b, g); }
  srcs[srcs.length - 1].onended = over;

  // Worked out here and not asked of the browser, so letting go early never jumps.
  let left = Infinity, slow = 1;
  const full = (x: number) => { const k = x - t; return k <= 0 ? 0 : k < h.attack ? (level * k) / h.attack : level * (h.sustain + (1 - h.sustain) * Math.exp((-3 * (k - h.attack)) / h.decay)); };
  const at = (x: number) => (x <= left ? full(x) : full(left) * Math.exp((-4 * (x - left)) / slow));
  const g = amp.gain;
  const rise = (until: number) => { g.setValueAtTime(0, t); if (until < t + h.attack) g.linearRampToValueAtTime(at(until), until); else { g.linearRampToValueAtTime(level, t + h.attack); g.setTargetAtTime(level * h.sustain, t + h.attack, h.decay / 3); } };
  const down = (x: number, r: number) => { g.setTargetAtTime(0, x, r / 4); stop(x + r * 1.7); left = x; slow = r; };
  if (len === null) rise(Infinity); else { const e = t + Math.max(len, 0.03); rise(e); down(e, h.release); }
  const cut = (x: number, r: number) => { if (x >= voice.end) return; const y = Math.max(x, t), now = at(y); g.cancelScheduledValues(y); g.setValueAtTime(now, y); down(y, r); };
  voice.off = (x) => cut(Math.max(x, t + 0.03), h.release); voice.kill = (x) => cut(x, 0.03);
  return voice;
}
