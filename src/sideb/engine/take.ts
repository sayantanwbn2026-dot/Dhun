/* What is worked out from a recording: which part of it to keep, which side it is on, and how late it came in. */
export type Reel = { /** The frame of the audio clock it starts on. */ from: number; x: Float32Array[] }[];
/** A moment the music was held up, and for how long, in frames. */
export type Gap = { at: number; by: number };

/** Everything between two frames. What is missing is silence, and time the music lost is left out. */
export function splice(reel: Reel, from: number, long: number, gaps: readonly Gap[] = []): Float32Array<ArrayBuffer>[] {
  const wide = reel.some((r) => r.x.length > 1) ? 2 : 1, out = Array.from({ length: wide }, () => new Float32Array(long));
  // Stretches of the clock, and where each one goes.
  const runs: { a: number; b: number; to: number }[] = []; let a = from, to = 0;
  for (const g of [...gaps].filter((g) => g.by > 0).sort((p, q) => p.at - q.at)) { if (g.at < a) continue; runs.push({ a, b: g.at, to }); to += g.at - a; a = g.at + g.by; }
  runs.push({ a, b: a + Math.max(0, long - to), to });
  for (const r of reel) {
    const n = r.x[0].length;
    for (const s of runs) {
      const p = Math.max(r.from, s.a), q = Math.min(r.from + n, s.b); if (q <= p) continue;
      const at = s.to + p - s.a, most = Math.min(q - p, long - at); if (most <= 0) continue;
      // One input is heard in the middle, even when the rest of the recording has two.
      for (let c = 0; c < wide; c++) out[c].set((r.x[c] ?? r.x[0]).subarray(p - r.from, p - r.from + most), at);
    }
  }
  return out;
}
/** A guitar in one socket of a sound card belongs in the middle, not on one side. Real stereo stays as it is. */
export function settleSides(x: Float32Array<ArrayBuffer>[]): Float32Array<ArrayBuffer>[] {
  if (x.length < 2) return x;
  let a = 0, b = 0, d = 0; const [l, r] = x; for (let i = 0; i < l.length; i++) { a += l[i] * l[i]; b += r[i] * r[i]; const e = l[i] - r[i]; d += e * e; }
  if (b <= a * 0.0025) return [l]; if (a <= b * 0.0025) return [r];
  return d <= (a + b) * 0.0005 ? [l] : x;
}
/** Did it hit the ceiling? A few samples in a row at the very top is where it breaks up. */
export function burst(x: readonly Float32Array[]) { for (const c of x) { let run = 0; for (const v of c) { if (v > 0.995 || v < -0.995) { if (++run > 3) return true; } else run = 0; } } return false; }

/** A short sweep. It stands out from any noise, and shows to the sample when it came back. */
export function chirp(sr: number) { const n = Math.round(sr * 0.014), x = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / sr, k = i / n; x[i] = Math.sin(2 * Math.PI * (900 * t + (5200 / 0.014) * t * t * 0.5)) * Math.sin(Math.PI * k) ** 0.5; } return x; }
/** How many frames after `from` the sweep came back, and how sure that is, from 0 to 1. */
export function lateness(x: Float32Array, y: Float32Array, from: number, most: number) {
  const n = y.length; let yy = 1e-9, xx = 0, best = 0, at = 0; for (const v of y) yy += v * v;
  for (let i = 0; i < n; i++) xx += (x[from + i] ?? 0) ** 2;
  for (let d = 0; d < most; d++) {
    let s = 0; for (let i = 0; i < n; i++) s += (x[from + d + i] ?? 0) * y[i];
    const r = xx > 1e-6 ? Math.abs(s) / Math.sqrt(xx * yy) : 0; if (r > best) { best = r; at = d; }
    xx += (x[from + d + n] ?? 0) ** 2 - (x[from + d] ?? 0) ** 2;
  }
  return { at, sure: best };
}
/** What most of the sweeps agree on. Nothing when they don't. */
export function agree(all: readonly { at: number; sure: number }[], near: number) {
  const good = all.filter((x) => x.sure > 0.3).map((x) => x.at).sort((a, b) => a - b); if (good.length < 3) return null;
  const mid = good[Math.floor(good.length / 2)], same = good.filter((v) => Math.abs(v - mid) <= near); return same.length >= Math.max(3, all.length * 0.6) ? same.reduce((n, v) => n + v, 0) / same.length : null;
}
