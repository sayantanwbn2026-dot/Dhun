import { STRIKES, VOICES, bassLine, scaleNote, type Groove } from "../data";
import type { LineNote, WavePath } from "./engine";
import { stepPos } from "./synth";

/*
  Four bars as a standard MIDI file: what you wrote and what the record plays,
  one track each, at the tempo and in the key you hear. It opens in any music software.
*/
const TICKS = 480, STEP = TICKS / 4, BARS = 4, END = BARS * 16;
/** General MIDI drum keys, in the order of VOICES. */
const DRUM = [36, 38, 42, 46, 75, 39];
type Note = { at: number; len: number; note: number; v: number };

const varlen = (n: number) => { const out = [n & 127]; while ((n >>= 7)) out.unshift((n & 127) | 128); return out; };
const text = (s: string) => [...s].map((c) => c.charCodeAt(0) & 127);
const be = (n: number, bytes: number) => Array.from({ length: bytes }, (_, i) => (n >>> (8 * (bytes - 1 - i))) & 255);
const chunk = (id: string, data: number[]) => [...text(id), ...be(data.length, 4), ...data];

function track(name: string, ch: number, notes: Note[]) {
  const key = (n: Note) => Math.max(0, Math.min(127, n.note));
  const ev = notes.flatMap((n, me) => {
    // Swing moves starts, so a long note can reach past its own next start. It ends there instead.
    const k = key(n), from = Math.round(n.at), same = notes.filter((o, i) => i !== me && key(o) === k);
    if (same.some((o) => Math.round(o.at) === from && notes.indexOf(o) < me)) return [];
    const next = Math.min(END * STEP, ...same.map((o) => Math.round(o.at)).filter((t) => t > from));
    const to = Math.min(next, Math.max(from + 10, Math.round(n.at + n.len)));
    return [{ t: from, b: [0x90 | ch, k, Math.max(1, Math.min(127, Math.round(n.v * 127)))] }, { t: to, b: [0x80 | ch, k, 0] }];
  }).sort((a, b) => a.t - b.t || a.b[0] - b.b[0]); // a note ends before the same one starts again
  const out = [0, 0xff, 3, name.length, ...text(name)];
  let at = 0;
  for (const e of ev) { out.push(...varlen(e.t - at), ...e.b); at = e.t; }
  out.push(...varlen(Math.max(0, END * STEP - at)), 0xff, 0x2f, 0);
  return chunk("MTrk", out);
}

export type Score = {
  groove: Groove; bpm: number; shift: number; swing: number; grid: Uint8Array; lines: LineNote[]; paths: WavePath[];
  string: (i: number, bar: number) => number; own: boolean;
};
export function makeMidi(s: Score) {
  const g = s.groove, tracks: number[][] = [];
  const pos = (step: number, swing = s.swing) => stepPos(Math.floor(step), STEP, swing) + (step % 1) * STEP;
  const put = (name: string, ch: number, notes: Note[]) => { if (notes.length) tracks.push(track(name, ch, notes)); };
  const each = <T,>(n: number, f: (i: number) => T[]) => Array.from({ length: n }, (_, i) => f(i)).flat();

  put("Drums", 9, each(BARS, (bar) => [...s.grid].flatMap((v, i) => (v ? [{ at: pos(bar * 16 + (i % 16)), len: STEP / 2, note: DRUM[Math.floor(i / 16) % VOICES.length], v: v === 2 ? 0.9 : 0.63 }] : []))));
  if (!s.own) {
    put("Chords", 0, each(BARS, (bar) => {
      const ch = g.chords[bar], hits = STRIKES[g.timbre];
      if (g.timbre === "pluck") return each(8, (k) => [{ at: pos(bar * 16 + k * 2, g.swing), len: STEP * 2, note: ch[k % ch.length] + 12 + s.shift, v: 0.6 }]);
      if (!hits) return ch.map((m) => ({ at: bar * 16 * STEP, len: 16 * STEP, note: m + s.shift, v: 0.55 }));
      return hits.flatMap((st, k) => { const len = Math.min((hits[k + 1] ?? 16) - st, g.timbre === "keys" ? 16 : 2) * STEP; return ch.map((m) => ({ at: pos(bar * 16 + st, g.swing), len, note: m + s.shift, v: k ? 0.55 : 0.68 })); });
    }));
    put("Bass", 1, each(BARS, (bar) => bassLine(g, bar).map((n) => ({ at: pos(bar * 16 + n.step, g.swing), len: n.gap * STEP * 0.95, note: n.midi + s.shift, v: 0.75 }))));
  }
  // Strings and melodies repeat every two bars.
  put("Strings", 2, each(2, (r) => s.lines.map((n) => ({ at: pos(r * 32 + n.s), len: STEP * 2, note: s.string(n.i, r * 2 + Math.floor(n.s / 16)) + s.shift, v: 0.35 + n.v * 0.6 }))));
  put("Melody", 3, each(2, (r) => s.paths.flatMap((p) => {
    const turns = p.pts.filter((q, i) => !i || q.y !== p.pts[i - 1].y);
    return turns.flatMap((q, i) => { const from = r * 32 + p.start + q.s, to = r * 32 + p.start + (turns[i + 1]?.s ?? p.len); return from < END && to > from ? [{ at: pos(from), len: (to - from) * STEP, note: scaleNote(g, 5 + Math.round(q.y)) + s.shift, v: 0.7 }] : []; });
  })));

  const tempo = chunk("MTrk", [0, 0xff, 3, 6, ...text("Side B"), 0, 0xff, 0x51, 3, ...be(Math.round(60e6 / s.bpm), 3), 0, 0xff, 0x58, 4, 4, 2, 24, 8, ...varlen(END * STEP), 0xff, 0x2f, 0]);
  return new Uint8Array([...chunk("MThd", [...be(1, 2), ...be(tracks.length + 1, 2), ...be(TICKS, 2)]), ...tempo, ...tracks.flat()]);
}
