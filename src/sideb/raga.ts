import { BEAT, BAR, STEP, barOf, clamp, scaleOf, type Key, type Note } from "./model";
import { k } from "@/content/say";

/*
  RAGA AND TAAL
  The scales and the beat cycles of Indian music, as they are taught, ready to
  build on. A taal is written the way a tabla player says it, one word for each
  beat, and those words are what the kit plays.
*/
export const SARGAM = ["Sa", "re", "Re", "ga", "Ga", "ma", "Ma", "Pa", "dha", "Dha", "ni", "Ni"] as const;
/** The name of a note counted from Sa. Small letters are the lower form, and Ma is the raised one. */
export const sargam = (p: number, root: number) => SARGAM[(((p - root) % 12) + 12) % 12];

export type Raga = { id: string; name: string; scale: string; minor: boolean; time: string; up: string; down: string };
const DAWN = k("Dawn"), MORNING = k("Morning"), DUSK = k("Sunset"), EVENING = k("Evening"), NIGHT = k("Night");
/** Up and down, the way each is climbed. A dot before a note is an octave lower, one after it an octave higher. */
export const RAGAS: readonly Raga[] = [
  { id: "yaman", name: "Yaman", scale: "lydian", minor: false, time: EVENING, up: ".Ni Re Ga Ma Dha Ni Sa.", down: "Sa. Ni Dha Pa Ma Ga Re Sa" },
  { id: "bhupali", name: "Bhupali", scale: "five", minor: false, time: EVENING, up: "Sa Re Ga Pa Dha Sa.", down: "Sa. Dha Pa Ga Re Sa" },
  { id: "bhairav", name: "Bhairav", scale: "bhairav", minor: false, time: DAWN, up: "Sa re Ga ma Pa dha Ni Sa.", down: "Sa. Ni dha Pa ma Ga re Sa" },
  { id: "bhairavi", name: "Bhairavi", scale: "phrygian", minor: true, time: MORNING, up: "Sa re ga ma Pa dha ni Sa.", down: "Sa. ni dha Pa ma ga re Sa" },
  { id: "todi", name: "Todi", scale: "todi", minor: true, time: MORNING, up: "Sa re ga Ma dha Ni Sa.", down: "Sa. Ni dha Pa Ma ga re Sa" },
  { id: "marwa", name: "Marwa", scale: "marwa", minor: false, time: DUSK, up: "Sa re Ga Ma Dha Ni Dha Sa.", down: "Sa. Ni Dha Ma Ga re Sa" },
  { id: "purvi", name: "Purvi", scale: "purvi", minor: false, time: DUSK, up: "Sa re Ga Ma Pa dha Ni Sa.", down: "Sa. Ni dha Pa Ma Ga re Sa" },
  { id: "kafi", name: "Kafi", scale: "dorian", minor: true, time: NIGHT, up: "Sa Re ga ma Pa Dha ni Sa.", down: "Sa. ni Dha Pa ma ga Re Sa" },
  { id: "khamaj", name: "Khamaj", scale: "mixolydian", minor: false, time: NIGHT, up: "Sa Ga ma Pa Dha Ni Sa.", down: "Sa. ni Dha Pa ma Ga Re Sa" },
  { id: "malkauns", name: "Malkauns", scale: "malkauns", minor: true, time: NIGHT, up: "Sa ga ma dha ni Sa.", down: "Sa. ni dha ma ga Sa" },
  { id: "durga", name: "Durga", scale: "durga", minor: false, time: NIGHT, up: "Sa Re ma Pa Dha Sa.", down: "Sa. Dha Pa ma Re Sa" },
  { id: "bilawal", name: "Bilawal", scale: "major", minor: false, time: MORNING, up: "Sa Re Ga ma Pa Dha Ni Sa.", down: "Sa. Ni Dha Pa ma Ga Re Sa" },
];
export const ragaOf = (p: Key) => RAGAS.find((r) => r.scale === scaleOf(p).id);
/** Half steps above Sa for one written note. */
const height = (word: string) => { const n = SARGAM.indexOf(word.replace(/\./g, "") as (typeof SARGAM)[number]); return n + (word.startsWith(".") ? -12 : 0) + (word.endsWith(".") ? 12 : 0); };
export const heights = (line: string) => line.split(" ").map(height);
/** The raga, up and down, to hear what it feels like before choosing. */
export function climb(r: Raga, root: number): { notes: Note[]; loop: number } {
  const sa = 60 + (root > 6 ? root - 12 : root), up = heights(r.up), down = heights(r.down).slice(1), all = [...up, ...down];
  return { notes: all.map((h, i): Note => ({ t: i * (BEAT / 2), d: i === up.length - 1 || i === all.length - 1 ? BEAT : BEAT / 2, p: sa + h, v: i === up.length - 1 ? 104 : 92 })), loop: Math.ceil((all.length * (BEAT / 2) + BEAT) / BAR) * BAR };
}

export type Taal = { id: string; name: string; /** Beats in one round. */ beats: number; /** How they are counted: the first of each group is clapped, or waved. */ groups: readonly number[]; /** The groups that are waved, where the low drum rests. */ khali: readonly number[]; /** The kind of bar when a word lasts a beat, and when it lasts half of one. */ meter: number; fast: number; words: string };
export const TAALS: readonly Taal[] = [
  { id: "teentaal", name: "Teentaal", beats: 16, groups: [4, 4, 4, 4], khali: [2], meter: 8, fast: 8, words: "Dha Dhin Dhin Dha Dha Dhin Dhin Dha Dha Tin Tin Ta Ta Dhin Dhin Dha" },
  { id: "keherwa", name: "Keherwa", beats: 8, groups: [4, 4], khali: [1], meter: 8, fast: 8, words: "Dha Ge Na Ti Na Ke Dhi Na" },
  { id: "dadra", name: "Dadra", beats: 6, groups: [3, 3], khali: [1], meter: 6, fast: 6, words: "Dha Dhi Na Dha Tu Na" },
  { id: "rupak", name: "Rupak", beats: 7, groups: [3, 2, 2], khali: [0], meter: 14, fast: 7, words: "Tin Tin Na Dhi Na Dhi Na" },
  { id: "jhaptaal", name: "Jhaptaal", beats: 10, groups: [2, 3, 2, 3], khali: [2], meter: 10, fast: 10, words: "Dhi Na Dhi Dhi Na Ti Na Dhi Dhi Na" },
  { id: "ektaal", name: "Ektaal", beats: 12, groups: [2, 2, 2, 2, 2, 2], khali: [1, 3], meter: 12, fast: 12, words: "Dhin Dhin DhaGe TiRaKiTa Tu Na Kat Ta DhaGe TiRaKiTa Dhin Na" },
];
/** Ge 0, Dha 1, Tin 3, Te 4, Tun 5, Na 8: where the tabla kit has each stroke. */
const STROKES: Record<string, readonly (readonly [pad: number, v: number, at?: number])[]> = {
  Dha: [[1, 104]], Dhin: [[0, 92], [3, 96]], Dhi: [[0, 90], [3, 92]], Tin: [[3, 92]], Ti: [[3, 74]], Ta: [[8, 94]], Na: [[8, 92]], Ge: [[0, 84]], Ke: [[4, 72]], Kat: [[4, 98]], Tu: [[5, 90]],
  DhaGe: [[1, 98], [0, 78, 1 / 2]], TiRaKiTa: [[4, 82], [8, 66, 1 / 4], [4, 76, 1 / 2], [8, 70, 3 / 4]],
};
/** One round of a taal for the tabla kit. The first beat, sam, is the strongest. */
export function theka(t: Taal, quick: boolean): { notes: Note[]; loop: number; meter: number; words: { t: number; word: string }[] } {
  const one = quick ? BEAT / 2 : BEAT, words = t.words.split(" ").map((word, i) => ({ t: i * one, word })), meter = quick ? t.fast : t.meter;
  const notes = words.flatMap(({ t: at, word }, i) => STROKES[word].map(([p, v, off = 0]): Note => ({ t: at + Math.round((off * one) / (STEP / 2)) * (STEP / 2), d: STEP / 2, p, v: clamp(v + (i ? 0 : 14), 1, 127) })));
  return { notes, loop: t.beats * one, meter, words };
}
/** Four strings under everything: Pa, or the note that stands in for it, then Sa three times. */
export function drone(p: Key & { meter?: number }): { notes: Note[]; loop: number } {
  const steps = scaleOf(p).steps, first = steps.includes(7) ? 7 : steps.includes(5) ? 5 : steps.includes(11) ? 11 : 9, sa = 48 + (p.root > 7 ? p.root - 12 : p.root), B = barOf(p), loop = B * 2, at = [0, 0.25, 0.5, 0.75].map((x) => Math.round((x * loop) / STEP) * STEP);
  return { notes: [first - 12, 0, 0, -12].map((h, i): Note => ({ t: at[i], d: Math.min(loop - at[i], Math.round(loop * 0.45)), p: sa + h, v: i === 3 ? 92 : 78 })), loop };
}
