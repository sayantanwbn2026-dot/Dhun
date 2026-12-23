import { hzText, msText, pctText } from "./fx";
import type { Tone } from "./tones";
import type { Patch } from "../model";
import { k, w } from "@/content/say";

/*
  WHAT CAN BE TURNED ON AN INSTRUMENT
  Every dial runs from 0 to 1. `at` turns that into what the sound is made with,
  and `from` reads where the dial stands on an instrument nobody has touched.
  Only ever add to the end. Saved pieces count on the order.
*/
export type Dial = { id: string; name: string; group: string; at: (v: number) => number; show: (v: number) => string; from: (t: Tone) => number; /** Which instruments have it. */ on: (t: Tone) => boolean; pick?: readonly string[] };
const exp = (a: number, b: number) => ({ at: (v: number) => a * (b / a) ** v, back: (x: number) => Math.max(0, Math.min(1, Math.log(Math.max(a, x) / a) / Math.log(b / a))) });
const A = exp(0.001, 4), D = exp(0.02, 6), R = exp(0.01, 6), C = exp(60, 18000), Q = exp(0.3, 18), E = exp(0.02, 3), V = exp(0.5, 12);
const held = (t: Tone) => !!t.held, own = (t: Tone) => t.id === "synth", any = () => true;
export const WAVES = ["sine", "triangle", "sawtooth", "square", "reed", "hollow", "organ"] as const, WAVE_NAMES = [k("Sine"), k("Triangle"), k("Saw"), k("Square"), k("Reed"), k("Pipe"), k("Organ")];
const semis = (v: number) => Math.round((v - 0.5) * 48), wave = (v: number) => Math.round(v * (WAVES.length - 1));
const signed = (n: number, one: string, many: string) => (n ? w(Math.abs(n) === 1 ? one : many, { n: `${n > 0 ? "+" : "−"}${Math.abs(n)}` }) : w("As it is"));
export const semiText = (n: number) => signed(n, "{n} half step", "{n} half steps");
const VOICE = k("What it's made of"), SHAPE = k("How it starts and ends"), FILTER = k("Filter"), PITCH = k("Pitch");
export const DIALS: readonly Dial[] = [
  { id: "w1", name: k("Wave 1"), group: VOICE, at: wave, show: (v) => w(WAVE_NAMES[wave(v)]), from: () => 2 / 6, on: own, pick: WAVE_NAMES },
  { id: "w2", name: k("Wave 2"), group: VOICE, at: wave, show: (v) => w(WAVE_NAMES[wave(v)]), from: () => 3 / 6, on: own, pick: WAVE_NAMES },
  { id: "l2", name: k("Amount of 2"), group: VOICE, at: (v) => v, show: pctText, from: () => 0.3, on: own },
  { id: "p2", name: k("Pitch of 2"), group: VOICE, at: semis, show: (v) => semiText(semis(v)), from: () => 0.25, on: own },
  { id: "sub", name: k("Sub"), group: VOICE, at: (v) => v, show: pctText, from: () => 0, on: own },
  { id: "air", name: k("Noise"), group: VOICE, at: (v) => v * 0.4, show: pctText, from: () => 0, on: own },
  { id: "uni", name: k("Voices"), group: VOICE, at: (v) => 1 + Math.round(v * 6), show: (v) => String(1 + Math.round(v * 6)), from: (t) => ((t.held?.uni ?? 1) - 1) / 6, on: held },
  { id: "spread", name: k("Spread"), group: VOICE, at: (v) => v * 60, show: (v) => w("{n} cents", { n: Math.round(v * 60) }), from: (t) => (t.held?.spread ?? 15) / 60, on: held },

  { id: "attack", name: k("Attack"), group: SHAPE, at: A.at, show: (v) => msText(A.at(v)), from: (t) => A.back(t.held?.attack ?? 0.001), on: any },
  { id: "decay", name: k("Decay"), group: SHAPE, at: D.at, show: (v) => msText(D.at(v)), from: (t) => D.back(t.held?.decay ?? 1), on: held },
  { id: "sustain", name: k("Sustain"), group: SHAPE, at: (v) => v, show: pctText, from: (t) => t.held?.sustain ?? 1, on: held },
  { id: "release", name: k("Release"), group: SHAPE, at: R.at, show: (v) => msText(R.at(v)), from: (t) => R.back(t.held?.release ?? t.struck?.release ?? 0.08), on: any },
  { id: "mono", name: k("One note at a time"), group: SHAPE, at: (v) => (v > 0.5 ? 1 : 0), show: (v) => (v > 0.5 ? w("On") : w("Off")), from: () => 0, on: any, pick: [k("Off"), k("On")] },

  { id: "cut", name: k("Cutoff"), group: FILTER, at: C.at, show: (v) => (v >= 0.995 ? w("Open") : hzText(C.at(v))), from: (t) => (t.held ? C.back(t.held.cut) : 1), on: any },
  { id: "res", name: k("Resonance"), group: FILTER, at: Q.at, show: pctText, from: (t) => Q.back(t.held?.q ?? 0.5), on: any },
  { id: "env", name: k("Opens by"), group: FILTER, at: (v) => v * v * 9000, show: (v) => hzText(v * v * 9000), from: (t) => Math.sqrt((t.held?.open ?? 0) / 9000), on: held },
  { id: "envd", name: k("Closes in"), group: FILTER, at: E.at, show: (v) => msText(E.at(v)), from: (t) => E.back(t.held?.close ?? 0.3), on: held },

  { id: "tune", name: k("Tune"), group: PITCH, at: semis, show: (v) => semiText(semis(v)), from: () => 0.5, on: any },
  { id: "fine", name: k("Fine tune"), group: PITCH, at: (v) => (v - 0.5) * 200, show: (v) => w("{n} cents", { n: Math.round((v - 0.5) * 200) }), from: () => 0.5, on: any },
  { id: "glide", name: k("Glide"), group: PITCH, at: (v) => v * v * 0.8, show: (v) => (v ? msText(v * v * 0.8) : w("Off")), from: () => 0, on: any },
  { id: "vib", name: k("Vibrato"), group: PITCH, at: (v) => v * v * 100, show: pctText, from: (t) => Math.sqrt((t.held?.shake?.cents ?? 0) / 100), on: held },
  { id: "rate", name: k("Vibrato speed"), group: PITCH, at: V.at, show: (v) => `${V.at(v).toFixed(1)} Hz`, from: (t) => V.back(t.held?.shake?.rate ?? 5.5), on: held },
];
export const dialsOf = (t: Tone) => DIALS.filter((d) => d.on(t));
/** What a dial does to the sound now, or nothing when nobody touched it. */
export const turned = (patch: Patch | undefined, id: string) => { const v = patch?.[id]; return v === undefined ? undefined : DIALS.find((d) => d.id === id)!.at(v); };

/** Ready sounds for the synth you build yourself. */
export const SYNTHS: readonly { id: string; name: string; patch: Patch }[] = [
  { id: "init", name: k("Plain"), patch: {} },
  { id: "super", name: k("Huge saws"), patch: { uni: 1, spread: 0.45, l2: 0.35, w2: 2 / 6, p2: 0.25, attack: 0.15, sustain: 0.9, release: 0.55, cut: 0.85 } },
  { id: "pluck", name: k("Pluck"), patch: { uni: 2 / 6, spread: 0.2, attack: 0, decay: 0.42, sustain: 0, release: 0.4, cut: 0.35, env: 0.8, envd: 0.45, res: 0.45 } },
  { id: "reese", name: k("Growling bass"), patch: { uni: 2 / 6, spread: 0.6, p2: 0.5, w2: 2 / 6, l2: 0.6, sub: 0.6, cut: 0.45, res: 0.4, mono: 1 } },
  { id: "acid", name: k("Acid line"), patch: { l2: 0, attack: 0, decay: 0.5, sustain: 0.3, cut: 0.25, env: 0.65, envd: 0.4, res: 0.9, mono: 1, glide: 0.25 } },
  { id: "glass", name: k("Glass"), patch: { w1: 0, w2: 1 / 6, p2: 0.75, l2: 0.35, attack: 0, decay: 0.7, sustain: 0.1, release: 0.7, cut: 1 } },
  { id: "warm", name: k("Warm pad"), patch: { uni: 3 / 6, spread: 0.35, attack: 0.75, release: 0.8, sustain: 0.9, cut: 0.5, env: 0.3, envd: 0.8, sub: 0.3 } },
  { id: "whistle", name: k("Whistle lead"), patch: { w1: 0, l2: 0, attack: 0.25, sustain: 1, vib: 0.35, rate: 0.75, glide: 0.4, mono: 1, air: 0.06 } },
];
