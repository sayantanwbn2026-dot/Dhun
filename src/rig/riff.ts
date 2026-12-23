/*
  A GUITAR FOR SOMEONE WITHOUT ONE
  Plucked strings worked out from nothing, so a patch can be heard before
  anything is plugged in. No recording is used.
*/
/** One pluck: [beat, how long, notes from low to high, how hard]. */
const RIFF: readonly (readonly [number, number, readonly number[], number])[] = [
  [0, 0.9, [40, 47, 52], 1], [1, 0.4, [52], 0.7], [1.5, 0.4, [55], 0.75], [2, 0.9, [43, 50, 55], 0.95], [3, 0.4, [57], 0.75], [3.5, 0.4, [55], 0.7],
  [4, 0.9, [45, 52, 57], 1], [5, 0.4, [60], 0.8], [5.5, 0.4, [57], 0.7], [6, 1.7, [47, 54, 59], 0.9],
  [8, 0.45, [64], 0.9], [8.5, 0.45, [67], 0.85], [9, 0.95, [69], 0.95], [10, 0.45, [67], 0.8], [10.5, 0.45, [64], 0.8], [11, 0.95, [62], 0.85],
  [12, 3.4, [40, 47, 52, 55, 59, 64], 0.8],
];
export function riff(sr: number, bpm = 96): Float32Array<ArrayBuffer> {
  const beat = (60 / bpm) * sr, out = new Float32Array(Math.round(16 * beat)); let seed = 7; const noise = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; };
  for (const [at, long, notes, hard] of RIFF) notes.forEach((p, i) => {
    const f = 440 * 2 ** ((p - 69) / 12), T = sr / f - 0.5, N = Math.floor(T), frac = T - N, s = new Float32Array(N + 1); let lp = 0; for (let j = 0; j <= N; j++) { lp += (0.35 + 0.4 * hard) * (noise() - lp); s[j] = lp * hard; }
    // Picked near the bridge: some overtones are missing, as on a real string.
    const pick = Math.max(1, Math.round(N * 0.17)), t = s.slice(); for (let j = 0; j <= N; j++) s[j] = t[j] - t[(j + N + 1 - pick) % (N + 1)] * 0.8;
    const from = Math.round(at * beat + i * 0.009 * sr), n = Math.round(long * beat), fall = Math.round(0.05 * sr), keep = 0.9965 ** (110 / f) - (long < 0.5 ? 0.002 : 0); let w = 0, last = 0;
    for (let j = 0; j < n + fall && from + j < out.length; j++) { const a = s[w], b = s[(w + 1) % (N + 1)], v = a * (1 - frac) + b * frac; s[w] = keep * 0.5 * (v + last); last = v; w = (w + 1) % (N + 1); out[from + j] += v * (j > n ? 1 - (j - n) / fall : 1) * 0.42 / Math.sqrt(notes.length); }
  });
  let top = 0; for (const v of out) top = Math.max(top, Math.abs(v)); for (let i = 0; i < out.length; i++) out[i] *= 0.45 / top; return out;
}
