/*
  What a song is made of, worked out on the visitor's own device: its shape for
  the picture, its tempo, where the first beat falls, and its key.
*/
export const BIN = 512;
export type Shape = { peak: Float32Array; /** 0 is all bass, 1 is all treble. */ tone: Float32Array; top: number };
export type Key = { root: number; minor: boolean };
export type Facts = { shape: Shape; bpm: number | null; first: number; key: Key | null; wide: boolean };

const rest = () => new Promise<void>((ok) => setTimeout(ok, 0));

export async function study(b: AudioBuffer): Promise<Facts> {
  const L = b.getChannelData(0), R = b.numberOfChannels > 1 ? b.getChannelData(1) : L, sr = b.sampleRate, n = b.length;
  const HOP = 256, frames = Math.floor(n / HOP), low = new Float32Array(frames), high = new Float32Array(frames);
  const bins = Math.ceil(n / BIN), peak = new Float32Array(bins), tone = new Float32Array(bins);
  const k = 1 - Math.exp((-2 * Math.PI * 150) / sr);
  let lp = 0, was = 0, mid = 0, side = 0, top = 0.05;
  for (let f = 0; f < frames; f++) {
    let a = 0, h = 0, p = 0;
    for (let i = f * HOP, end = i + HOP; i < end; i++) {
      const m = (L[i] + R[i]) * 0.5, s = L[i] - R[i];
      lp += (m - lp) * k; a += lp * lp; const d = m - was; was = m; h += d * d;
      mid += m * m; side += s * s;
      const v = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (v > p) p = v;
    }
    low[f] = a / HOP; high[f] = h / HOP;
    const q = f >> 1; if (p > peak[q]) peak[q] = p;
    if (p > top) top = p;
    tone[q] += h / (h + a * 0.6 + 1e-9) / 2;
    if (f % 16384 === 16383) await rest();
  }
  const beat = await tempo(low, high, sr / HOP);
  await rest();
  return { shape: { peak, tone, top }, ...(beat ? { bpm: beat.bpm, first: Math.round(beat.first * HOP) } : { bpm: null, first: 0 }), key: await findKey(L, R, sr), wide: side > mid * 0.004 };
}

/** The beat, from how suddenly the lows and highs arrive. Null when nothing repeats clearly. */
async function tempo(low: Float32Array, high: Float32Array, fps: number) {
  const n = low.length, env = new Float32Array(n);
  if (n < fps * 4) return null;
  const level = (x: Float32Array) => { let m = 0; for (const v of x) m += v; return m / x.length + 1e-9; }, fl = level(low) * 0.02, fh = level(high) * 0.02;
  for (let i = 2; i < n; i++) env[i] = Math.max(0, Math.log((low[i] + fl) / (low[i - 2] + fl))) + 0.6 * Math.max(0, Math.log((high[i] + fh) / (high[i - 2] + fh)));
  // Only what stands out from its surroundings counts.
  const w = Math.round(fps * 0.4); let sum = 0; const flat = new Float32Array(n);
  for (let i = 0; i < n + w; i++) { if (i < n) sum += env[i]; if (i >= 2 * w) sum -= env[i - 2 * w]; const c = i - w; if (c >= 0 && c < n) flat[c] = Math.max(0, env[c] - sum / (2 * w)); }

  const m = Math.min(n, Math.round(fps * 90)), from = Math.max(0, Math.floor((n - m) / 2));
  const lag = (d: number) => { let s = 0; for (let i = from + d; i < from + m; i++) s += flat[i] * flat[i - d]; return s / (m - d); };
  const lo = Math.floor((fps * 60) / 190), hi = Math.ceil((fps * 60) / 65), ac = new Map<number, number>(), at = (d: number) => { let v = ac.get(d); if (v === undefined) ac.set(d, (v = lag(d))); return v; };
  let best = 0, score = -1;
  for (let d = lo; d <= hi; d++) {
    const bpm = (fps * 60) / d, s = (at(d) + 0.6 * Math.max(at(2 * d - 1), at(2 * d), at(2 * d + 1)) + 0.4 * Math.max(at(4 * d - 2), at(4 * d - 1), at(4 * d), at(4 * d + 1), at(4 * d + 2))) * Math.exp(-0.5 * (Math.log2(bpm / 118) / 0.75) ** 2);
    if (s > score) { score = s; best = d; }
  }
  await rest();
  // Fold the song onto one beat. The right length piles every beat on one spot.
  const PH = 40, fold = (period: number, a: number, b: number) => {
    const h = new Float32Array(PH);
    for (let i = a; i < b; i++) if (flat[i]) { const x = i / period; h[Math.floor((x - Math.floor(x)) * PH) % PH] += flat[i]; }
    let top = 0, all = 0, where = 0;
    for (let p = 0; p < PH; p++) { const v = h[p] + 0.5 * (h[(p + 1) % PH] + h[(p + PH - 1) % PH]); all += h[p]; if (v > top) { top = v; where = p; } }
    return { v: top / (all || 1), where, h };
  };
  let period = best, v = 0;
  const search = (span: number, step: number, a: number, b: number) => { const c = period; v = 0; for (let x = -span; x <= span; x += step) { const r = fold(c * (1 + x), a, b); if (r.v > v) { v = r.v; period = c * (1 + x); } } };
  const third = Math.min(n, Math.round(fps * 24)), mid = Math.max(0, Math.floor((n - third) / 2));
  search(0.025, 0.0006, mid, mid + third); await rest();
  const more = Math.min(n, Math.round(fps * 80)), m2 = Math.max(0, Math.floor((n - more) / 2));
  search(0.0009, 0.00008, m2, m2 + more); await rest();
  if (n > more * 1.2) search(0.00012, 0.000012, 0, n);
  let bpm = (fps * 60) / period;
  // Studio tempos are nearly always whole numbers.
  if (Math.abs(bpm - Math.round(bpm)) < 0.03) { const p = (fps * 60) / Math.round(bpm); if (fold(p, 0, n).v > v * 0.97) { period = p; bpm = Math.round(bpm); } }
  const all = fold(period, 0, n), h = all.h, p0 = all.where, around = [-1, 0, 1].map((d) => h[(p0 + d + PH) % PH]);
  if (all.v < 0.085) return null; // an even spread would give 0.05
  const phase = ((p0 + 0.5 + (around[2] - around[0]) / (around[0] + around[1] + around[2] || 1)) / PH) * period;
  // Beat one is the one of four with the most weight under it.
  const weight = [0, 0, 0, 0];
  for (let b = 0; phase + b * period < n - 8; b++) { const i = Math.round(phase + b * period); for (let j = 0; j < 8; j++) weight[b % 4] += low[i + j]; }
  let one = 0;
  weight.forEach((x, i) => { if (x > weight[one] * 1.04) one = i; });
  // The rise is seen two steps wide, so the hit itself is a touch earlier.
  return { bpm, first: Math.max(0, phase + one * period - 0.5) };
}

/** Which twelve notes the song leans on, against the usual pattern of each key. */
async function findKey(L: Float32Array, R: Float32Array, sr: number): Promise<Key | null> {
  const N = 16384, re = new Float32Array(N), im = new Float32Array(N), chroma = new Float64Array(12), jobs = Math.min(72, Math.floor(L.length / N));
  if (jobs < 4) return null;
  for (let j = 0; j < jobs; j++) {
    const at = Math.floor(((L.length - N) * (j + 0.5)) / jobs);
    for (let i = 0; i < N; i++) { re[i] = (L[at + i] + R[at + i]) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); im[i] = 0; }
    fft(re, im);
    const one = new Float64Array(12);
    for (let b = Math.ceil((65 * N) / sr); b < (1600 * N) / sr; b++) {
      const e = Math.hypot(re[b], im[b]);
      if (e < Math.hypot(re[b - 1], im[b - 1]) || e < Math.hypot(re[b + 1], im[b + 1])) continue;
      const midi = 69 + 12 * Math.log2((b * sr) / N / 440), near = Math.round(midi);
      if (Math.abs(midi - near) < 0.35) one[((near % 12) + 12) % 12] += Math.sqrt(e);
    }
    const s = one.reduce((a, x) => a + x, 0);
    if (s) one.forEach((x, i) => (chroma[i] += x / s));
    if (j % 8 === 7) await rest();
  }
  const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const like = (p: number[], root: number) => { const mp = p.reduce((a, x) => a + x, 0) / 12, mc = chroma.reduce((a, x) => a + x, 0) / 12; let t = 0, a = 0, c = 0; for (let i = 0; i < 12; i++) { const x = p[i] - mp, y = chroma[(i + root) % 12] - mc; t += x * y; a += x * x; c += y * y; } return t / Math.sqrt(a * c || 1); };
  let key: Key | null = null, top = 0.45; // a drum loop has no key
  for (let root = 0; root < 12; root++) for (const minor of [false, true]) { const v = like(minor ? MINOR : MAJOR, root); if (v > top) { top = v; key = { root, minor }; } }
  return key;
}

function fft(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, a = (-2 * Math.PI) / len;
    for (let k = 0; k < half; k++) {
      const c = Math.cos(a * k), s = Math.sin(a * k);
      for (let i = k; i < n; i += len) { const j = i + half, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; }
    }
  }
}

/* ---------- the effects ---------- */
export type Fx = { low: number; mid: number; high: number; /** -1 only bass, 0 open, 1 only treble. */ filter: number; room: number; voice: boolean };
export const PLAIN: Fx = { low: 0, mid: 0, high: 0, filter: 0, room: 0, voice: true };

/** Built the same way for playing and for exporting, so both sound alike. Left alone, it changes nothing. */
export function effects(ctx: BaseAudioContext, room: AudioBuffer | null, fx: Fx) {
  const gain = (v: number) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const biquad = (type: BiquadFilterType, f: number, q = 0.707) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const input = gain(1), sum = gain(1), nyq = ctx.sampleRate / 2;
  input.channelCount = 2; input.channelCountMode = "explicit";
  const all = gain(1), sides = gain(0);
  input.connect(all).connect(sum);
  // A voice sits in the middle. What differs between left and right stays, with the bass and the air put back.
  const split = ctx.createChannelSplitter(2), join = ctx.createChannelMerger(2), l = [gain(0.5), gain(-0.5)], r = [gain(-0.5), gain(0.5)], mono = gain(1);
  input.connect(split);
  split.connect(l[0], 0); split.connect(l[1], 1); split.connect(r[0], 0); split.connect(r[1], 1);
  l.forEach((g) => g.connect(join, 0, 0)); r.forEach((g) => g.connect(join, 0, 1));
  mono.channelCount = 1; mono.channelCountMode = "explicit";
  const b1 = biquad("lowpass", 130), b2 = biquad("lowpass", 130), h1 = biquad("highpass", 9500);
  input.connect(mono); mono.connect(b1).connect(b2).connect(sides); mono.connect(h1).connect(sides); join.connect(sides); sides.connect(sum);

  const low = biquad("lowshelf", 180), mid = biquad("peaking", 1000, 0.7), high = biquad("highshelf", 4200), lp = biquad("lowpass", nyq), hp = biquad("highpass", 0), out = gain(1);
  sum.connect(low).connect(mid).connect(high).connect(lp).connect(hp).connect(out);
  const send = gain(0), verb = ctx.createConvolver();
  verb.buffer = room; hp.connect(send).connect(verb).connect(out);
  const set = (f: Fx, t: number, k: number) => {
    const go = (p: AudioParam, v: number) => { if (k) p.setTargetAtTime(v, t, k); else p.value = v; };
    go(all.gain, f.voice ? 1 : 0); go(sides.gain, f.voice ? 0 : 1);
    go(low.gain, f.low); go(mid.gain, f.mid); go(high.gain, f.high);
    go(lp.frequency, f.filter < 0 ? 120 * (nyq / 120) ** (1 + f.filter) : nyq); go(hp.frequency, f.filter > 0 ? 20 * 300 ** f.filter : 0);
    go(send.gain, f.room * 2.2);
  };
  set(fx, 0, 0);
  return { input, out, set, verb };
}
