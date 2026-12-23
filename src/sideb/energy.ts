import { barOf, barsOf, type Layer, type Part, type Piece } from "./model";
import { startAt } from "./clips";
import { chordal, isBass } from "./make";
import { MOST_BARS, uid } from "./model";
import { k } from "@/content/say";

/*
  THE ENERGY LINE
  One line over the whole song. It isn't kept anywhere: it shows how much of the
  piece can be heard in each bar, and pulling it up or down brings tracks in or
  takes them out. Nothing is thrown away. A track that goes quiet keeps its clips,
  muted, so the line can always be pulled back up.
*/
/** Who stays when it gets quiet: the chords, then the bass, then the drums, then what is played over them. */
const rank = (l: Layer) => (l.kind === "song" ? 0 : l.kind === "drums" ? 3 : isBass(l) ? 2 : chordal(l) ? 1 : 4);
export const cast = (p: Piece) => p.layers.filter((l) => !l.mute && l.parts.length).map((l, i) => ({ l, i })).sort((a, b) => rank(a.l) - rank(b.l) || a.i - b.i).map((x) => x.l);
const plays = (l: Layer, a: number, b: number) => l.parts.some((x) => !x.mute && x.at < b && x.at + x.len > a);
/** How much is going on in every bar, from nothing to everybody. */
export function energyOf(p: Piece): number[] { const B = barOf(p), all = cast(p); return Array.from({ length: barsOf(p) }, (_, i) => (all.length ? all.filter((l) => plays(l, i * B, (i + 1) * B)).length / all.length : 0)); }
/** How many tracks a level stands for. */
export const playing = (p: Piece, level: number) => Math.round(level * cast(p).length);

const same = (a: Part, b: Part) => { if (a.notes.length !== b.notes.length) return false; const key = (x: Part) => x.notes.map((n) => `${n.t}:${n.p}:${n.d}:${n.v}`).sort().join(); return a.notes === b.notes || key(a) === key(b); };
/** Two clips that follow on from each other become one again. */
function heal(l: Layer, a: number, b: number, bpm: number): Layer {
  const parts: Part[] = [];
  for (const y of l.parts) {
    const x = parts[parts.length - 1];
    if (x && y.at >= a && y.at <= b && x.at + x.len === y.at && !!x.mute === !!y.mute && x.loop === y.loop && !x.out && !y.in) { const z = startAt(l, { ...x, len: x.len + y.len }, y.at, bpm); if (l.kind === "song" ? Math.abs(z.from - y.from) < 0.01 : same(z, y)) { parts[parts.length - 1] = { ...x, len: x.len + y.len, out: y.out }; continue; } }
    parts.push(y);
  }
  return parts.length === l.parts.length ? l : { ...l, parts };
}
/** Cuts every clip that reaches over this place. */
const cutAt = (l: Layer, t: number, bpm: number): Layer => l.parts.some((x) => x.at < t && x.at + x.len > t) ? { ...l, parts: l.parts.flatMap((x) => (x.at < t && x.at + x.len > t ? [{ ...x, len: t - x.at, out: undefined }, { ...startAt(l, x, t, bpm), id: uid(), in: undefined }] : [x])) } : l;
function turn(l: Layer, a: number, b: number, on: boolean, bpm: number): Layer {
  if (!on && !plays(l, a, b)) return l;
  let q = cutAt(cutAt(l, a, bpm), b, bpm); q = { ...q, parts: q.parts.map((x) => (x.at >= a && x.at < b && !!x.mute === on ? { ...x, mute: on ? undefined : true } : x)) };
  if (on && l.kind !== "song") {
    // Where there is nothing yet, the track goes on with what it played last.
    const gaps: [number, number][] = []; let t = a; for (const x of q.parts) { if (x.at + x.len <= a || x.at >= b) continue; if (x.at > t) gaps.push([t, x.at]); t = Math.max(t, x.at + x.len); } if (t < b) gaps.push([t, b]);
    for (const [g, z] of gaps) { const src = [...q.parts].reverse().find((x) => x.at <= g) ?? q.parts[0]; if (!src) break; const back = src.at > g ? src.at - Math.ceil((src.at - g) / src.loop) * src.loop : src.at; q = { ...q, parts: [...q.parts, { ...startAt(l, { ...src, at: back, len: z - back }, g, bpm), id: uid(), mute: undefined, in: undefined, out: undefined }].sort((m, n) => m.at - n.at) }; }
  }
  return heal(q, a, b, bpm);
}
/** Draws the line over some bars. Everything else stays as it was. */
export function setEnergy(p: Piece, line: ReadonlyMap<number, number>): Piece {
  const B = barOf(p), order = cast(p), n = order.length; if (!n) return p; const at = new Map(order.map((l, i) => [l.id, i])); let layers = p.layers;
  for (const [bar, level] of [...line].sort((a, b) => a[0] - b[0])) { if (bar < 0 || bar >= MOST_BARS) continue; const many = Math.round(Math.min(1, Math.max(0, level)) * n); layers = layers.map((l) => (at.has(l.id) ? turn(l, bar * B, (bar + 1) * B, at.get(l.id)! < many, p.bpm) : l)); }
  return layers.every((l, i) => l === p.layers[i]) ? p : { ...p, layers };
}
/** Whole songs, as one stroke. */
export const SHAPES: readonly { id: string; name: string; at: (x: number) => number }[] = [
  { id: "build", name: k("Slow build"), at: (x) => (x > 0.94 ? 0.35 : 0.2 + x * 0.85) },
  { id: "peaks", name: k("Two peaks"), at: (x) => (x < 0.12 ? 0.25 : x < 0.3 ? 0.6 : x < 0.45 ? 1 : x < 0.6 ? 0.4 : x < 0.68 ? 0.7 : x < 0.92 ? 1 : 0.3) },
  { id: "late", name: k("Late drop"), at: (x) => (x < 0.25 ? 0.25 : x < 0.5 ? 0.5 : x < 0.56 ? 0.15 : x < 0.92 ? 1 : 0.3) },
  { id: "hill", name: k("Up and back down"), at: (x) => 0.2 + 0.8 * Math.sin(Math.PI * Math.min(1, x * 1.02)) },
];
/** Stretches one of them over the piece. A loop grows into a song first. */
export function drawShape(p: Piece, id: string): Piece { const s = SHAPES.find((x) => x.id === id); if (!s) return p; const now = barsOf(p), bars = now < 24 ? 48 : now; return setEnergy(p, new Map(Array.from({ length: bars }, (_, i) => [i, s.at((Math.floor(i / 4) * 4 + 2) / bars)]))); }
