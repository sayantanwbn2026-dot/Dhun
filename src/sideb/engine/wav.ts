/** How much louder a mix can go before its highest peak reaches one decibel under full. */
export function headroom({ l, r }: { l: Float32Array; r: Float32Array }) {
  let p = 0;
  for (let i = 0; i < l.length; i++) { const a = Math.abs(l[i]), b = Math.abs(r[i]); if (a > p) p = a; if (b > p) p = b; }
  return p > 0.0005 ? 0.891 / p : 1;
}

/** Stereo WAV, or one channel when there is no right side. 24 bit keeps everything the browser worked out. 16 bit gets a trace of noise, so quiet endings fade and don't crackle. */
export function wavBytes(l: Float32Array, r: Float32Array | null, sr: number, bits: 16 | 24 = 24, gain = 1) {
  const n = l.length, w = bits / 8, ch = r ? 2 : 1, size = n * ch * w, buf = new ArrayBuffer(44 + size), v = new DataView(buf), b = new Uint8Array(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + size, true); str(8, "WAVEfmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, sr, true);
  v.setUint32(28, sr * ch * w, true); v.setUint16(32, ch * w, true); v.setUint16(34, bits, true); str(36, "data"); v.setUint32(40, size, true);
  const top = bits === 24 ? 8388607 : 32767;
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) {
    let x = (c ? r![i] : l[i]) * gain * top;
    if (bits === 16 && x) x += Math.random() - Math.random();
    const s = Math.max(-top - 1, Math.min(top, Math.round(x)));
    b[o++] = s & 255; b[o++] = (s >> 8) & 255; if (w === 3) b[o++] = (s >> 16) & 255;
  }
  return b;
}
