export type Take = { l: Float32Array; r: Float32Array; sr: number; seconds: number; name: string; peaks: number[]; file: string };

export function findPeaks(l: Float32Array, r: Float32Array, n: number) {
  const out: number[] = [], w = l.length / n;
  for (let k = 0; k < n; k++) {
    let p = 0;
    for (let i = Math.floor(k * w); i < (k + 1) * w; i += 4) p = Math.max(p, Math.abs(l[i] ?? 0), Math.abs(r[i] ?? 0));
    out.push(p);
  }
  return out;
}

/** 16-bit stereo WAV. */
export function encodeWav({ l, r, sr }: Take) {
  const n = l.length, buf = new ArrayBuffer(44 + n * 4), v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + n * 4, true); str(8, "WAVEfmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, sr, true);
  v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, n * 4, true);
  const pcm = new Int16Array(buf, 44);
  for (let i = 0; i < n; i++) {
    pcm[i * 2] = Math.max(-1, Math.min(1, l[i])) * 32767;
    pcm[i * 2 + 1] = Math.max(-1, Math.min(1, r[i])) * 32767;
  }
  return new Blob([buf], { type: "audio/wav" });
}
