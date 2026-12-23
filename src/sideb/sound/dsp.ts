/* Small building blocks for making a sound sample by sample. */
const TAU = Math.PI * 2;
export type Rand = () => number;
/** Always the same noise from the same seed, so a file sounds like what was played. */
export function seeded(n: number): Rand { let a = n >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export type Shape = "low" | "high" | "band" | "peak";
/** One filter over a whole sound, in place. */
export function filter(x: Float32Array, sr: number, type: Shape, f: number, q = 0.707, db = 0) {
  const w = (TAU * Math.min(f, sr * 0.45)) / sr, c = Math.cos(w), a = Math.sin(w) / (2 * q), A = 10 ** (db / 40);
  const [b0, b1, b2, a0, a1, a2] = type === "low" ? [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + a, -2 * c, 1 - a] : type === "high" ? [(1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + a, -2 * c, 1 - a]
    : type === "band" ? [a, 0, -a, 1 + a, -2 * c, 1 - a] : [1 + a * A, -2 * c, 1 - a * A, 1 + a / A, -2 * c, 1 - a / A];
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i], y = (b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
  return x;
}
export const make = (sr: number, seconds: number) => new Float32Array(Math.ceil(sr * seconds));
/** Adds one sound to another, louder or softer, later or at once. */
export function mix(to: Float32Array, x: Float32Array, level = 1, at = 0) { for (let i = 0; i < x.length && i + at < to.length; i++) to[i + at] += x[i] * level; return to; }
/** A decay that has lost 60 decibels after `decay` seconds. */
export function fall(x: Float32Array, sr: number, decay: number, attack = 0) {
  const k = 0.001 ** (1 / (decay * sr)), n = Math.max(1, attack * sr);
  for (let i = 0, e = 1; i < x.length; i++, e *= k) x[i] *= e * Math.min(1, i / n);
  return x;
}
export function noise(sr: number, seconds: number, r: Rand) { const x = make(sr, seconds); for (let i = 0; i < x.length; i++) x[i] = r() * 2 - 1; return x; }
/** A tone that slides from one pitch to another. */
export function slide(sr: number, seconds: number, from: number, to: number, glide: number, bend = 0) {
  const x = make(sr, seconds);
  for (let i = 0, p = 0; i < x.length; i++) { const t = i / sr, f = to + (from - to) * Math.exp(-t / glide) + bend * t; p += (TAU * f) / sr; x[i] = Math.sin(p); }
  return x;
}
/** Partials that each ring for their own time. */
export function ring(sr: number, seconds: number, parts: readonly (readonly [freq: number, level: number, decay: number])[]) {
  const x = make(sr, seconds);
  for (const [f, level, decay] of parts) {
    if (f > sr * 0.45) continue;
    const w = (TAU * f) / sr, k = 0.001 ** (1 / (decay * sr)), c = 2 * Math.cos(w) * k, k2 = k * k, n = Math.min(x.length, Math.ceil(decay * sr * 1.4));
    let a = 0, b = Math.sin(w) * k * level; // a sine that fades, worked out from its last two values
    for (let i = 0; i < n; i++) { x[i] += a; const y = c * b - k2 * a; a = b; b = y; }
  }
  return x;
}
export function drive(x: Float32Array, by: number) { const n = Math.tanh(by); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * by) / n; return x; }
/** Sets the highest peak, and lets the last moment fade so nothing clicks. */
export function finish(x: Float32Array, sr: number, peak = 0.9) {
  let top = 0; for (const v of x) { const a = Math.abs(v); if (a > top) top = a; }
  const g = peak / (top || 1), n = Math.min(x.length, Math.floor(sr * 0.02));
  for (let i = 0; i < x.length; i++) x[i] *= g * Math.min(1, (x.length - i) / n);
  return x;
}
/** A string, plucked: noise going round a loop that takes a little off the top each time. */
export function string(sr: number, seconds: number, f: number, o: { soft: number; pick: number; hold: number }, r: Rand) {
  const period = sr / f - 0.5, n = Math.floor(period), frac = period - n, x = make(sr, seconds), seed = new Float32Array(n + 1);
  let low = 0, mean = 0;
  for (let i = 0; i <= n; i++) { low += (r() * 2 - 1 - low) * o.soft; seed[i] = low; mean += low; }
  mean /= n + 1; for (let i = 0; i <= n; i++) seed[i] -= mean;
  const gap = Math.max(1, Math.round(o.pick * n)), loss = 0.001 ** (1 / (f * o.hold));
  for (let i = 0; i < x.length; i++) {
    if (i <= n) x[i] = seed[i] - (i >= gap ? seed[i - gap] : 0);
    else { const a = x[i - n], b = x[i - n - 1], c = i - n - 2 < 0 ? 0 : x[i - n - 2]; x[i] = loss * 0.5 * ((1 - frac) * (a + b) + frac * (b + c)); }
  }
  return x;
}
