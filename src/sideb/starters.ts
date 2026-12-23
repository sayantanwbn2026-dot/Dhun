import { GROOVES, STRIKES, VOICES, bassLine, gridOf, type Groove } from "./grooves";
import { STYLES, styleBeat } from "./make";
import { BAR, NAMES, STEP, chordOn, empty, inKey, layer, part, rekey, shiftBy, type Layer, type Note, type Piece } from "./model";
import { seeded } from "./sound/dsp";
import { toneOf } from "./sound/tones";
import { w } from "@/content/say";

/* Eight finished pieces to open and pull apart, and the same music as ideas for a layer of your own. */
/** Which pad plays each voice of a groove. */
export const PAD: Record<(typeof VOICES)[number], number> = { kick: 0, snare: 1, clap: 2, hat: 4, open: 5, perc: 8 };
const keyOf = (g: Groove) => { const [n, mode] = g.key.split(" "); return { root: NAMES.indexOf(n), minor: mode === "minor" }; };

export const beatNotes = (grid: Uint8Array, only?: readonly string[]): Note[] => [...grid].flatMap((v, i) => { const voice = VOICES[Math.floor(i / 16)]; return v && (!only || only.includes(voice)) ? [{ t: (i % 16) * STEP, d: STEP, p: PAD[voice], v: v === 2 ? 118 : 88 }] : []; });
export function chordNotes(g: Groove): Note[] {
  const out: Note[] = [];
  g.chords.slice(0, 4).forEach((ch, bar) => {
    const at = bar * BAR, hits = STRIKES[g.timbre];
    if (g.timbre === "pluck") for (let k = 0; k < 8; k++) out.push({ t: at + k * STEP * 2, d: STEP * 2, p: ch[k % ch.length] + 12, v: k % 4 ? 72 : 88 });
    else if (!hits) for (const p of ch) out.push({ t: at, d: BAR, p, v: 74 });
    else hits.forEach((s, k) => { const d = Math.min((hits[k + 1] ?? 16) - s, g.timbre === "keys" ? 16 : 2) * STEP; for (const p of ch) out.push({ t: at + s * STEP, d, p, v: k ? 68 : 84 }); });
  });
  return out;
}
export const bassNotes = (g: Groove): Note[] => [0, 1, 2, 3].flatMap((bar) => bassLine(g, bar).map((n) => ({ t: bar * BAR + n.step * STEP, d: Math.round(n.gap * STEP * 0.95), p: n.midi, v: n.step ? 88 : 104 })));

const RHYTHMS = [[0, 3, 6, 10, 12], [0, 4, 6, 8, 14], [2, 4, 7, 10, 12], [0, 6, 8, 11, 14], [0, 2, 4, 8, 12], [3, 6, 8, 12, 14]];
/** A tune over the chords: a short figure, an answer, and home at the end. Strong beats land on the chord. */
export function tuneNotes(g: Groove, seed: number): Note[] {
  const r = seeded(seed * 57 + 11), pick = (n: number) => Math.floor(r() * n), base = 60 + ((g.root % 12) + 12) % 12, scale = [...g.pent.map((x) => base + x), ...g.pent.map((x) => base + 12 + x)];
  const a = RHYTHMS[pick(6)], b = RHYTHMS[pick(6)], out: Note[] = [];
  let i = 3 + pick(4);
  [a, b, a, b.slice(0, 4)].forEach((rhythm, bar) => {
    const chord = new Set(g.chords[bar].map((n) => n % 12));
    rhythm.forEach((s, k) => {
      i = Math.max(0, Math.min(scale.length - 1, i + [-2, -1, -1, 1, 1, 2, 3][pick(7)]));
      if (s % 4 === 0) for (const d of [0, 1, -1, 2, -2]) if (scale[i + d] !== undefined && chord.has(scale[i + d] % 12)) { i += d; break; }
      const home = bar === 3 && k === rhythm.length - 1; if (home) i = scale[i] - base > 8 ? 5 : 0;
      out.push({ t: bar * BAR + s * STEP, d: Math.min(home ? 6 : 5, (rhythm[k + 1] ?? 16) - s) * STEP - 2, p: scale[i], v: s % 4 ? 78 : 92 });
    });
  });
  return out;
}

const TIMBRE: Record<Groove["timbre"], string> = { keys: "electric", stab: "brass", pluck: "nylon", skank: "organ", pad: "pad", drone: "sitar", nylon: "nylon" };
const SETUP = [["dusty", "finger", "flute"], ["house", "acid", "lead"], ["studio", "finger", "flute"], ["studio", "sub", "marimba"], ["deep", "acid", "game"], ["house", "sub", "musicbox"], ["tabla", "sub", "flute"], ["dusty", "finger", "piano"]] as const;
/** Sixteen bars that show how layers come in one after the other. */
export function starter(i: number): Piece {
  const g = GROOVES[i], [kit, bass, tune] = SETUP[i], grid = gridOf(g), quiet = beatNotes(grid, ["hat", "open", "perc"]);
  return {
    name: w(g.name), bpm: g.bpm, swing: g.swing, ...keyOf(g),
    layers: [
      layer("drums", kit, 0, [part(0, 4, 1, quiet.length ? quiet : beatNotes(grid)), part(4, 12, 1, beatNotes(grid))], { room: 0.08 }),
      layer("tone", bass, 1, [part(4, 12, 4, bassNotes(g))], { room: 0 }),
      layer("tone", TIMBRE[g.timbre], 2, [part(0, 16, 4, chordNotes(g))], { vol: 0.62, room: 0.3 }),
      layer("tone", tune, 3, [part(8, 8, 4, tuneNotes(g, i))], { vol: 0.6, room: 0.35, echo: 0.3 }),
    ],
  };
}
export const STARTERS = GROOVES.map((g, i) => ({ i, name: g.name, bpm: g.bpm, ...keyOf(g) }));
export const blank = empty;

/* ---------- ideas ---------- */
export type Idea = { id: string; name: string; group: string; bars: number; notes: (p: Piece) => Note[] };
const moved = (g: Groove, notes: Note[]) => (p: Piece) => notes.map((n) => { let m = rekey(n.p, keyOf(g), p); if (!inKey(m, p) && inKey(n.p, keyOf(g))) m -= 1; return { ...n, p: m }; });
export function ideasFor(l: Layer): Idea[] {
  if (l.kind === "drums") return GROOVES.map((g, i) => ({ id: `b${i}`, name: w(g.name), group: w("Beats"), bars: 1, notes: () => beatNotes(gridOf(g)) }));
  const lines = GROOVES.map((g, i) => ({ id: `l${i}`, name: w(g.name), group: w("Bass lines"), bars: 4, notes: moved(g, bassNotes(g)) }));
  if (toneOf(l.sound).group === "Bass") return lines;
  return [...GROOVES.map((g, i) => ({ id: `c${i}`, name: w(g.name), group: w("Chords"), bars: 4, notes: moved(g, chordNotes(g)) })), ...GROOVES.map((g, i) => ({ id: `t${i}`, name: w(g.name), group: w("Tunes"), bars: 4, notes: moved(g, tuneNotes(g, i)) }))];
}
/** Every ready pattern, with the sound it was made for. For starting a layer, not only for filling a block. */
export type Loop = Idea & { kind: "drums" | "tone"; sound: string };
export const loops = (): Loop[] => {
  const all = (l: Layer, sound: (i: number, id: string) => string) => ideasFor(l).map((x): Loop => ({ ...x, id: `${x.id}`, kind: l.kind as "drums" | "tone", sound: sound(+x.id.slice(1), x.id) }));
  return [
    ...all(layer("drums", "studio", 0), (i) => SETUP[i][0]), ...STYLES.map((s): Loop => ({ id: `s${s.id}`, name: w(s.name), group: w("Beats"), bars: 1, notes: () => styleBeat(s), kind: "drums", sound: s.kit })),
    ...all(layer("tone", "piano", 0), (i, id) => (id[0] === "c" ? TIMBRE[GROOVES[i].timbre] : SETUP[i][2])), ...all(layer("tone", "finger", 0), (i) => SETUP[i][1]),
  ];
};
/** A short figure that shows what a sound is like. */
export function taste(kind: "drums" | "tone", sound: string, p: Piece): { notes: Note[]; loop: number } {
  if (kind === "drums") return { notes: styleBeat(STYLES.find((s) => s.kit === sound) ?? STYLES[3]), loop: BAR };
  const t = toneOf(sound), bass = t.group === "Bass", home = p.root + 12 * Math.round((t.home - p.root) / 12), [a, b, c] = chordOn(home, p), run = bass ? [a, a, a + 12, a, c, b] : [a, b, c, a + 12, c, b], notes = run.map((q, i): Note => ({ t: i * 48, d: 44, p: q, v: i ? 88 : 104 }));
  return { notes: bass ? notes : [...notes, ...[a, b, c].map((q): Note => ({ t: 6 * 48, d: BAR - 6 * 48 + 96, p: q, v: 84 }))], loop: BAR + 96 };
}
export { shiftBy };
