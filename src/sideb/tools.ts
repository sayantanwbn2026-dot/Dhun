import { BEAT, STEP, clamp, intoKey, scaleOf, type Key, type Note } from "./model";
import { k } from "@/content/say";

/* What can be done to many notes at once. Every tool takes notes and gives back new ones, and never leaves the block. */
export type Ground = { loop: number; snap: number; key: Key; bar: number };
export type Tool = { id: string; name: string; about: string; run: (notes: readonly Note[], g: Ground) => Note[] };
const inside = (n: Note, loop: number): Note => { const t = clamp(Math.round(n.t), 0, loop - 1); return { ...n, t, d: clamp(Math.round(n.d), 1, loop - t) }; };
const each = (f: (n: Note, g: Ground) => Note) => (notes: readonly Note[], g: Ground) => notes.map((n) => inside(f(n, g), g.loop));
const spanOf = (notes: readonly Note[]) => [Math.min(...notes.map((n) => n.t)), Math.max(...notes.map((n) => n.t + n.d))] as const;
/** Notes that start together, lowest first. */
export function chordsOf(notes: readonly Note[]) { const m = new Map<number, Note[]>(); for (const n of [...notes].sort((a, b) => a.t - b.t || a.p - b.p)) m.set(n.t, [...(m.get(n.t) ?? []), n]); return [...m.values()]; }
/** The later of two notes on one key wins, and cuts the first one short. */
export function settle(notes: readonly Note[]) {
  const out: Note[] = [], last = new Map<number, Note>();
  for (const n of [...notes].sort((a, b) => a.t - b.t || b.d - a.d)) { const was = last.get(n.p); if (was) { if (was.t === n.t) continue; if (was.t + was.d > n.t) was.d = n.t - was.t; } const o = { ...n }; out.push(o); last.set(n.p, o); }
  return out;
}
const up = (by: number) => each((n) => ({ ...n, p: n.p + by >= 21 && n.p + by <= 108 ? n.p + by : n.p }));
const scaled = (x: number) => (notes: readonly Note[], g: Ground) => { const [a] = spanOf(notes); return notes.map((n) => ({ ...n, t: a + (n.t - a) * x, d: Math.max(3, n.d * x) })).filter((n) => n.t < g.loop).map((n) => inside(n, g.loop)); };
const loudness = (f: (part: number) => number) => (notes: readonly Note[]) => { const [a] = spanOf(notes), b = Math.max(...notes.map((n) => n.t)); return notes.map((n) => ({ ...n, v: clamp(Math.round(f(b > a ? (n.t - a) / (b - a) : 1)), 1, 127) })); };
const roll = (order: (c: Note[]) => Note[]) => (notes: readonly Note[], g: Ground) => chordsOf(notes).flatMap((c) => { if (c.length < 2) return c; const end = Math.min(g.loop, c[0].t + Math.max(...c.map((n) => n.d))), row = order(c), out: Note[] = []; for (let i = 0, t = c[0].t; t < end; i++, t += g.snap) out.push({ ...row[i % row.length], t, d: Math.min(g.snap, end - t) }); return out; });

export const TOOLS: readonly { name: string; tools: readonly Tool[] }[] = [
  { name: k("Timing"), tools: [
    { id: "tidy", name: k("Onto the grid"), about: k("Moves every note to the nearest line"), run: each((n, g) => ({ ...n, t: Math.min(g.loop - g.snap, Math.round(n.t / g.snap) * g.snap) })) },
    { id: "loose", name: k("More human"), about: k("A little early, a little late, never the same twice"), run: each((n) => ({ ...n, t: n.t + (Math.random() - 0.5) * 8, v: clamp(Math.round(n.v + (Math.random() - 0.5) * 22), 1, 127) })) },
    { id: "fast", name: k("Twice as fast"), about: k("Half as long, in half the time"), run: scaled(0.5) },
    { id: "slow", name: k("Half as fast"), about: k("Twice as long. What no longer fits falls away"), run: scaled(2) },
    { id: "back", name: k("Backwards"), about: k("The last note comes first"), run: (notes, g) => { const [a, b] = spanOf(notes); return notes.map((n) => inside({ ...n, t: a + b - n.t - n.d }, g.loop)); } },
  ] },
  { name: k("Length"), tools: [
    { id: "join", name: k("Join up"), about: k("Every note lasts until the next one"), run: (notes, g) => { const c = chordsOf(notes); return c.flatMap((x, i) => x.map((n) => ({ ...n, d: Math.max(1, (c[i + 1]?.[0].t ?? Math.min(g.loop, (Math.floor(n.t / g.bar) + 1) * g.bar)) - n.t) }))); } },
    { id: "short", name: k("Short and crisp"), about: k("Leaves a gap after every note"), run: each((n) => ({ ...n, d: Math.max(6, Math.min(n.d / 2, STEP)) })) },
    { id: "chop", name: k("Chop"), about: k("Cuts long notes along the grid"), run: (notes, g) => notes.flatMap((n) => Array.from({ length: Math.ceil(n.d / g.snap) }, (_, i) => ({ ...n, t: n.t + i * g.snap, d: Math.min(g.snap, n.d - i * g.snap) }))) },
  ] },
  { name: k("Pitch"), tools: [
    { id: "up", name: k("Octave up"), about: k("The same notes, twelve keys higher"), run: up(12) },
    { id: "down", name: k("Octave down"), about: k("The same notes, twelve keys lower"), run: up(-12) },
    { id: "key", name: k("Into the key"), about: k("Moves wrong notes to the nearest right one"), run: each((n, g) => ({ ...n, p: clamp(intoKey(n.p, g.key), 21, 108) })) },
    { id: "flip", name: k("Upside down"), about: k("What went up now goes down"), run: (notes, g) => { const ps = notes.map((n) => n.p), sum = Math.min(...ps) + Math.max(...ps); return notes.map((n) => ({ ...n, p: clamp(intoKey(sum - n.p, g.key), 21, 108) })); } },
  ] },
  { name: k("Chords"), tools: [
    { id: "strum", name: k("Strum"), about: k("One string after another, like a guitar"), run: (notes, g) => chordsOf(notes).flatMap((c) => c.map((n, i) => { const by = Math.min(i * 5, n.d - 3); return inside({ ...n, t: n.t + by, d: n.d - by }, g.loop); })) },
    { id: "rise", name: k("Play upwards"), about: k("Chords become one note after another"), run: roll((c) => c) },
    { id: "wave", name: k("Up and down"), about: k("One note after another, up and back"), run: roll((c) => (c.length > 2 ? [...c, ...c.slice(1, -1).reverse()] : c)) },
  ] },
  { name: k("Loudness"), tools: [
    { id: "grow", name: k("Grow louder"), about: k("From quiet to loud"), run: loudness((x) => 45 + x * 75) },
    { id: "fade", name: k("Fade away"), about: k("From loud to quiet"), run: loudness((x) => 120 - x * 80) },
    { id: "even", name: k("All the same"), about: k("Every note at one loudness"), run: loudness(() => 100) },
  ] },
];

/* ---------- one row of a beat ---------- */
/** Hits spread as evenly as they can be. */
export function spread(hits: number, steps: number) { return Array.from({ length: steps }, (_, i) => (i * hits) % steps < hits && hits > 0); }
const LOUD = [112, 78, 92, 78];
export const fillRow = (p: number, every: number, from: number, loop: number): Note[] => { const out: Note[] = []; for (let t = from; t < loop; t += every) out.push({ t, d: STEP, p, v: LOUD[Math.round(t / every) % 4] }); return out; };
export const evenRow = (p: number, hits: number, snap: number, loop: number, bar: number): Note[] => { const steps = Math.round(bar / snap), one = spread(hits, steps); return Array.from({ length: Math.round(loop / snap) }, (_, i) => i).filter((i) => one[i % steps]).map((i) => ({ t: i * snap, d: STEP, p, v: i % steps ? 92 : 112 })); };
export const turnRow = (notes: readonly Note[], by: number, loop: number) => notes.map((n) => ({ ...n, t: (((n.t + by) % loop) + loop) % loop }));

/* ---------- something new ---------- */
const pick = <T,>(x: readonly T[]) => x[Math.floor(Math.random() * x.length)], chance = (x: number) => Math.random() < x;
/** A beat nobody has heard yet, built the way drummers build one. */
export function newBeat(g: Ground): Note[] {
  const out: Note[] = [], put = (p: number, t: number, v: number) => { if (t < g.loop && !out.some((n) => n.p === p && n.t === t)) out.push({ t, d: STEP, p, v }); }, four = chance(0.4), hat = pick([STEP, STEP * 2, STEP * 2]), back = pick([1, 1, 2]), extra = [6, 7, 10, 11, 14, 3].filter(() => chance(0.35));
  for (let a = 0; a < g.loop; a += g.bar) {
    const fill = a + g.bar >= g.loop && g.loop > g.bar;
    for (let b = 0; b * BEAT < g.bar; b++) { if (four || b % 4 === 0) put(0, a + b * BEAT, 116); if (b % 2) put(back, a + b * BEAT, 112); if (chance(0.3) && b % 2) put(2, a + b * BEAT, 96); }
    if (!four) for (const e of extra) if (e * STEP < g.bar && (e % 8 !== 4)) put(0, a + e * STEP, 92);
    for (let t = 0; t < g.bar; t += hat) if (chance(0.94)) put(4, a + t, t % BEAT ? pick([62, 74]) : 94);
    if (chance(0.7)) { const t = a + pick([6, 10, 14]) * STEP; if (t < a + g.bar) { put(5, t, 86); const i = out.findIndex((n) => n.p === 4 && n.t === t); if (i >= 0) out.splice(i, 1); } }
    if (chance(0.5)) for (const e of [3, 6, 11, 14]) if (chance(0.5) && e * STEP < g.bar) put(8, a + e * STEP, pick([66, 82]));
    if (fill && chance(0.7)) for (let i = 0; i < 4; i++) put(pick([6, 7, 1]), a + g.bar - (4 - i) * STEP, 80 + i * 10);
  }
  return out;
}
/** A new tune in the key: a short figure, said twice, with an answer and a way home. Where chords are known, the strong beats land on them. */
export function newTune(g: Ground, low: number, high: number, fits?: (t: number) => ReadonlySet<number> | null): Note[] {
  const steps = scaleOf(g.key).steps, all: number[] = []; for (let p = low; p <= high; p++) if (steps.includes((((p - g.key.root) % 12) + 12) % 12)) all.push(p);
  const mid = all.findIndex((p) => p >= (low + high) / 2 && (p - g.key.root) % 12 === 0), home = mid < 0 ? Math.floor(all.length / 2) : mid, unit = Math.max(STEP, Math.min(BEAT, g.snap)), figure = () => { const out: { t: number; d: number; go: number }[] = []; let t = chance(0.75) ? 0 : unit; while (t < g.bar) { const d = unit * pick([1, 2, 2, 3, 4]); if (chance(0.88)) out.push({ t, d: Math.min(d, g.bar - t), go: pick([-2, -1, -1, 1, 1, 2, 3]) }); t += d; } return out; };
  const a = figure(), b = figure(), out: Note[] = []; let i = home + pick([0, 2, 4]);
  for (let bar = 0; bar * g.bar < g.loop; bar++) { const last = (bar + 1) * g.bar >= g.loop, f = bar % 4 === 1 || bar % 4 === 3 ? b : a; if (bar % 2 === 0) i = home + (i > home + 5 ? 2 : i < home - 3 ? 0 : pick([0, 2])); f.forEach((n, j) => { i = clamp(i + n.go, Math.max(0, home - 5), Math.min(all.length - 1, home + 8)); if (last && j === f.length - 1) i = home; else if (n.t % BEAT === 0) { const c = fits?.(bar * g.bar + n.t); if (c) for (const d of [0, 1, -1, 2, -2]) if (all[i + d] !== undefined && c.has(((all[i + d] % 12) + 12) % 12)) { i += d; break; } } out.push({ t: bar * g.bar + n.t, d: n.d, p: all[i], v: n.t % BEAT ? 82 : 98 }); }); }
  return settle(out);
}
