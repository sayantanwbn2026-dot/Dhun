/*
  The network's numbers travel as 8 bits each, in rows of 32 that share one
  scale, and the few that matter most in 16 bits. This is where they become
  ordinary numbers again. A quarter of the download, and no difference to hear.
*/
export type Plan = { floats: number; bytes: number; parts: string[]; plan: [size: number, row: number, kind: 0 | 1][] };
const half = new Float32Array(65536);
let made = false;
function halves() { if (made) return; made = true; for (let i = 0; i < 65536; i++) { const s = i >> 15 ? -1 : 1, e = (i >> 10) & 31, m = i & 1023; half[i] = s * (e ? 2 ** (e - 15) * (1 + m / 1024) : 2 ** -24 * m); } }

export function unpack({ floats, plan }: Plan, bytes: Uint8Array) {
  halves();
  const out = new Float32Array(floats); let at = 0, o = 0;
  const word = (i: number) => half[bytes[i] | (bytes[i + 1] << 8)];
  for (const [size, row, kind] of plan) {
    if (kind) { for (let i = 0; i < size; i++, at += 2) out[o++] = word(at); continue; }
    const per = Math.ceil(row / 32), rows = size / row; let q = at + rows * per * 2;
    for (let r = 0; r < rows; r++) for (let c = 0; c < per; c++, at += 2) { const s = word(at), n = Math.min(32, row - c * 32); for (let i = 0; i < n; i++, q++) out[o++] = ((bytes[q] << 24) >> 24) * s; }
    at = q;
  }
  if (at !== bytes.length || o !== floats) throw new Error("The network arrived in pieces that don't fit");
  return out;
}
