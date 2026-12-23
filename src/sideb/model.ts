import { w } from "@/content/say";
/*
  A PIECE OF MUSIC
  Layers on top of each other, and on each layer parts, laid along the bars.
  A part holds a short pattern and repeats it for as long as the part is long.
  Every time here is in ticks, so nothing depends on the tempo.
*/
export const STEP = 24, BEAT = STEP * 4, BAR = BEAT * 4;
export const MOST_BARS = 128, MOST_LAYERS = 12, MOST_NOTES = 512, LOOPS = [1, 2, 4, 8] as const;
export const BPM = [50, 200] as const;

/** t and d in ticks, p a piano key (21 to 108) or a pad (0 to 9), v 1 to 127. */
export type Note = { t: number; d: number; p: number; v: number };
export type Part = {
  id: number;
  /** Where it sits and how long it lasts. */
  at: number; len: number;
  /** The pattern that repeats inside it. */
  loop: number; notes: Note[];
  /** For a part cut from a song: where in the song it starts, in seconds. */
  from: number;
};
/** Facts about a song someone brought. The sound itself stays on their device. */
export type Song = { file: string; name: string; seconds: number; bpm: number | null; first: number; fit: boolean; voice: boolean };
export type Kind = "drums" | "tone" | "song";
export type Layer = {
  id: number; kind: Kind; sound: string; hue: number;
  vol: number; pan: number; tone: number; room: number; echo: number;
  mute: boolean; solo: boolean; parts: Part[]; song?: Song;
};
export type Piece = { name: string; bpm: number; swing: number; root: number; minor: boolean; layers: Layer[] };

let ids = 1;
export const uid = () => ids++;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export const part = (at: number, bars: number, loopBars = bars, notes: Note[] = [], from = 0): Part => ({ id: uid(), at: at * BAR, len: bars * BAR, loop: loopBars * BAR, notes, from });
export const layer = (kind: Kind, sound: string, hue: number, parts: Part[] = [], mix: Partial<Layer> = {}): Layer =>
  ({ id: uid(), kind, sound, hue, vol: 0.75, pan: 0, tone: 0, room: 0.12, echo: 0, mute: false, solo: false, parts, ...mix });
export const empty = (): Piece => ({ name: w("New piece"), bpm: 100, swing: 0.5, root: 9, minor: true, layers: [layer("drums", "studio", 0, [part(0, 2, 1)], { room: 0.06 })] });

export const endOf = (p: Piece) => p.layers.reduce((n, l) => l.parts.reduce((m, x) => Math.max(m, x.at + x.len), n), 0);
/** Whole bars, so a piece always ends on one. */
export const barsOf = (p: Piece) => Math.ceil(endOf(p) / BAR);
export const heard = (p: Piece) => { const solo = p.layers.some((l) => l.solo); return (l: Layer) => !l.mute && (!solo || l.solo); };
/** The first empty colour, so neighbours never look alike. */
export const nextHue = (p: Piece) => { for (let h = 0; h < 6; h++) if (!p.layers.some((l) => l.hue === h)) return h; return p.layers.length % 6; };
/** Is there room for a part from a to b on this layer? */
export const free = (l: Layer, a: number, b: number, not = -1) => a >= 0 && b <= MOST_BARS * BAR && !l.parts.some((x) => x.id !== not && a < x.at + x.len && b > x.at);

/* ---------- time ---------- */
/** Swing pushes every second sixteenth later. Everything between moves with it. */
export const warp = (t: number, swing: number) => {
  const pair = STEP * 2, k = Math.floor(t / pair), x = t - k * pair, long = pair * swing;
  return k * pair + (x < STEP ? (x / STEP) * long : long + ((x - STEP) / STEP) * (pair - long));
};
export const unwarp = (w: number, swing: number) => {
  const pair = STEP * 2, k = Math.floor(w / pair), x = w - k * pair, long = pair * swing;
  return k * pair + (x < long ? (x / long) * STEP : STEP + ((x - long) / (pair - long)) * STEP);
};
export const tickSeconds = (bpm: number) => 60 / bpm / BEAT;

/** Every note between two places, already repeated and cut where its part ends. */
export function* notesIn(l: Layer, a: number, b: number): Generator<{ t: number; d: number; p: number; v: number }> {
  for (const x of l.parts) {
    const end = x.at + x.len;
    if (x.at >= b || end <= a || !x.notes.length) continue;
    for (let k = Math.max(0, Math.floor((a - x.at) / x.loop)); x.at + k * x.loop < Math.min(b, end); k++)
      for (const n of x.notes) { const t = x.at + k * x.loop + n.t; if (t >= a && t < b && t < end) yield { t, d: Math.min(n.d, end - t), p: n.p, v: n.v }; }
  }
}

/* ---------- keys and scales ---------- */
export const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export const noteName = (m: number) => NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
export const keyName = (p: Pick<Piece, "root" | "minor">) => w(p.minor ? "{note} minor" : "{note} major", { note: NAMES[p.root] });
export const SCALE = { minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11] };
export const inKey = (m: number, p: Pick<Piece, "root" | "minor">) => SCALE[p.minor ? "minor" : "major"].includes((((m - p.root) % 12) + 12) % 12);
/** The chord that belongs on this note: every second note of the key above it. */
export function chordOn(m: number, p: Pick<Piece, "root" | "minor">) {
  const out = [m];
  for (let n = m + 1, k = 0; out.length < 3 && n < 109; n++) if (inKey(n, p) && ++k % 2 === 0) out.push(n);
  return out;
}
/** Moves a tune to another key by the shorter way, so it stays where the instrument sounds good. */
export const shiftBy = (from: number, to: number) => { const d = (((to - from) % 12) + 12) % 12; return d > 6 ? d - 12 : d; };
/** Changing major to minor bends only the three notes that differ. */
export function rekey(m: number, was: Pick<Piece, "root" | "minor">, now: Pick<Piece, "root" | "minor">) {
  let deg = (((m - was.root) % 12) + 12) % 12, bend = 0;
  if (was.minor !== now.minor) { const i = SCALE[was.minor ? "minor" : "major"].indexOf(deg); if (i >= 0) bend = SCALE[now.minor ? "minor" : "major"][i] - deg; }
  return clamp(m + bend + shiftBy(was.root, now.root), 21, 108);
}
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
