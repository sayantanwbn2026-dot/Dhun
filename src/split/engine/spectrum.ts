/*
  The two steps around the network that turn sound into a picture of its
  pitches, and that picture back into sound. They follow Demucs to the sample:
  4096 long, a quarter forward each time, a Hann window, scaled by 1/64.
*/
export const LONG = 343980, BINS = 2048, FRAMES = 336;
const N = 4096, HOP = 1024, HEAD = 1536, BITS = 12;
const turn = new Uint16Array(N), cos = new Float64Array(N / 2), sin = new Float64Array(N / 2), hann = new Float64Array(N);
for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < BITS; b++) r |= ((i >> b) & 1) << (BITS - 1 - b); turn[i] = r; hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N); }
for (let i = 0; i < N / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / N); sin[i] = -Math.sin((2 * Math.PI * i) / N); }

/** In place. What goes in is already in bit-turned order. Four at a time, which needs fewer trips through memory than two. */
function fft(re: Float64Array, im: Float64Array) {
  for (let i = 0; i < N; i += 4) {
    const ar = re[i] + re[i + 1], ai = im[i] + im[i + 1], br = re[i] - re[i + 1], bi = im[i] - im[i + 1], cr = re[i + 2] + re[i + 3], ci = im[i + 2] + im[i + 3], dr = re[i + 2] - re[i + 3], di = im[i + 2] - im[i + 3];
    re[i] = ar + cr; im[i] = ai + ci; re[i + 2] = ar - cr; im[i + 2] = ai - ci; re[i + 1] = br + di; im[i + 1] = bi - dr; re[i + 3] = br - di; im[i + 3] = bi + dr;
  }
  for (let h = 4; h < N; h *= 4) {
    const s1 = N / (h * 4), s2 = s1 * 2;
    for (let j = 0; j < h; j++) {
      const wr = cos[j * s2], wi = sin[j * s2], vr = cos[j * s1], vi = sin[j * s1];
      for (let i = j; i < N; i += h * 4) {
        const b = i + h, c = b + h, d = c + h;
        const br = re[b] * wr - im[b] * wi, bi = re[b] * wi + im[b] * wr, dr = re[d] * wr - im[d] * wi, di = re[d] * wi + im[d] * wr;
        const pr = re[i] + br, pi = im[i] + bi, qr = re[i] - br, qi = im[i] - bi, er = re[c] + dr, ei = im[c] + di, fr = re[c] - dr, fi = im[c] - di;
        const xr = er * vr - ei * vi, xi = er * vi + ei * vr, yr = fr * vr - fi * vi, yi = fr * vi + fi * vr;
        re[i] = pr + xr; im[i] = pi + xi; re[c] = pr - xr; im[c] = pi - xi; re[b] = qr + yi; im[b] = qi - yr; re[d] = qr - yi; im[d] = qi + yr;
      }
    }
  }
}
const re = new Float64Array(N), im = new Float64Array(N);

/** Both sides at once: one is the real half and the other the imaginary half of the same transform. `out` is [left re, left im, right re, right im] x bins x frames. */
export function forth(l: Float32Array, r: Float32Array, out: Float32Array) {
  const P = BINS * FRAMES, last = 2 * (LONG - 1);
  for (let f = 0; f < FRAMES; f++) {
    const from = f * HOP - HEAD;
    for (let i = 0; i < N; i++) { let x = from + i; if (x < 0) x = -x; else if (x >= LONG) x = last - x; const g = hann[i] / 64, t = turn[i]; re[t] = l[x] * g; im[t] = r[x] * g; }
    fft(re, im);
    for (let k = 0, o = f; k < BINS; k++, o += FRAMES) {
      const m = (N - k) & (N - 1), a = re[k], b = im[k], c = re[m], d = im[m];
      out[o] = (a + c) / 2; out[o + P] = (b - d) / 2; out[o + 2 * P] = (b + d) / 2; out[o + 3 * P] = (c - a) / 2;
    }
  }
}
/** The way back for one instrument, added onto `l` and `r`. `at` is where its four pictures start in `spec`. */
export function back(spec: Float32Array, at: number, l: Float32Array, r: Float32Array) {
  const P = BINS * FRAMES;
  for (let f = 0; f < FRAMES; f++) {
    re[turn[BINS]] = im[turn[BINS]] = 0;
    // The inverse is the same transform with the imaginary half turned over, going in and coming out.
    for (let k = 0, o = at + f; k < BINS; k++, o += FRAMES) {
      const a = spec[o], c = spec[o + 2 * P], b = k ? spec[o + P] : 0, d = k ? spec[o + 3 * P] : 0, t = turn[k];
      re[t] = a - d; im[t] = -(b + c);
      if (k) { const m = turn[N - k]; re[m] = a + d; im[m] = -(c - b); }
    }
    fft(re, im);
    const from = f * HOP - HEAD, a = Math.max(0, -from), z = Math.min(N, LONG - from);
    for (let i = a; i < z; i++) { const g = hann[i] / 96; l[from + i] += re[i] * g; r[from + i] -= im[i] * g; }
  }
}
