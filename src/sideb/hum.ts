import { BEAT, STEP, clamp, inKey, intoKey, type Key, type Note } from "./model";

/*
  HUM IT
  A tune someone hums becomes notes, and a beat someone says becomes drums. All
  of it is worked out in the browser. How high a voice is comes from how soon its
  wave repeats. A mouth makes three kinds of hit that are easy to tell apart: a
  low boom, a sharp ts, and everything in between.
*/
export type Sung = { /** Seconds. */ at: number; long: number; /** In half steps, with everything in between. */ pitch: number; /** 0 to 1. */ loud: number };
const HOP = 0.01;
/** Fewer samples, with what is too high taken out first. */
function thin(x: Float32Array, by: number) {
  if (by <= 1) return x; const out = new Float32Array(Math.floor(x.length / by)); let a = 0, b = 0; const c = 1 - Math.exp(-2 * Math.PI * 0.35 / by);
  for (let i = 0, j = 0; j < out.length; i++) { a += (x[i] - a) * c; b += (a - b) * c; if (i % by === by - 1) out[j++] = b; } return out;
}
/** How high the voice is every hundredth of a second, how loud, and how sure that is. */
export function trail(x: Float32Array, sr: number) {
  const by = Math.max(1, Math.round(sr / 11025)), y = thin(x, by), r = sr / by, hop = Math.round(r * HOP), low = Math.floor(r / 1000), high = Math.ceil(r / 75), win = Math.round(r * 0.03), n = Math.max(0, Math.floor((y.length - win - high) / hop)), pitch = new Float32Array(n), loud = new Float32Array(n), d = new Float32Array(high + 1);
  for (let f = 0; f < n; f++) {
    const o = f * hop; let e = 0; for (let i = 0; i < win; i++) e += y[o + i] ** 2; loud[f] = Math.sqrt(e / win); if (loud[f] < 0.0015) continue;
    let sum = 0, best = 0, bestV = 1;
    for (let t = 1; t <= high; t++) { let s = 0; for (let i = 0; i < win; i++) { const q = y[o + i] - y[o + i + t]; s += q * q; } sum += s; d[t] = sum ? (s * t) / sum : 1; }
    // The first good dip is the voice itself. A deeper one further on is the same wave twice.
    for (let t = low; t < high; t++) if (d[t] < 0.16 && d[t] <= d[t + 1]) { best = t; bestV = d[t]; break; }
    if (!best) for (let t = low; t < high; t++) if (d[t] < bestV) { bestV = d[t]; best = t; }
    if (!best || bestV > 0.3) continue; const a = d[best - 1], c = d[best + 1], bend = a + c - 2 * d[best], at = best + (bend ? clamp((a - c) / (2 * bend), -0.5, 0.5) : 0); pitch[f] = 69 + 12 * Math.log2(r / at / 440);
  }
  return { pitch, loud, hop: hop / r };
}
const middle = (a: ArrayLike<number>) => { const s = Array.from(a).sort((x, y) => x - y); return s[s.length >> 1]; };
/** The notes in it: where the voice holds still, until it moves on, stops or starts again. */
export function sung(x: Float32Array, sr: number): Sung[] {
  const { pitch, loud, hop } = trail(x, sr), n = pitch.length, top = [...loud].sort((a, b) => a - b)[Math.floor(n * 0.95)] ?? 0, gate = Math.max(0.003, top * 0.14), out: Sung[] = [];
  // One odd reading between two that agree is a slip, not a note.
  const p = pitch.map((v, i) => { const near = [pitch[i - 2], pitch[i - 1], v, pitch[i + 1], pitch[i + 2]].filter((q) => q > 0); return near.length > 2 && v && loud[i] > gate ? middle(near) : 0; });
  let run: number[] = [], from = 0, off = 0; const close = (to: number) => { if (run.length * hop >= 0.07) { const body = run.slice(Math.floor(run.length * 0.2), Math.max(1, Math.ceil(run.length * 0.9))); out.push({ at: from * hop, long: (to - from) * hop, pitch: middle(body), loud: clamp(Math.max(...loud.slice(from, to)) / (top || 1), 0, 1) }); } run = []; off = 0; };
  for (let i = 0; i < n; i++) {
    if (!p[i]) { if (run.length && ++off > 3) close(i - off + 1); continue; }
    if (!run.length) { from = i; run = [p[i]]; off = 0; continue; }
    const here = middle(run.slice(-12)), next = p.slice(i, i + 6).filter((q) => q > 0);
    // Said again on the same note: the voice dips and comes back.
    const dip = i > from + 6 && loud[i] > gate * 1.5 && loud[i] > Math.min(loud[i - 3] ?? 1, loud[i - 4] ?? 1, loud[i - 5] ?? 1) * 1.9 && Math.max(...loud.slice(from, i)) > Math.min(loud[i - 3], loud[i - 4], loud[i - 5]) * 1.9;
    if (dip || (next.length > 3 && Math.abs(middle(next) - here) > 0.65)) { close(i); from = i; run = [p[i]]; continue; }
    run.push(p[i]); off = 0;
  }
  close(n); return out;
}
/** Nobody hums at exactly concert pitch. This is how far off they were, found from every note together. */
export function drift(all: readonly Sung[], key: Key) {
  let best = 0, least = Infinity;
  for (let d = -0.5; d < 0.5; d += 0.05) { let e = Math.abs(d) * 0.02; for (const s of all) { const q = s.pitch + d, m = Math.round(q); e += Math.min(0.5, Math.abs(q - m) + (inKey(m, key) ? 0 : 0.35)) * Math.min(0.6, s.long); } if (e < least) { least = e; best = d; } }
  return best;
}
/** On the grid, in the key, and in the octave where the instrument sounds good. `tick` turns seconds into places. */
export function tune(all: readonly Sung[], key: Key, tick: (s: number) => number, long: number, near: number, grid = STEP): Note[] {
  if (!all.length) return []; const d = drift(all, key), notes: Note[] = [];
  for (const s of all) {
    const t = Math.round(tick(s.at) / grid) * grid, end = Math.max(t + grid, Math.round(tick(s.at + s.long) / grid) * grid); if (t < 0 || t >= long) continue;
    const last = notes[notes.length - 1]; if (last && last.t === t) { if (s.long < 0.12) continue; notes.pop(); } else if (last && last.t + last.d > t) last.d = t - last.t;
    notes.push({ t, d: Math.min(end, long) - t, p: intoKey(Math.round(s.pitch + d), key), v: Math.round(62 + 50 * s.loud) });
  }
  const mid = middle(notes.map((n) => n.p)), move = Math.round((near - mid) / 12) * 12; return notes.map((n) => ({ ...n, p: clamp(n.p + move, 24, 105) }));
}

export type Hit = { at: number; what: "kick" | "snare" | "hat"; loud: number };
/** A beat made with the mouth. */
export function hits(x: Float32Array, sr: number): Hit[] {
  const hop = Math.round(sr * 0.005), n = Math.floor(x.length / hop), env = new Float32Array(n), out: Hit[] = []; let top = 0;
  for (let f = 0; f < n; f++) { let e = 0; for (let i = f * hop; i < (f + 1) * hop; i++) e += x[i] ** 2; env[f] = Math.sqrt(e / hop); if (env[f] > top) top = env[f]; }
  if (top < 0.004) return []; let last = -99;
  for (let f = 0; f < n; f++) {
    const before = Math.min(...[f - 2, f - 3, f - 4, f - 5].map((i) => env[i] ?? 0)), now = Math.max(env[f], env[f + 1] ?? 0);
    if (now < top * 0.13 || now < before * 2.2 + top * 0.03 || f - last < 15) continue; last = f;
    // How it is spread over low, middle and high in the first moment says what it is.
    const a = f * hop, b = Math.min(x.length, a + Math.round(sr * 0.05)), c1 = 1 - Math.exp((-2 * Math.PI * 200) / sr), c2 = 1 - Math.exp((-2 * Math.PI * 4500) / sr); let l1 = 0, l2 = 0, h1 = 0, h2 = 0, low = 0, high = 0, all = 0;
    for (let i = a; i < b; i++) { const v = x[i]; l1 += (v - l1) * c1; l2 += (l1 - l2) * c1; h1 += (v - h1) * c2; h2 += (v - h1 - h2) * c2; low += l2 * l2; high += (v - h1) ** 2; all += v * v; }
    void h2; out.push({ at: a / sr, what: low > all * 0.22 ? "kick" : high > all * 0.42 ? "hat" : "snare", loud: clamp(Math.max(...env.slice(f, f + 6)) / top, 0, 1) });
  }
  return out;
}
/** Every kit has these three in the same places. */
const PADS = { kick: 0, snare: 1, hat: 4 } as const;
export function beat(all: readonly Hit[], tick: (s: number) => number, long: number, grid = STEP): Note[] {
  const seen = new Set<string>(); return all.flatMap((h) => { const t = Math.round(tick(h.at) / grid) * grid, p = PADS[h.what], key = `${t}:${p}`; if (t < 0 || t >= long || seen.has(key)) return []; seen.add(key); return [{ t, d: grid, p, v: Math.round(60 + 60 * h.loud) }]; }).sort((a, b) => a.t - b.t || a.p - b.p);
}
/** The shortest whole number of bars that holds it. Up to four, it is a pattern of 1, 2 or 4. */
export function barsFor(notes: readonly Note[], bar: number) { const n = Math.max(1, Math.ceil((notes.reduce((m, q) => Math.max(m, q.t + BEAT / 4), 0)) / bar)); return n <= 2 ? n : n <= 4 ? 4 : Math.min(16, n); }
