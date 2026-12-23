import { clamp, hz, type Patch } from "../model";
import { drive, fall, filter, finish, make, mix, noise, ring, seeded, string, type Rand } from "./dsp";
import { WAVES, turned } from "./dials";
import { k } from "@/content/say";

/*
  THE INSTRUMENTS
  Three families. What is struck or plucked is worked out in full, note by note,
  and then only played back. What is held is built from oscillators, so it
  lasts as long as the key does. And one plays a sound from this device.
*/
type Osc = { wave: (typeof WAVES)[number]; ratio?: number; cents?: number; level: number; pan?: number };
type Held = {
  osc: Osc[]; attack: number; decay: number; sustain: number; release: number;
  /** Where the filter rests, how far the note opens it, and how fast that closes. */
  cut: number; open?: number; close?: number; q?: number; follow?: number; steep?: boolean;
  shake?: { rate: number; cents: number; after: number }; breath?: number; mouth?: [number, number, number][];
  /** Several slightly different copies of every wave, and how far apart they are, in cents. */
  uni?: number; spread?: number;
  /** A note that starts higher and falls into place, like a drum. */
  drop?: { ratio: number; time: number };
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

const vibes = (sr: number, m: number) => { const f = hz(m), x = ring(sr, 3.6, [[f, 1, 3.6], [f * 4, 0.26, 1], [f * 10.1, 0.08, 0.22]]); for (let i = 0; i < x.length; i++) x[i] *= 0.82 + 0.18 * Math.cos((2 * Math.PI * 5.2 * i) / sr); return finish(x, sr, 0.75); };
const bells = (sr: number, m: number) => { const f = hz(m), x = make(sr, 4), w = (2 * Math.PI * f) / sr; for (let i = 0; i < x.length; i++) { const t = i / sr; x[i] = Math.sin(w * i + 2.6 * Math.exp(-t * 1.6) * Math.sin(w * 3.503 * i)) * Math.exp(-t * 1.5) + 0.3 * Math.sin(w * 2.005 * i) * Math.exp(-t * 2.4); } for (let i = 0, n = sr * 0.001; i < n; i++) x[i] *= i / n; return finish(x, sr, 0.65); };
const kalimba = (sr: number, m: number, r: Rand) => { const f = hz(m), x = ring(sr, 1.7, [[f, 1, 1.5], [f * 2.02, 0.1, 0.5], [f * 5.42, 0.2, 0.16], [f * 9.1, 0.1, 0.06]]); mix(x, fall(filter(noise(sr, 0.02, r), sr, "band", 900), sr, 0.014), 0.35); return finish(x, sr, 0.75); };
const clav = (sr: number, m: number, r: Rand) => { const x = string(sr, 1.8, hz(m), { soft: 1, pick: 0.06, hold: 1.1 + 90 / hz(m) }, r); filter(x, sr, "peak", 1500, 1.1, 6); filter(x, sr, "high", 120); return finish(drive(finish(x, sr, 0.9), 1.8), sr, 0.7); };
const harp = (sr: number, m: number, r: Rand) => { const x = string(sr, 3.2, hz(m), { soft: 0.5, pick: 0.36, hold: 2.2 + 150 / hz(m) }, r); mix(x, ring(sr, 2.4, [[hz(m), 0.25, 2.2]])); filter(x, sr, "peak", 240, 1.2, 3); return finish(filter(x, sr, "low", 7000), sr, 0.8); };
const pizz = (sr: number, m: number, r: Rand) => { const x = string(sr, 0.9, hz(m), { soft: 0.34, pick: 0.2, hold: 0.42 + 24 / hz(m) }, r); filter(x, sr, "peak", 320, 1.2, 4); return finish(filter(x, sr, "low", 3600), sr, 0.85); };
/** Three strings to a note, hit with light hammers. They are never quite in tune, and that is the shimmer. */
const santoor = (sr: number, m: number, r: Rand) => { const f = hz(m), x = make(sr, 2.8); for (const [d, l] of [[0.9984, 0.8], [1, 1], [1.0019, 0.8]] as const) { const y = string(sr, 2.8, f * d, { soft: 1, pick: 0.09, hold: 1.7 + 160 / f }, r); mix(x, finish(y, sr, 0.5), l); } mix(x, fall(filter(noise(sr, 0.012, r), sr, "band", 3200), sr, 0.01), 0.12); filter(x, sr, "high", 200); drive(finish(x, sr, 0.9), 1.6); return finish(x, sr, 0.75); };
/** The thread under the string makes each partial bloom later than the one below it. */
const tanpura = (sr: number, m: number) => {
  const f = hz(m), x = make(sr, 5);
  for (let n = 1; n <= 26 && n * f < sr * 0.42; n++) { const w = (2 * Math.PI * f * n * (1 + n * n * 0.000012)) / sr, late = 0.03 + n * 0.045, long = 2.6 / (1 + n * 0.05), level = (n === 1 ? 0.7 : 1) * n ** -0.62; for (let i = 0; i < x.length; i++) { const t = i / sr; x[i] += level * Math.sin(w * i) * (1 - Math.exp(-t / late)) * Math.exp(-t / long); } }
  for (let i = 0, n = sr * 0.004; i < n; i++) x[i] *= i / n;
  return finish(x, sr, 0.7);
};
const upright = (sr: number, m: number, r: Rand) => { const f = hz(m), x = string(sr, 1.9, f, { soft: 0.2, pick: 0.32, hold: 1.05 }, r); filter(x, sr, "low", 1100); finish(x, sr, 0.7); mix(x, ring(sr, 1.3, [[f, 0.7, 1.1], [f * 2, 0.2, 0.5]])); mix(x, fall(filter(noise(sr, 0.05, r), sr, "low", 500), sr, 0.04), 0.4); return finish(x, sr, 0.9); };

/** Only ever add to the end of recipe.ts for new ones. The order here is only for the eye. */
export const TONES: readonly Tone[] = [
  { id: "piano", name: k("Piano"), group: k("Keys"), low: 28, high: 96, home: 60, gain: 0.56, struck: { make: piano, release: 0.22, soft: 0.7 } },
  { id: "electric", name: k("Electric piano"), group: k("Keys"), low: 28, high: 96, home: 60, gain: 0.22, struck: { make: electric, release: 0.18, soft: 0.6 } },
  { id: "organ", name: k("Organ"), group: k("Keys"), low: 36, high: 96, home: 60, gain: 0.3, held: { osc: [{ wave: "organ", level: 0.6, cents: -3, pan: -0.3 }, { wave: "organ", level: 0.6, cents: 4, pan: 0.3 }], attack: 0.006, decay: 0.1, sustain: 0.9, release: 0.07, cut: 5200, shake: { rate: 6.4, cents: 5, after: 0 } } },
  { id: "musicbox", name: k("Music box"), group: k("Keys"), low: 48, high: 103, home: 72, gain: 0.46, struck: { make: musicbox, release: 0.6, soft: 0.5 } },
  { id: "marimba", name: k("Marimba"), group: k("Keys"), low: 40, high: 96, home: 60, gain: 0.57, struck: { make: marimba, release: 0.3, soft: 0.6 } },

  { id: "clav", name: k("Clavinet"), group: k("Keys"), low: 36, high: 96, home: 60, gain: 0.6, struck: { make: clav, release: 0.07, soft: 0.5 } },
  { id: "vibes", name: k("Vibraphone"), group: k("Keys"), low: 48, high: 96, home: 65, gain: 0.5, struck: { make: vibes, release: 0.5, soft: 0.5 } },
  { id: "bells", name: k("Bells"), group: k("Keys"), low: 48, high: 100, home: 72, gain: 0.36, struck: { make: bells, release: 0.8, soft: 0.6 } },
  { id: "kalimba", name: k("Kalimba"), group: k("Keys"), low: 48, high: 96, home: 67, gain: 0.55, struck: { make: kalimba, release: 0.5, soft: 0.5 } },
  { id: "harmonium", name: k("Harmonium"), group: k("Keys"), low: 40, high: 90, home: 60, gain: 0.3, held: { osc: [{ wave: "reed", level: 0.5, cents: -4, pan: -0.2 }, { wave: "reed", level: 0.4, cents: 5, pan: 0.2 }, { wave: "reed", level: 0.22, ratio: 2, cents: 2 }], attack: 0.05, decay: 0.4, sustain: 0.92, release: 0.14, cut: 2900, follow: 0.3, breath: 0.006 } },

  { id: "finger", name: k("Bass guitar"), group: k("Bass"), low: 24, high: 60, home: 36, gain: 0.63, struck: { make: finger, release: 0.09, soft: 0.5 } },
  { id: "sub", name: k("Sub bass"), group: k("Bass"), low: 24, high: 60, home: 36, gain: 0.32, held: { osc: [{ wave: "sine", level: 0.8 }, { wave: "triangle", level: 0.35 }], attack: 0.008, decay: 0.3, sustain: 0.85, release: 0.09, cut: 900 } },
  { id: "acid", name: k("Synth bass"), group: k("Bass"), low: 24, high: 60, home: 36, gain: 0.6, held: { osc: [{ wave: "sawtooth", level: 0.5 }, { wave: "square", level: 0.3, ratio: 0.5 }], attack: 0.003, decay: 0.25, sustain: 0.6, release: 0.06, cut: 260, open: 2600, close: 0.16, q: 6, steep: true } },

  { id: "upright", name: k("Double bass"), group: k("Bass"), low: 24, high: 60, home: 36, gain: 0.6, struck: { make: upright, release: 0.1, soft: 0.6 } },
  { id: "bass808", name: k("808 bass"), group: k("Bass"), low: 24, high: 60, home: 33, gain: 0.5, held: { osc: [{ wave: "sine", level: 0.9 }, { wave: "triangle", level: 0.12, ratio: 2 }], attack: 0.002, decay: 2.2, sustain: 0.05, release: 0.12, cut: 1800, drop: { ratio: 2.6, time: 0.035 } } },
  { id: "reese", name: k("Growling bass"), group: k("Bass"), low: 24, high: 60, home: 33, gain: 0.5, held: { osc: [{ wave: "sawtooth", level: 0.42, cents: -19 }, { wave: "sawtooth", level: 0.42, cents: 17 }, { wave: "sine", level: 0.5, ratio: 0.5 }], attack: 0.01, decay: 0.4, sustain: 0.9, release: 0.1, cut: 520, q: 1.4, steep: true } },

  { id: "nylon", name: k("Guitar"), group: k("Strings"), low: 40, high: 88, home: 60, gain: 0.7, struck: { make: nylon, release: 0.12, soft: 0.55 } },
  { id: "steel", name: k("Steel guitar"), group: k("Strings"), low: 40, high: 88, home: 60, gain: 0.95, struck: { make: steel, release: 0.12, soft: 0.6 } },
  { id: "sitar", name: k("Sitar"), group: k("Strings"), low: 43, high: 86, home: 60, gain: 0.74, struck: { make: sitar, release: 0.35, soft: 0.7 } },
  { id: "strings", name: k("String section"), group: k("Strings"), low: 36, high: 96, home: 60, gain: 0.44, held: { osc: [{ wave: "sawtooth", level: 0.4, cents: -9, pan: -0.7 }, { wave: "sawtooth", level: 0.4, cents: 8, pan: 0.7 }, { wave: "sawtooth", level: 0.35, cents: 2 }], attack: 0.13, decay: 0.5, sustain: 0.85, release: 0.4, cut: 2600, follow: 0.4, shake: { rate: 5.2, cents: 7, after: 0.25 } } },

  { id: "violin", name: k("Violin"), group: k("Strings"), low: 55, high: 100, home: 72, gain: 0.3, held: { osc: [{ wave: "sawtooth", level: 0.6 }], attack: 0.07, decay: 0.4, sustain: 0.88, release: 0.16, cut: 3400, follow: 0.35, breath: 0.01, shake: { rate: 5.7, cents: 15, after: 0.25 } } },
  { id: "pizz", name: k("Plucked strings"), group: k("Strings"), low: 36, high: 96, home: 60, gain: 0.8, struck: { make: pizz, release: 0.15, soft: 0.5 } },
  { id: "harp", name: k("Harp"), group: k("Strings"), low: 36, high: 100, home: 64, gain: 0.7, struck: { make: harp, release: 0.7, soft: 0.5 } },
  { id: "santoor", name: k("Santoor"), group: k("Strings"), low: 48, high: 98, home: 67, gain: 0.7, struck: { make: santoor, release: 0.8, soft: 0.5 } },
  { id: "tanpura", name: k("Tanpura"), group: k("Strings"), low: 36, high: 72, home: 48, gain: 0.4, struck: { make: tanpura, release: 1.2, soft: 0.3 } },

  { id: "synth", name: k("Your own synth"), group: k("Synths"), low: 24, high: 100, home: 60, gain: 0.42, held: { osc: [{ wave: "sawtooth", level: 0.5 }, { wave: "square", level: 0.15, ratio: 0.5 }], attack: 0.006, decay: 0.4, sustain: 0.75, release: 0.16, cut: 3200, q: 0.8, follow: 0.4, spread: 15 } },
  { id: "supersaw", name: k("Super saw"), group: k("Synths"), low: 36, high: 96, home: 60, gain: 0.4, held: { osc: [{ wave: "sawtooth", level: 0.6 }], uni: 7, spread: 26, attack: 0.012, decay: 0.5, sustain: 0.85, release: 0.3, cut: 7500 } },
  { id: "pluck", name: k("Synth pluck"), group: k("Synths"), low: 36, high: 96, home: 64, gain: 0.55, held: { osc: [{ wave: "sawtooth", level: 0.42, cents: -7, pan: -0.4 }, { wave: "sawtooth", level: 0.42, cents: 7, pan: 0.4 }], attack: 0.002, decay: 0.45, sustain: 0, release: 0.25, cut: 500, open: 5200, close: 0.22, q: 1.6, follow: 0.5 } },
  { id: "pad", name: k("Soft pad"), group: k("Synths"), low: 36, high: 90, home: 60, gain: 0.36, held: { osc: [{ wave: "sawtooth", level: 0.4, cents: -11, pan: -0.8 }, { wave: "sawtooth", level: 0.4, cents: 11, pan: 0.8 }, { wave: "triangle", level: 0.5, ratio: 0.5 }], attack: 0.35, decay: 1, sustain: 0.85, release: 0.8, cut: 800, open: 700, close: 1.4, follow: 0.5 } },
  { id: "lead", name: k("Synth lead"), group: k("Synths"), low: 40, high: 96, home: 67, gain: 0.37, held: { osc: [{ wave: "sawtooth", level: 0.42, cents: -5, pan: -0.25 }, { wave: "sawtooth", level: 0.42, cents: 5, pan: 0.25 }, { wave: "square", level: 0.25, ratio: 0.5 }], attack: 0.006, decay: 0.35, sustain: 0.7, release: 0.16, cut: 1500, open: 3200, close: 0.3, q: 2.2, follow: 0.6, shake: { rate: 5.6, cents: 9, after: 0.3 } } },
  { id: "game", name: k("Game console"), group: k("Synths"), low: 40, high: 100, home: 67, gain: 0.23, held: { osc: [{ wave: "square", level: 0.6 }], attack: 0.002, decay: 0.2, sustain: 0.6, release: 0.03, cut: 9000, shake: { rate: 6, cents: 10, after: 0.2 } } },

  { id: "flute", name: k("Bamboo flute"), group: k("Winds and voices"), low: 55, high: 98, home: 72, gain: 0.17, held: { osc: [{ wave: "hollow", level: 0.8 }], attack: 0.06, decay: 0.3, sustain: 0.85, release: 0.12, cut: 4200, breath: 0.09, shake: { rate: 5, cents: 14, after: 0.3 } } },
  { id: "brass", name: k("Synth brass"), group: k("Winds and voices"), low: 40, high: 90, home: 60, gain: 0.44, held: { osc: [{ wave: "sawtooth", level: 0.45, cents: -6, pan: -0.4 }, { wave: "sawtooth", level: 0.45, cents: 6, pan: 0.4 }], attack: 0.02, decay: 0.3, sustain: 0.75, release: 0.12, cut: 700, open: 3000, close: 0.35, q: 1.1, follow: 0.5 } },
  { id: "trumpet", name: k("Trumpet"), group: k("Winds and voices"), low: 52, high: 94, home: 70, gain: 0.4, held: { osc: [{ wave: "sawtooth", level: 0.6 }], attack: 0.035, decay: 0.3, sustain: 0.85, release: 0.09, cut: 1300, open: 2600, close: 0.5, q: 1, follow: 0.6, breath: 0.006, shake: { rate: 5.4, cents: 11, after: 0.4 } } },
  { id: "clarinet", name: k("Clarinet"), group: k("Winds and voices"), low: 50, high: 94, home: 67, gain: 0.3, held: { osc: [{ wave: "square", level: 0.55 }], attack: 0.04, decay: 0.3, sustain: 0.9, release: 0.1, cut: 1500, follow: 0.5, breath: 0.01, shake: { rate: 5, cents: 6, after: 0.4 } } },
  { id: "shehnai", name: k("Shehnai"), group: k("Winds and voices"), low: 55, high: 94, home: 70, gain: 0.7, held: { osc: [{ wave: "reed", level: 0.6 }, { wave: "sawtooth", level: 0.16, cents: 3 }], attack: 0.05, decay: 0.3, sustain: 0.92, release: 0.12, cut: 8000, breath: 0.01, mouth: [[1050, 1, 3], [1900, 0.9, 4], [3300, 0.45, 6]], shake: { rate: 5.8, cents: 20, after: 0.18 } } },
  { id: "voices", name: k("Voices"), group: k("Winds and voices"), low: 43, high: 84, home: 60, gain: 1.25, held: { osc: [{ wave: "reed", level: 0.5, cents: -8, pan: -0.5 }, { wave: "reed", level: 0.5, cents: 8, pan: 0.5 }], attack: 0.12, decay: 0.4, sustain: 0.9, release: 0.35, cut: 5000, breath: 0.012, mouth: [[720, 1, 7], [1130, 0.6, 9], [2500, 0.22, 10]], shake: { rate: 5.4, cents: 12, after: 0.35 } } },

  { id: "own", name: k("Your own sound"), group: k("From your device"), low: 24, high: 108, home: 60, gain: 0.7 },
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

/** What the dials make of a held sound. */
const shaped = new WeakMap<Patch, Held>();
function shape(t: Tone, p?: Patch): Held {
  const h = t.held!; if (!p) return h;
  let x = shaped.get(p);
  if (!x) {
    const g = (id: string) => turned(p, id), vib = g("vib"), rate = g("rate");
    x = { ...h, attack: g("attack") ?? h.attack, decay: g("decay") ?? h.decay, sustain: g("sustain") ?? h.sustain, release: g("release") ?? h.release, cut: g("cut") ?? h.cut, q: g("res") ?? h.q, open: g("env") ?? h.open, close: g("envd") ?? h.close, uni: g("uni") ?? h.uni, spread: g("spread") ?? h.spread };
    if (vib !== undefined || rate !== undefined) x.shake = { rate: rate ?? h.shake?.rate ?? 5.5, cents: vib ?? h.shake?.cents ?? 0, after: h.shake?.after ?? 0.15 };
    if (t.id === "synth") {
      x.osc = [{ wave: WAVES[g("w1") ?? 2], level: 0.5 }, { wave: WAVES[g("w2") ?? 3], level: 0.5 * (g("l2") ?? 0.3), ratio: 2 ** ((g("p2") ?? -12) / 12) }, { wave: "sine" as const, level: 0.7 * (g("sub") ?? 0), ratio: 0.5 }].filter((o) => o.level > 0.001);
      x.breath = g("air") ?? 0; x.steep = x.cut < 6000;
    }
    shaped.set(p, x);
  }
  return x;
}
/** Whether its voices already stand apart, left and right. */
export const isWide = (t: Tone, p?: Patch) => { const h = t.held && shape(t, p); return !!h && (Math.round(h.uni ?? 1) > 1 || h.osc.some((o) => o.pan)); };
export type Sample = { buffer: AudioBuffer; from: number; to: number; key: number; loop: boolean; gain: number };
type How = { patch?: Patch; /** The key the sound slides in from. */ last?: number | null; own?: Sample | null; gone?: () => void };

/** Starts a note at time t. With no length it sounds until `off`. */
export function play(ctx: BaseAudioContext, tone: Tone, key: number, vel: number, t: number, len: number | null, to: AudioNode, how: How = {}): Voice {
  const { patch } = how, v = vel / 127, level = tone.gain * (0.25 + 0.75 * v ** 1.4), amp = ctx.createGain(), nodes: AudioNode[] = [amp], srcs: AudioScheduledSourceNode[] = [];
  const tune = turned(patch, "tune") ?? 0, fine = (turned(patch, "fine") ?? 0) / 100, midi = clamp(key + tune, 12, 120), glide = turned(patch, "glide") ?? 0, slides = glide > 0.004 && typeof how.last === "number" && how.last !== key, far = slides ? 2 ** ((how.last! - key) / 12) : 1;
  /** Goes from the last note to this one. */
  const reach = (p: AudioParam, x: number) => { if (!slides) { p.value = x; return; } p.setValueAtTime(x * far, t); p.exponentialRampToValueAtTime(x, t + glide); };
  amp.connect(to);
  let ended = false;
  const over = () => { if (ended) return; ended = true; nodes.forEach((n) => n.disconnect()); how.gone?.(); };
  const voice = { start: t, end: Infinity } as Voice;
  const stop = (at: number) => { voice.end = at; srcs.forEach((s) => { try { s.stop(at); } catch { /* it has stopped */ } }); };

  if (!tone.held) {
    const s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), { own } = how, top = ctx.sampleRate / 2.1;
    if (!tone.struck && !own) { over(); voice.end = t; voice.off = voice.kill = () => {}; return voice; }
    const base = clamp(midi, 21, 108), soft = tone.struck?.soft ?? 0.3, release = turned(patch, "release") ?? tone.struck?.release ?? 0.08, attack = turned(patch, "attack") ?? 0, cut = turned(patch, "cut"), rate = own ? 2 ** ((midi - own.key + fine) / 12) : 2 ** ((midi - base + fine) / 12), full = own ? level * own.gain : level;
    s.buffer = own ? own.buffer : struck(tone, base, ctx.sampleRate); reach(s.playbackRate, rate);
    lp.type = "lowpass"; lp.Q.value = turned(patch, "res") ?? 0.5; lp.frequency.value = Math.min(top, own ? 18000 : hz(midi) * 3 + 18000 * (1 - soft * (1 - v)) ** 3, cut ?? top);
    s.connect(lp).connect(amp); srcs.push(s); nodes.push(lp); s.onended = over;
    if (attack > 0.002) { amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(full, t + attack); } else amp.gain.value = full;
    if (own?.loop) { s.loop = true; s.loopStart = own.from; s.loopEnd = own.to; s.start(t, own.from); } else if (own) { s.start(t, own.from); voice.end = t + (own.to - own.from) / rate; } else { s.start(t); voice.end = t + s.buffer.duration / rate; }
    if (own && !own.loop) { const e = voice.end, f = Math.min(0.006, (e - t) / 2); amp.gain.setTargetAtTime(0, e - f, f / 3); s.stop(e + 0.004); }
    const off = (at: number, r = release) => { if (at >= voice.end) return; if (attack > 0.002 && at < t + attack) { amp.gain.cancelScheduledValues(at); amp.gain.setValueAtTime((full * (at - t)) / attack, at); } amp.gain.setTargetAtTime(0, at, r / 4); stop(Math.min(voice.end, at + r * 1.8)); };
    voice.off = (at) => off(Math.max(at, t + 0.02)); voice.kill = (at) => { if (at >= voice.end) return; amp.gain.cancelScheduledValues(at); off(at, 0.02); };
    if (len !== null) off(t + Math.max(len, 0.03));
    return voice;
  }

  const h = shape(tone, patch), f = hz(midi + fine), lp = ctx.createBiquadFilter(), rest = Math.min(16000, h.cut * (f / 261.6) ** (h.follow ?? 0.25)), uni = Math.round(h.uni ?? 1), wide = uni > 1 || h.osc.some((o) => o.pan);
  lp.type = "lowpass"; lp.Q.value = h.q ?? 0.5; nodes.push(lp);
  if (h.open) { lp.frequency.setValueAtTime(Math.min(18000, rest + h.open * (0.3 + 0.7 * v)), t); lp.frequency.setTargetAtTime(rest, t + 0.004, (h.close ?? 0.3) / 2.2); } else lp.frequency.value = rest;
  let last: AudioNode = lp;
  if (h.steep) { const b = ctx.createBiquadFilter(); b.type = "lowpass"; b.Q.value = 0.6; b.frequency.value = Math.min(18000, rest + (h.open ?? 0)); last.connect(b); last = b; nodes.push(b); }
  if (h.mouth) { const sum = ctx.createGain(); nodes.push(sum); for (const [mf, ml, mq] of h.mouth) { const b = ctx.createBiquadFilter(), g = ctx.createGain(); b.type = "bandpass"; b.frequency.value = mf; b.Q.value = mq; g.gain.value = ml; last.connect(b).connect(g).connect(sum); nodes.push(b, g); } last = sum; }
  last.connect(amp);

  let bend: GainNode | null = null;
  if (h.shake?.cents) { const l = ctx.createOscillator(); bend = ctx.createGain(); l.frequency.value = h.shake.rate; bend.gain.setValueAtTime(0, t); bend.gain.setTargetAtTime(h.shake.cents, t + h.shake.after, 0.2); l.connect(bend); l.start(t); srcs.push(l); nodes.push(bend); }
  for (const o of h.osc) for (let u = 0; u < uni; u++) {
    const s = ctx.createOscillator(), g = ctx.createGain(), side = uni > 1 ? (u / (uni - 1)) * 2 - 1 : 0, x = f * (o.ratio ?? 1);
    if (o.wave === "organ" || o.wave === "reed" || o.wave === "hollow") s.setPeriodicWave(wave(ctx, o.wave)); else s.type = o.wave;
    if (h.drop) { s.frequency.setValueAtTime(x * h.drop.ratio, t); s.frequency.setTargetAtTime(x, t, h.drop.time); } else reach(s.frequency, x);
    // The copies stand apart unevenly, or they would beat together.
    s.detune.value = (o.cents ?? 0) + Math.sign(side) * Math.abs(side) ** 1.3 * (h.spread ?? 15); g.gain.value = o.level / uni ** 0.62; bend?.connect(s.detune); s.connect(g); nodes.push(g);
    if (wide) { const p = ctx.createStereoPanner(); p.pan.value = clamp((o.pan ?? 0) + side * 0.75, -1, 1); g.connect(p).connect(lp); nodes.push(p); } else g.connect(lp);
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
