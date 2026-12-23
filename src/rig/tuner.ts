/*
  THE TUNER
  How high one string sounds, from the last tenth of a second of it.
*/
export type Heard = { f: number; /** The nearest note, 69 is A4. */ note: number; /** How far off it is, in hundredths of a step. */ cents: number; sure: number };
/** x: sound, newest last. low and high: the lowest and the highest string to expect, Hz. */
export function listen(x: Float32Array, sr: number, low = 28, high = 1400, a4 = 440): Heard | null {
  let sum = 0; for (let i = x.length - Math.min(x.length, 8192); i < x.length; i++) sum += x[i] * x[i]; if (Math.sqrt(sum / Math.min(x.length, 8192)) < 0.0015) return null;
  // Hiss lies above the strings and rumble below them, so both are taken out first. Fewer points are then enough.
  const D = Math.max(1, Math.floor(sr / high / 14)), r = sr / D, N = Math.floor(x.length / D), y = new Float32Array(N), slow = 1 - Math.exp((-2 * Math.PI * low * 0.5) / r); let base = 0, raw1 = 0, raw2 = 0;
  for (let i = 0; i < N; i++) { let v = 0; const at = x.length - (N - i) * D; for (let j = 0; j < D; j++) v += x[at + j]; v /= D; const s = (v + 2 * raw1 + raw2) / 4; raw2 = raw1; raw1 = v; base += (s - base) * slow; y[i] = s - base; }
  const n = Math.min(N, Math.ceil((r / low) * 5)), from = N - n, min = Math.max(2, Math.floor(r / high / 1.9)), max = Math.min(n - 3, Math.ceil(r / low));
  /** How alike the sound is to itself one step of t later: 1 is the same. */
  const like = (t: number, a = from) => { let ac = 0, en = 0; for (let i = a; i < N - t; i++) { ac += y[i] * y[i + t]; en += y[i] * y[i] + y[i + t] * y[i + t]; } return en ? (2 * ac) / en : 0; };
  const m = new Float32Array(max + 2); let best = 0; for (let t = min; t <= max + 1; t++) { m[t] = like(t); if (m[t] > best) best = m[t]; }
  if (best < 0.8) return null;
  // The first high enough hill is the note. Later ones are the same note an octave down.
  let at = 0, falling = false; for (let t = min + 1; t <= max; t++) { if (m[t] < 0) falling = true; if (falling && m[t] > best * 0.93 && m[t] >= m[t - 1] && m[t] >= m[t + 1]) { at = t; break; } } if (!at) return null;
  const top = (a: number, b: number, c: number) => { const q = a - 2 * b + c; return q ? (0.5 * (a - c)) / q : 0; }; let one = at + top(m[at - 1], m[at], m[at + 1]);
  // Many rounds of the string in a row say more exactly how long one is than one round does.
  for (const k of [2, 3, 4, 6, 8, 11, 15, 20, 27]) {
    let t = Math.round(one * k); if (t > N * 0.6) break; let v = [like(t - 1, 0), like(t, 0), like(t + 1, 0)];
    for (let go = 0; go < 3 && (v[0] > v[1] || v[2] > v[1]); go++) { t += v[2] > v[0] ? 1 : -1; v = [like(t - 1, 0), like(t, 0), like(t + 1, 0)]; }
    const next = (t + top(v[0], v[1], v[2])) / k; if (v[1] < best * 0.75 || v[0] > v[1] || v[2] > v[1] || Math.abs(next / one - 1) > 0.02) break; one = next;
  }
  const f = r / one, p = 69 + 12 * Math.log2(f / a4), note = Math.round(p); return { f, note, cents: (p - note) * 100, sure: m[at] };
}
export const LETTERS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"], letter = (p: number) => LETTERS[((p % 12) + 12) % 12];
