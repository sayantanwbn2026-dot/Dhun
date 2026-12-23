import { ROOM } from "./engine/blocks";

/* Sound files made from the parts, a second at a time, so a long song never needs twice its size. */
const RATE = 44100, STEP = 1 << 17;
export type Sound = { mix: Int16Array; parts: readonly Int16Array[]; frames: number };
/** `gain` is the level of the five instruments and of everything else. The result never goes over full. */
export function wav({ mix, parts, frames }: Sound, gain: readonly number[], loud = 1): { blob: Blob; pieces: Uint8Array<ArrayBuffer>[] } {
  const rest = gain[5], same = gain.every((g) => g === rest), head = new DataView(new ArrayBuffer(44)), size = frames * 4, word = (at: number, s: string) => [...s].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF"); head.setUint32(4, 36 + size, true); word(8, "WAVEfmt "); head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 2, true); head.setUint32(24, RATE, true); head.setUint32(28, RATE * 4, true); head.setUint16(32, 4, true); head.setUint16(34, 16, true); word(36, "data"); head.setUint32(40, size, true);
  const at = (i: number) => { let v = mix[i] * rest; if (!same) for (let p = 0; p < 5; p++) v += (gain[p] - rest) * parts[p][i] * ROOM; return v; };
  let top = 0; if (!same || rest !== 1) for (let i = 0; i < frames * 2; i++) { const v = Math.abs(at(i)); if (v > top) top = v; }
  const g = Math.min(loud, top > 32767 ? 32767 / top : 1), pieces = [new Uint8Array(head.buffer)];
  for (let a = 0; a < frames * 2; a += STEP) { const x = new Int16Array(Math.min(STEP, frames * 2 - a)); for (let i = 0; i < x.length; i++) x[i] = Math.round(at(a + i) * g); pieces.push(new Uint8Array(x.buffer)); }
  return { blob: new Blob(pieces, { type: "audio/wav" }), pieces };
}

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
/** Several files in one, stored as they are. Each is let go of as soon as the browser has it. */
export async function pack(files: { name: string; make: () => Uint8Array<ArrayBuffer>[] }[], on: (share: number) => void) {
  const out: BlobPart[] = [], ends: Uint8Array<ArrayBuffer>[] = []; let at = 0;
  for (const [n, f] of files.entries()) {
    const pieces = f.make(), name = new TextEncoder().encode(f.name); let crc = -1, size = 0;
    for (const p of pieces) { for (let i = 0; i < p.length; i++) crc = TABLE[(crc ^ p[i]) & 255] ^ (crc >>> 8); size += p.length; }
    const h = new DataView(new ArrayBuffer(46)); [[0, 0x02014b50], [16, (crc ^ -1) >>> 0], [20, size], [24, size], [42, at]].forEach(([i, v]) => h.setUint32(i, v, true)); [[4, 20], [6, 20], [8, 0x800], [14, 0x21], [28, name.length]].forEach(([i, v]) => h.setUint16(i, v, true));
    const l = new Uint8Array(30); new DataView(l.buffer).setUint32(0, 0x04034b50, true); l.set(new Uint8Array(h.buffer, 6, 26), 4);
    out.push(new Blob([l, name, ...pieces])); ends.push(new Uint8Array(h.buffer), name); at += 30 + name.length + size; on((n + 1) / files.length); await new Promise((ok) => setTimeout(ok));
  }
  const e = new DataView(new ArrayBuffer(22)), long = ends.reduce((n, x) => n + x.length, 0); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, long, true); e.setUint32(16, at, true);
  return new Blob([...out, ...ends, new Uint8Array(e.buffer)], { type: "application/zip" });
}
