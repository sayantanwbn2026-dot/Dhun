import { k, w } from "@/content/say";
/*
  A PIECE OF MUSIC
  Layers on top of each other, and on each layer parts, laid along the bars.
  A part holds a short pattern and repeats it for as long as the part is long.
  Every time here is in ticks, so nothing depends on the tempo.
*/
export const STEP = 24, BEAT = STEP * 4, /** A bar of four beats. A piece can have another kind: see barOf. */ BAR = BEAT * 4;
export const MOST_BARS = 256, END = MOST_BARS * BAR, MOST_LAYERS = 24, MOST_NOTES = 1024, MOST_FX = 8, MOST_PADS = 16, MOST_DOTS = 256, LOOPS = [1, 2, 4, 8, 16] as const;
export const BPM = [50, 200] as const;

/** t and d in ticks, p a piano key (21 to 108) or a pad (0 to 15), v 1 to 127. */
export type Note = { t: number; d: number; p: number; v: number };
export type Part = {
  id: number;
  /** Where it sits and how long it lasts. */
  at: number; len: number;
  /** The pattern that repeats inside it. */
  loop: number; notes: Note[];
  /** For a part cut from a song: where in the song it starts, in seconds. */
  from: number;
  /** Silent, but still there. */
  mute?: boolean;
  /** Blocks of one layer with the same number share their notes: a change in one is a change in all. */
  link?: number;
  /** How long a song block takes to fade in and out, in ticks. */
  in?: number; out?: number;
};
/** A sound from this device, or a piece of one, in seconds. */
export type Own = { file: string; name: string; from: number; to: number };
/** What was changed on one drum pad. Everything runs from 0 to 1 and rests in the middle, except the length, which rests at 1. */
export type PadSet = { name?: string; /** Another kit's sound. */ kit?: string; pad?: number; own?: Own; vol?: number; pan?: number; tune?: number; len?: number; rev?: boolean; mute?: boolean };
/** One effect in a chain. Every setting runs from 0 to 1. sound/fx.ts says what each one means. */
export type Effect = { id: number; kind: string; on: boolean; v: number[] };
/** A line over the whole piece that moves one control. `to` names the control: vol, pan, tone, room, echo, or fx:effect:setting. */
export type Dot = { t: number; v: number };
export type Auto = { id: number; to: string; on: boolean; dots: Dot[] };
/** Changes to how an instrument sounds. Only what was touched is kept. sound/dials.ts says what each one means. */
export type Patch = Record<string, number>;
/** Facts about a song someone brought. The sound itself stays on their device. */
export type Song = { file: string; name: string; seconds: number; bpm: number | null; first: number; fit: boolean; voice: boolean; /** Half steps up or down, without changing the speed. */ pitch?: number; back?: boolean; /** Recorded over a loop: how long one round of it was, in ticks. */ pass?: number };
export type Kind = "drums" | "tone" | "song";
export type Layer = {
  id: number; kind: Kind; sound: string; hue: number;
  vol: number; pan: number; tone: number; room: number; echo: number;
  mute: boolean; solo: boolean; parts: Part[]; song?: Song;
  name?: string; fx?: Effect[]; autos?: Auto[]; patch?: Patch; pads?: Record<number, PadSet>;
  /** For an instrument made from a sound of one's own: the sound, the key it was recorded at, and whether it goes round. */
  own?: Own & { key: number; loop: boolean };
};
export type Master = { vol: number; fx: Effect[]; autos: Auto[] };
export type Mark = { t: number; name: string };
export type Piece = {
  name: string; bpm: number; swing: number; root: number; minor: boolean; layers: Layer[];
  /** One of SCALES, when it isn't plain major or minor. */
  scale?: string;
  /** Eighth notes in a bar. Eight is the usual four beats. */
  meter?: number;
  master?: Master; marks?: Mark[];
};
export type Key = Pick<Piece, "root" | "minor" | "scale">;
export const REST: Master = { vol: 0.75, fx: [], autos: [] };

let ids = 1;
export const uid = () => ids++;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export const METERS = [[6, "3/4"], [8, "4/4"], [10, "5/4"], [12, "6/4"], [7, "7/8"], [14, "7/4"]] as const;
/** How long a bar of this piece is. */
export const barOf = (p: Pick<Piece, "meter">) => (p.meter ?? 8) * STEP * 2;
/** What someone counts along with: quarters, or eighths where a bar holds an odd number of them. */
export const pulseOf = (p: Pick<Piece, "meter">) => ((p.meter ?? 8) % 2 ? STEP * 2 : BEAT);
export const part = (at: number, bars: number, loopBars = bars, notes: Note[] = [], from = 0, bar = BAR): Part => ({ id: uid(), at: at * bar, len: bars * bar, loop: loopBars * bar, notes, from });
export const layer = (kind: Kind, sound: string, hue: number, parts: Part[] = [], mix: Partial<Layer> = {}): Layer =>
  ({ id: uid(), kind, sound, hue, vol: 0.75, pan: 0, tone: 0, room: 0.12, echo: 0, mute: false, solo: false, parts, ...mix });
export const empty = (): Piece => ({ name: w("New piece"), bpm: 100, swing: 0.5, root: 9, minor: true, layers: [layer("drums", "studio", 0, [part(0, 2, 1)], { room: 0.06 })] });

export const endOf = (p: Piece) => p.layers.reduce((n, l) => l.parts.reduce((m, x) => Math.max(m, x.at + x.len), n), 0);
/** Whole bars, so a piece always ends on one. */
export const barsOf = (p: Piece) => Math.ceil(endOf(p) / barOf(p));
export const heard = (p: Piece) => { const solo = p.layers.some((l) => l.solo); return (l: Layer) => !l.mute && (!solo || l.solo); };
/** The first empty colour, so neighbours never look alike. */
export const nextHue = (p: Piece) => { for (let h = 0; h < 6; h++) if (!p.layers.some((l) => l.hue === h)) return h; return p.layers.length % 6; };
/** Is there room for a part from a to b on this layer? */
export const free = (l: Layer, a: number, b: number, not = -1) => a >= 0 && b <= END && !l.parts.some((x) => x.id !== not && a < x.at + x.len && b > x.at);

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
    if (x.mute || x.at >= b || end <= a || !x.notes.length) continue;
    for (let k = Math.max(0, Math.floor((a - x.at) / x.loop)); x.at + k * x.loop < Math.min(b, end); k++)
      for (const n of x.notes) { const t = x.at + k * x.loop + n.t; if (t >= a && t < b && t < end) yield { t, d: Math.min(n.d, end - t), p: n.p, v: n.v }; }
  }
}

/* ---------- what was recorded here ---------- */
/** From a microphone or a sound card, not a file someone brought. */
export const isTake = (l: Pick<Layer, "song">) => l.song?.file[0] === "r";
/** The rounds of a recording made over a loop: how many, and how long each one is in the recording. */
export function roundsOf(s: Song) { if (!s.pass || !s.bpm) return null; const long = tickSeconds(s.bpm) * s.pass, n = Math.round((s.seconds - s.first) / long); return n > 1 ? { n, long } : null; }
export const roundAt = (s: Song, r: { n: number; long: number }, from: number) => clamp(Math.floor((from - s.first) / r.long + 0.002), 0, r.n - 1);

/* ---------- keys and scales ---------- */
export const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export const noteName = (m: number) => NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
export const SCALE = { minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11] };
/** Only ever add to the end. Saved pieces count on the order. */
export const SCALES: readonly { id: string; name: string; minor: boolean; steps: number[] }[] = [
  { id: "major", name: k("Major"), minor: false, steps: SCALE.major }, { id: "minor", name: k("Minor"), minor: true, steps: SCALE.minor },
  { id: "harmonic", name: k("Harmonic minor"), minor: true, steps: [0, 2, 3, 5, 7, 8, 11] }, { id: "melodic", name: k("Melodic minor"), minor: true, steps: [0, 2, 3, 5, 7, 9, 11] },
  { id: "dorian", name: k("Dorian, or Kafi"), minor: true, steps: [0, 2, 3, 5, 7, 9, 10] }, { id: "phrygian", name: k("Phrygian, or Bhairavi"), minor: true, steps: [0, 1, 3, 5, 7, 8, 10] },
  { id: "lydian", name: k("Lydian, or Kalyan"), minor: false, steps: [0, 2, 4, 6, 7, 9, 11] }, { id: "mixolydian", name: k("Mixolydian, or Khamaj"), minor: false, steps: [0, 2, 4, 5, 7, 9, 10] },
  { id: "bhairav", name: "Bhairav", minor: false, steps: [0, 1, 4, 5, 7, 8, 11] }, { id: "purvi", name: "Purvi", minor: false, steps: [0, 1, 4, 6, 7, 8, 11] },
  { id: "marwa", name: "Marwa", minor: false, steps: [0, 1, 4, 6, 7, 9, 11] }, { id: "todi", name: "Todi", minor: true, steps: [0, 1, 3, 6, 7, 8, 11] },
  { id: "five", name: k("Five notes, major"), minor: false, steps: [0, 2, 4, 7, 9] }, { id: "fivem", name: k("Five notes, minor"), minor: true, steps: [0, 3, 5, 7, 10] },
  { id: "blues", name: k("Blues"), minor: true, steps: [0, 3, 5, 6, 7, 10] }, { id: "all", name: k("All twelve notes"), minor: false, steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
  { id: "malkauns", name: "Malkauns", minor: true, steps: [0, 3, 5, 8, 10] }, { id: "durga", name: "Durga", minor: false, steps: [0, 2, 5, 7, 9] },
];
export const scaleOf = (p: Key) => SCALES.find((s) => s.id === p.scale) ?? SCALES[p.minor ? 1 : 0];
export const keyName = (p: Key) => { const s = scaleOf(p); return s.id === "minor" ? w("{note} minor", { note: NAMES[p.root] }) : s.id === "major" ? w("{note} major", { note: NAMES[p.root] }) : `${NAMES[p.root]}, ${w(s.name)}`; };
const step = (m: number, root: number) => (((m - root) % 12) + 12) % 12;
export const inKey = (m: number, p: Key) => scaleOf(p).steps.includes(step(m, p.root));
/** The nearest note that fits, looking down first. */
export const intoKey = (m: number, p: Key) => { for (const d of [0, -1, 1, -2, 2, -3, 3]) if (inKey(m + d, p)) return m + d; return m; };
/** The chord that belongs on this note: every second note of the key above it. */
export function chordOn(m: number, p: Key, size = 3) {
  const steps = scaleOf(p).steps, on: Key = steps.length === 7 ? p : { root: p.root, minor: p.minor }, out = [m];
  for (let n = m + 1, i = 0; out.length < size && n < 109; n++) if (inKey(n, on) && ++i % 2 === 0) out.push(n);
  return out;
}
/** Moves a tune to another key by the shorter way, so it stays where the instrument sounds good. */
export const shiftBy = (from: number, to: number) => { const d = (((to - from) % 12) + 12) % 12; return d > 6 ? d - 12 : d; };
/** Another scale bends only the notes that differ. */
export function rekey(m: number, was: Key, now: Key) {
  const a = scaleOf(was).steps, b = scaleOf(now).steps, i = a.length === b.length ? a.indexOf(step(m, was.root)) : -1, bend = i < 0 ? 0 : b[i] - a[i];
  return clamp(m + bend + shiftBy(was.root, now.root), 21, 108);
}
/** The same notes in bars of another length. What doesn't fit falls away. */
export const rebar = (notes: readonly Note[], a: number, b: number) => (a === b ? [...notes] : notes.filter((n) => n.t % a < b).map((n) => { const t = Math.floor(n.t / a) * b + (n.t % a); return { ...n, t, d: Math.min(n.d, (Math.floor(n.t / a) + 1) * b - t) }; }));
/** Another kind of bar: every block stays on its bar, and every bar keeps as much of itself as fits. */
export function remeter(p: Piece, meter: number): Piece {
  const a = barOf(p), b = barOf({ meter }), lay = (t: number) => Math.round((t / a) * b);
  if (a === b) return p;
  const layers = p.layers.map((l) => ({ ...l, parts: l.kind === "song" ? l.parts.map((x) => ({ ...x, at: Math.round(lay(x.at) / BEAT) * BEAT })).filter((x, i, all) => !i || x.at >= all[i - 1].at + all[i - 1].len) : l.parts.map((x) => ({ ...x, at: lay(x.at), len: lay(x.len), loop: lay(x.loop), notes: rebar(x.notes, a, b) })).filter((x) => x.at + x.len <= END) }));
  return { ...p, meter: meter === 8 ? undefined : meter, layers: layers.map((l) => ({ ...l, autos: l.autos?.map((x) => ({ ...x, dots: x.dots.map((d) => ({ ...d, t: lay(d.t) })) })) })), marks: p.marks?.map((m) => ({ ...m, t: lay(m.t) })) };
}

/* ---------- moving a control over time ---------- */
/** Where a line is at one moment. It is straight between its dots and level outside them. */
export function lineAt(dots: readonly Dot[], t: number) {
  if (!dots.length) return 0;
  if (t <= dots[0].t) return dots[0].v;
  for (let i = 1; i < dots.length; i++) if (t < dots[i].t) { const a = dots[i - 1], b = dots[i]; return a.v + ((b.v - a.v) * (t - a.t)) / (b.t - a.t); }
  return dots[dots.length - 1].v;
}
export const autoOf = (autos: readonly Auto[] | undefined, to: string) => autos?.find((a) => a.to === to && a.on && a.dots.length);
/** Every file from this device a layer needs. */
export const filesOf = (l: Layer) => [...(l.song ? [l.song.file] : []), ...(l.own ? [l.own.file] : []), ...Object.values(l.pads ?? {}).flatMap((x) => (x.own ? [x.own.file] : []))];
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
