import { END, STEP, barOf, clamp, notesIn, tickSeconds, uid, type Layer, type Note, type Part, type Piece } from "./model";

/*
  CLIPS
  Moving, trimming, copying and joining, the way other music software does it.
  Whatever is put down takes the place of what was under it, and nothing else
  moves. Every function starts from the piece as it was before the drag, so a
  clip that was only passed over is whole again once the hand has moved on.
*/
/** Seconds of a song that go by in one tick. */
export const rateOf = (l: Pick<Layer, "song">, bpm: number) => tickSeconds(bpm) * (l.song?.fit && l.song.bpm ? bpm / l.song.bpm : 1);
/** How much earlier a song clip can start, and how long it can get. A song can't go on for longer than it is. */
export const roomOf = (l: Layer, x: Part, bpm: number) => l.kind === "song" ? { before: Math.floor((x.from + 1e-6) / rateOf(l, bpm) / STEP) * STEP, long: Math.max(STEP, Math.floor(((l.song!.seconds - x.from) / rateOf(l, bpm) + 1e-6) / STEP) * STEP) } : { before: END, long: END };

/** The same clip with its start somewhere else. What sounds at any bar still sounds there. */
export function startAt(l: Layer, x: Part, at: number, bpm: number): Part {
  const d = at - x.at; if (!d) return x;
  const y: Part = { ...x, at, len: x.len - d };
  if (l.kind === "song") return { ...y, from: Math.max(0, x.from + d * rateOf(l, bpm)), in: d > 0 ? undefined : x.in };
  const off = ((d % x.loop) + x.loop) % x.loop; if (!off) return y;
  return { ...y, link: undefined, notes: x.notes.map((n) => { const t = (n.t - off + x.loop) % x.loop; return { ...n, t, d: Math.min(n.d, x.loop - t) }; }) };
}
/** Clears a stretch of a track. A clip that reaches over an edge keeps what is outside. */
export function carve(l: Layer, parts: readonly Part[], a: number, b: number, bpm: number): Part[] {
  return parts.flatMap((x) => {
    const end = x.at + x.len; if (end <= a || x.at >= b) return [x];
    const out: Part[] = []; if (x.at < a) out.push({ ...x, len: a - x.at, out: undefined });
    if (end > b) out.push({ ...startAt(l, x, b, bpm), id: x.at < a ? uid() : x.id });
    return out;
  });
}
const sorted = (parts: Part[]) => parts.sort((a, b) => a.at - b.at);
/** Lays clips on a track over whatever is there. */
const settle = (l: Layer, rest: readonly Part[], put: readonly Part[], bpm: number): Layer => ({ ...l, parts: sorted([...put.reduce((parts, x) => carve(l, parts, x.at, x.at + x.len, bpm), [...rest]), ...put]) });

/** Moves clips along the bars and to other tracks, or puts a copy there. `names` keeps the copies the same ones all through a drag. */
export function moveClips(p: Piece, ids: ReadonlySet<number>, by: number, rows = 0, copy = false, names = new Map<number, number>()): { piece: Piece; made: number[] } {
  const list = p.layers.flatMap((l, i) => l.parts.filter((x) => ids.has(x.id)).map((x) => ({ l, i, x }))); if (!list.length) return { piece: p, made: [] };
  by = clamp(by, -Math.min(...list.map((c) => c.x.at)), END - Math.max(...list.map((c) => c.x.at + c.x.len)));
  // Notes only make sense to a track of their own kind, and a song belongs to its track.
  if (rows && !list.every(({ l, i }) => l.kind !== "song" && p.layers[i + rows]?.kind === l.kind)) rows = 0;
  if (!by && !rows) return { piece: p, made: list.map((c) => c.x.id) };
  const put = new Map<number, Part[]>(), made: number[] = [];
  for (const { i, x } of list) {
    if (copy && !names.has(x.id)) names.set(x.id, uid());
    const id = copy ? names.get(x.id)! : x.id, to = p.layers[i + rows]; made.push(id);
    put.set(to.id, [...(put.get(to.id) ?? []), { ...x, id, at: x.at + by, link: rows ? undefined : x.link, notes: (copy && !x.link) || rows ? x.notes.map((n) => ({ ...n })) : x.notes }]);
  }
  return { piece: { ...p, layers: p.layers.map((l) => { const mine = put.get(l.id), gone = !copy && l.parts.some((x) => ids.has(x.id)); return mine || gone ? settle(l, copy ? l.parts : l.parts.filter((x) => !ids.has(x.id)), mine ?? [], p.bpm) : l; }) }, made };
}
/** Pulls the start or the end of clips. A pattern goes on repeating, a song shows more or less of itself. */
export function sizeClips(p: Piece, ids: ReadonlySet<number>, side: "start" | "end", by: number, least = STEP): Piece {
  const all = p.layers.flatMap((l) => l.parts.filter((x) => ids.has(x.id)).map((x) => ({ l, x }))); if (!all.length || !by) return p;
  for (const { l, x } of all) { const r = roomOf(l, x, p.bpm), small = Math.min(least, x.len); by = side === "end" ? clamp(by, small - x.len, Math.min(END - x.at, r.long) - x.len) : clamp(by, -Math.min(x.at, r.before), x.len - small); }
  if (!by) return p;
  return { ...p, layers: p.layers.map((l) => { const mine = l.parts.filter((x) => ids.has(x.id)); return mine.length ? settle(l, l.parts.filter((x) => !ids.has(x.id)), mine.map((x) => side === "end" ? { ...x, len: x.len + by, out: x.out && Math.min(x.out, x.len + by) } : startAt(l, x, x.at + by, p.bpm)), p.bpm) : l; }) };
}
/** Cuts a clip in two. Nothing when the place isn't inside it. */
export function splitClip(p: Piece, id: number, at: number): { piece: Piece; second: number } | null {
  const l = p.layers.find((q) => q.parts.some((x) => x.id === id)), x = l?.parts.find((q) => q.id === id); if (!l || !x || at <= x.at || at >= x.at + x.len) return null;
  const y = { ...startAt(l, x, at, p.bpm), id: uid(), in: undefined }; if (!x.link && y.notes === x.notes) y.notes = x.notes.map((n) => ({ ...n }));
  return { piece: { ...p, layers: p.layers.map((q) => (q.id === l.id ? { ...q, parts: q.parts.flatMap((o) => (o.id === id ? [{ ...x, len: at - x.at, out: undefined }, y] : [o])) } : q)) }, second: y.id };
}
/** Several clips of one track become one, with every repeat written out. */
export function joinClips(p: Piece, ids: ReadonlySet<number>, most: number): { piece: Piece; id: number } | null {
  const l = p.layers.find((q) => q.parts.some((x) => ids.has(x.id))), mine = l?.parts.filter((x) => ids.has(x.id)) ?? [], B = barOf(p); if (!l || !mine.length || mine.length !== ids.size) return null;
  const a = mine[0].at, end = Math.max(...mine.map((x) => x.at + x.len)), loop = Math.ceil((end - a) / B) * B;
  if (l.kind === "song") {
    // Two pieces of a song that still follow on from each other were one before.
    const on = mine.every((x, i) => !i || (x.at === mine[i - 1].at + mine[i - 1].len && Math.abs(x.from - mine[i - 1].from - mine[i - 1].len * rateOf(l, p.bpm)) < 0.02)); if (!on || mine.length < 2) return null;
    const one: Part = { ...mine[0], len: end - a, out: mine[mine.length - 1].out }; return { piece: { ...p, layers: p.layers.map((q) => (q === l ? { ...q, parts: sorted([...q.parts.filter((x) => !ids.has(x.id)), one]) } : q)) }, id: one.id };
  }
  if (loop > B * 16) return null;
  const notes: Note[] = [...notesIn({ ...l, parts: mine.map((x) => ({ ...x, mute: undefined })) }, a, end)].map((n) => ({ ...n, t: n.t - a })); if (notes.length > most) return null;
  const one: Part = { id: uid(), at: a, len: end - a, loop, notes, from: 0 };
  return { piece: { ...p, layers: p.layers.map((q) => (q === l ? { ...q, parts: sorted([...carve(q, q.parts.filter((x) => !ids.has(x.id)), a, end, p.bpm), one]) } : q)) }, id: one.id };
}
