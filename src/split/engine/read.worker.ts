/// <reference lib="webworker" />
import make from "../decoder/decode.js";
import wasm from "../decoder/decode.wasm?url";

/*
  Opens any sound or film file with a decoder of our own, so every browser reads
  the same kinds. The file is read here a piece at a time and never leaves the device.
*/
export type Read = { is: "read"; share: number } | { is: "song"; mix: SharedArrayBuffer; frames: number; loud: number; title: string; artist: string; cut: number } | { is: "wrong"; why: "file" | "silent" | "kind" | "locked" | "empty" | "room" | "lost" };
const say = (m: Read) => postMessage(m), WHY = ["", "file", "silent", "kind", "locked"] as const, RATE = 44100;

onmessage = async ({ data: { file, most } }: MessageEvent<{ file: File; most: number }>) => {
  try {
    const reader = new FileReaderSync(); let M: Awaited<ReturnType<typeof make>>;
    try { M = await make({ locateFile: () => wasm, pull: (to, at, n) => { const b = new Uint8Array(reader.readAsArrayBuffer(file.slice(at, at + n))); M.HEAPU8.set(b, to); return b.length; } }); } catch { return say({ is: "wrong", why: "lost" }); }
    const no = M._opens(file.size); if (no) return say({ is: "wrong", why: WHY[no] });
    const long = M._lasts(), [title = "", artist = ""] = M.UTF8ToString(M._names()).split("\n"), limit = Math.round(most * RATE), got: Float32Array[] = [];
    let frames = 0, top = 0, last = 0, more = false;
    for (let n = M._next(); n; n = M._next()) {
      const take = Math.min(n, limit - frames), at = M._buf() >> 2, x = M.HEAPF32.slice(at, at + take * 2);
      for (let i = 0; i < x.length; i++) { const v = x[i]; if (!(v > -64 && v < 64)) x[i] = 0; else { const a = v < 0 ? -v : v; if (a > top) top = a; } }
      got.push(x); frames += take; if (take < n) { more = true; break; }
      const now = performance.now(); if (now - last > 90) { last = now; say({ is: "read", share: long ? Math.min(0.99, frames / RATE / Math.min(long, most)) : 0 }); }
    }
    if (frames < RATE / 2 || top < 1e-4) return say({ is: "wrong", why: frames < RATE / 2 ? "empty" : "silent" });
    // Kept in 16 bits. What was mastered hotter than full keeps its shape and is made that much louder again when it plays.
    const loud = Math.max(1, top), g = 32767 / loud; let mix: SharedArrayBuffer;
    try { mix = new SharedArrayBuffer(frames * 4); } catch { return say({ is: "wrong", why: "room" }); }
    const out = new Int16Array(mix); let o = 0; for (const x of got) for (let i = 0; i < x.length; i++) out[o++] = Math.round(x[i] * g);
    say({ is: "song", mix, frames, loud, title: title.trim(), artist: artist.trim(), cut: more ? Math.max(long, frames / RATE) : 0 });
  } catch { say({ is: "wrong", why: "room" }); }
};
