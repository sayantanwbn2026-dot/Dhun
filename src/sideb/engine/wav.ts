import type { Layer } from "../data";

export type Take = { id: number; l: Float32Array; r: Float32Array; sr: number; seconds: number; name: string; peaks: number[]; file: string; pack?: Pack };
/** What a musician needs next to the mix: each part alone, the notes, and the facts. */
export type Pack = { bpm: number; key: string | null; bars: number; midi: Uint8Array<ArrayBuffer>; parts: Partial<Record<Layer, [Float32Array, Float32Array]>> };

export function findPeaks(l: Float32Array, r: Float32Array, n: number) {
  const out: number[] = [], w = l.length / n;
  for (let k = 0; k < n; k++) {
    let p = 0;
    for (let i = Math.floor(k * w); i < (k + 1) * w; i += 4) p = Math.max(p, Math.abs(l[i] ?? 0), Math.abs(r[i] ?? 0));
    out.push(p);
  }
  return out;
}

/** How much louder a take can go before its highest peak reaches one decibel under full. */
export function headroom({ l, r }: Pick<Take, "l" | "r">) {
  let p = 0;
  for (let i = 0; i < l.length; i++) { const a = Math.abs(l[i]), b = Math.abs(r[i]); if (a > p) p = a; if (b > p) p = b; }
  return p > 0.0005 ? 0.891 / p : 1;
}

/** Stereo WAV. 24 bit keeps everything the browser worked out. 16 bit gets a trace of noise, so quiet endings fade and don't crackle. */
export function wavBytes(l: Float32Array, r: Float32Array, sr: number, bits: 16 | 24 = 24, gain = 1) {
  const n = l.length, w = bits / 8, size = n * 2 * w, buf = new ArrayBuffer(44 + size), v = new DataView(buf), b = new Uint8Array(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + size, true); str(8, "WAVEfmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, sr, true);
  v.setUint32(28, sr * 2 * w, true); v.setUint16(32, 2 * w, true); v.setUint16(34, bits, true); str(36, "data"); v.setUint32(40, size, true);
  const top = bits === 24 ? 8388607 : 32767;
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) {
    let x = (c ? r[i] : l[i]) * gain * top;
    if (bits === 16 && x) x += Math.random() - Math.random();
    const s = Math.max(-top - 1, Math.min(top, Math.round(x)));
    b[o++] = s & 255; b[o++] = (s >> 8) & 255; if (w === 3) b[o++] = (s >> 16) & 255;
  }
  return b;
}
