import { REST, clamp, type Layer, type Piece } from "./model";
import { isBass } from "./make";
import { effect } from "./sound/fx";
import { loudness } from "./sound/desk";

/*
  MIX CHECK
  Every track is played on its own where nobody hears it, and measured. What
  comes out is a short list of things a listener would notice, each with a fix
  that is one press and can be undone.
*/
export type Heard = { id: number; /** How loud its loud moments are, in decibels. */ level: number; /** The same, for the lowest notes alone. */ low: number };
export type Finding = { id: "hot" | "quiet" | "loud" | "buried" | "low" | "middle" | "wet"; /** The track it is about, and the one it gets in the way of. */ track?: number; other?: number; /** Decibels, always positive. */ by?: number; fix: (p: Piece) => Piece };
const db = (v: number) => 20 * Math.log10(Math.max(1e-6, v));
/** Loud moments, not the average: a drum is short, a chord is long, and both can be just right. */
function loudOf(l: Float32Array, r: Float32Array, sr: number) {
  const long = Math.round(sr * 0.05), c = 1 - Math.exp((-2 * Math.PI * 130) / sr), all: number[] = [], low: number[] = []; let a = 0, b = 0;
  for (let i = 0; i + long <= l.length; i += long) { let e = 0, q = 0; for (let j = i; j < i + long; j++) { const m = (l[j] + r[j]) / 2; a += (m - a) * c; b += (a - b) * c; e += (l[j] ** 2 + r[j] ** 2) / 2; q += b * b; } all.push(Math.sqrt(e / long)); low.push(Math.sqrt(q / long)); }
  const top = (x: number[]) => { const s = x.filter((v) => v > 0.0006).sort((m, n) => m - n); return s.length ? db(s[Math.floor(s.length * 0.9)]) : -120; }; return { level: top(all), low: top(low) };
}
export const measure = (id: number, l: Float32Array, r: Float32Array, sr: number): Heard => ({ id, ...loudOf(l, r, sr) });
/** Moves a fader by decibels, as far as it goes. */
const turn = (v: number, by: number) => Math.round(clamp(v * 10 ** (by / 40), 0.02, 1) * 1000) / 1000;
const on = (id: number, f: (l: Layer) => Layer) => (p: Piece): Piece => ({ ...p, layers: p.layers.map((l) => (l.id === id ? f(l) : l)) });
/** Where the equaliser already takes the lows out. */
const cutOf = (l: Layer) => { const e = l.fx?.find((x) => x.kind === "eq" && x.on); return e ? e.v[0] : 0; };
/** What is worth changing, the most important first. `peak` is the highest point of all tracks together, before the master holds it down. */
export function review(p: Piece, all: readonly Heard[], peak: number): Finding[] {
  const out: Finding[] = [], top = db(peak * loudness((p.master ?? REST).vol)), of = (id: number) => p.layers.find((l) => l.id === id)!, some = all.filter((h) => h.level > -100); if (!some.length) return out;
  if (top > 3) { const by = Math.min(12, top); out.push({ id: "hot", by, fix: (q) => ({ ...q, layers: q.layers.map((l) => ({ ...l, vol: turn(l.vol, -by) })) }) }); }
  else if (top < -12) { const by = Math.min(12, -top - 3); out.push({ id: "quiet", by, fix: (q) => ({ ...q, layers: q.layers.map((l) => ({ ...l, vol: turn(l.vol, by) })) }) }); }
  const mid = [...some].sort((a, b) => a.level - b.level)[some.length >> 1].level;
  if (some.length > 1) for (const h of [...some].sort((a, b) => Math.abs(b.level - mid) - Math.abs(a.level - mid))) {
    const d = h.level - mid, l = of(h.id); if (d > 9) { const by = Math.min(36, d - 4); out.push({ id: "loud", track: h.id, by, fix: on(h.id, (q) => ({ ...q, vol: turn(q.vol, -by) })) }); }
    else if (d < -13 && l.vol < 0.97) { const by = Math.min(36, -d - 5); out.push({ id: "buried", track: h.id, by, fix: on(h.id, (q) => ({ ...q, vol: turn(q.vol, by) })) }); }
  }
  const bass = some.filter((h) => isBass(of(h.id))).sort((a, b) => b.low - a.low)[0];
  if (bass) for (const h of some) { const l = of(h.id); if (h.id === bass.id || l.kind === "drums" || isBass(l) || h.low < bass.low - 7 || h.low < -50 || cutOf(l) >= 0.36) continue; const cut = cutOf(l) < 0.29 && h.low < bass.low ? 0.3 : 0.37; out.push({ id: "low", track: h.id, other: bass.id, fix: on(h.id, (q) => { const at = q.fx?.findIndex((e) => e.kind === "eq") ?? -1; return at < 0 ? { ...q, fx: [effect("eq", { 0: cut }), ...(q.fx ?? [])] } : { ...q, fx: q.fx!.map((e, i) => (i === at ? { ...e, on: true, v: e.v.map((v, j) => (j ? v : Math.max(v, cut))) } : e)) }; }) }); }
  for (const h of some) { const l = of(h.id); if (isBass(l) && l.room > 0.2) out.push({ id: "wet", track: h.id, fix: on(h.id, (q) => ({ ...q, room: 0.05 })) }); }
  const wide = some.map((h) => of(h.id)).filter((l) => l.kind === "tone" && !isBass(l)); if (wide.length > 1 && wide.every((l) => Math.abs(l.pan) < 0.06 && !l.fx?.some((e) => e.on && e.kind === "width"))) { const ids = wide.map((l) => l.id); out.push({ id: "middle", fix: (q) => ({ ...q, layers: q.layers.map((l) => { const i = ids.indexOf(l.id); return i < 0 ? l : { ...l, pan: (i % 2 ? 1 : -1) * (i < 2 ? 0.28 : 0.45) }; }) }) }); }
  return out;
}
