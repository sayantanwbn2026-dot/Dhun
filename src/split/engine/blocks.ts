import { LONG } from "./spectrum";

/*
  A song is split in pieces of 7.8 seconds that share a quarter with the next
  one. In the shared part one fades into the other, so no seam can be heard,
  in whatever order the pieces are made.
*/
/** What two pieces share, how far apart they start, and how much louder than the song an instrument may be. */
export const SHARE = LONG / 4, STEP = LONG - SHARE, ROOM = 2;
/** The instruments in the order the network gives them. The third is worked out from the others, see `rest`. */
export const NET = ["drums", "bass", "other", "vocals", "guitar", "piano"] as const;
/** The five that are kept. Everything else is the song without them, so all six together are exactly the song. */
export const KEPT = ["vocals", "drums", "bass", "guitar", "piano"] as const;
export const blocksOf = (frames: number) => Math.max(1, Math.ceil((frames - SHARE) / STEP));
export const blockAt = (frame: number, frames: number) => Math.min(blocksOf(frames) - 1, Math.max(0, Math.floor(frame / STEP)));
export const spanOf = (k: number, frames: number) => [k * STEP, k === blocksOf(frames) - 1 ? frames : (k + 1) * STEP] as const;

const toInt = (v: number) => { const x = Math.round((v * 32767) / ROOM); return x > 32767 ? 32767 : x < -32768 ? -32768 : x; };

/** Puts finished pieces where they belong and fades them into their neighbours. */
export class Seams {
  private heads = new Map<number, Float32Array[]>(); private tails = new Map<number, Float32Array[]>(); readonly done: Uint8Array; readonly count: number;
  constructor(private parts: readonly Int16Array[], private frames: number) { this.count = blocksOf(frames); this.done = new Uint8Array(this.count); }
  /** `x` holds left and right of every kept instrument, one after the other, for the whole piece. */
  put(k: number, x: readonly Float32Array[]) {
    const { frames, parts } = this, from = k * STEP, last = k === this.count - 1, cut = (a: number, b: number) => x.map((v) => v.slice(a, b));
    const write = (a: number, b: number) => { const z = Math.min(b, frames - from); for (let p = 0; p < parts.length; p++) { const out = parts[p], l = x[p * 2], r = x[p * 2 + 1]; for (let i = a, o = (from + a) * 2; i < z; i++) { out[o++] = toInt(l[i]); out[o++] = toInt(r[i]); } } };
    const blend = (at: number, was: readonly Float32Array[], now: readonly Float32Array[]) => { const n = Math.min(SHARE, frames - at); for (let p = 0; p < parts.length; p++) { const out = parts[p]; for (let c = 0; c < 2; c++) { const a = was[p * 2 + c], b = now[p * 2 + c]; for (let i = 0, o = at * 2 + c; i < n; i++, o += 2) { const t = (i + 0.5) / SHARE; out[o] = toInt(a[i] * (1 - t) + b[i] * t); } } } };
    const before = this.tails.get(k - 1), after = this.heads.get(k + 1);
    if (before) { blend(from, before, cut(0, SHARE)); this.tails.delete(k - 1); } else { write(0, SHARE); if (k) this.heads.set(k, cut(0, SHARE)); }
    write(SHARE, last ? LONG : STEP);
    if (after) { blend(from + STEP, cut(STEP, LONG), after); this.heads.delete(k + 1); } else if (!last) this.tails.set(k, cut(STEP, LONG));
    this.done[k] = 1;
  }
  /** The next piece to make: from where someone is listening to the end, then what lies before it. */
  next(from: number) { for (let i = 0; i < this.count; i++) { const k = (from + i) % this.count; if (!this.done[k]) return k; } return -1; }
}

/** How loud each instrument is, 46 ms at a time, for the drawings. The last one is everything else. */
export const PEAK = 2048;
export function peaks(mix: Int16Array, parts: readonly Int16Array[], loud: number, a: number, b: number) {
  const first = Math.floor(a / PEAK), n = Math.ceil(b / PEAK) - first, out = Array.from({ length: parts.length + 1 }, () => new Uint8Array(n));
  for (let q = 0; q < n; q++) {
    const top = new Float64Array(parts.length + 1), z = Math.min(b, (first + q + 1) * PEAK) * 2;
    for (let i = Math.max(a, (first + q) * PEAK) * 2; i < z; i++) { let rest = mix[i] * loud; for (let p = 0; p < parts.length; p++) { const v = parts[p][i] * ROOM; rest -= v; const s = v < 0 ? -v : v; if (s > top[p]) top[p] = s; } const s = rest < 0 ? -rest : rest; if (s > top[parts.length]) top[parts.length] = s; }
    top.forEach((v, p) => { out[p][q] = Math.min(255, Math.round((v / 32767) * 200)); });
  }
  return { first, out };
}
