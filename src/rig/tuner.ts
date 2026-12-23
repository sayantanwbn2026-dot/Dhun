/*
  THE TUNER
  How high one string sounds, from the last tenth of a second of it.
*/
export type Heard = { f: number; /** The nearest note, 69 is A4. */ note: number; /** How far off it is, in hundredths of a step. */ cents: number; sure: number };
/** x: sound, newest last. low: the lowest string to expect, Hz. */
export function listen(x: Float32Array, sr: number, low = 28, high = 1400, a4 = 440): Heard | null {
  const n = Math.min(x.length, Math.ceil((sr / low) * 2.2)), from = x.length - n; let sum = 0; for (let i = from; i < x.length; i++) sum += x[i] * x[i]; if (Math.sqrt(sum / n) < 0.0015) return null;
  const min = Math.max(2, Math.floor(sr / high)), max = Math.min(n - 2, Math.ceil(sr / low)), m = new Float32Array(max + 2); let best = 0;
  for (let t = min; t <= max + 1; t++) { let ac = 0, en = 0; for (let i = from; i < x.length - t; i++) { ac += x[i] * x[i + t]; en += x[i] * x[i] + x[i + t] * x[i + t]; } m[t] = en ? (2 * ac) / en : 0; if (m[t] > best) best = m[t]; }
  if (best < 0.82) return null;
  // The first high enough hill is the note. Later ones are the same note an octave down.
  let at = 0, falling = false; for (let t = min + 1; t <= max; t++) { if (m[t] < 0) falling = true; if (falling && m[t] > best * 0.93 && m[t] >= m[t - 1] && m[t] >= m[t + 1]) { at = t; break; } } if (!at) return null;
  const [a, b, c] = [m[at - 1], m[at], m[at + 1]], q = a - 2 * b + c, f = sr / (at + (q ? (0.5 * (a - c)) / q : 0)), p = 69 + 12 * Math.log2(f / a4), note = Math.round(p); return { f, note, cents: (p - note) * 100, sure: b };
}
export const LETTERS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"], letter = (p: number) => LETTERS[((p % 12) + 12) % 12];
