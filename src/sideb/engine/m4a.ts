/*
  A take as M4A, for sending: about a sixth of the size of the WAV. The browser's
  own encoder makes the sound, and this puts it in a file. Not every browser has one.
*/
const CONFIG = (sr: number): AudioEncoderConfig => ({ codec: "mp4a.40.2", sampleRate: sr, numberOfChannels: 2, bitrate: 192_000 });
export async function canM4a(sr: number) {
  try { return typeof AudioEncoder !== "undefined" && !!(await AudioEncoder.isConfigSupported(CONFIG(sr))).supported; } catch { return false; }
}

const be = (n: number, bytes = 4) => Array.from({ length: bytes }, (_, i) => Math.floor(n / 256 ** (bytes - 1 - i)) & 255);
const str = (s: string) => [...s].map((c) => c.charCodeAt(0));
const join = (...p: (number[] | Uint8Array)[]) => { const out = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of p) { out.set(x, at); at += x.length; } return out; };
const box = (id: string, ...p: (number[] | Uint8Array)[]) => { const body = join(...p); return join(be(body.length + 8), str(id), body); };
const full = (id: string, ...p: (number[] | Uint8Array)[]) => box(id, [0, 0, 0, 0], ...p);
const tag = (id: number, body: Uint8Array | number[]) => join([id, 0x80, 0x80, 0x80, body.length], body);

export async function encodeM4a(l: Float32Array, r: Float32Array, sr: number, gain = 1) {
  const frames: Uint8Array[] = [];
  let setup: Uint8Array | null = null, failed: Error | null = null;
  const enc = new AudioEncoder({
    output: (chunk, meta) => {
      const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); frames.push(d);
      const c = meta?.decoderConfig?.description;
      if (c && !setup) setup = new Uint8Array(ArrayBuffer.isView(c) ? c.buffer.slice(c.byteOffset, c.byteOffset + c.byteLength) as ArrayBuffer : (c as ArrayBuffer).slice(0));
    },
    error: (e) => { failed = e; },
  });
  enc.configure(CONFIG(sr));
  const STEP = 16384;
  for (let i = 0; i < l.length && !failed; i += STEP) {
    const n = Math.min(STEP, l.length - i), data = new Float32Array(n * 2);
    for (let k = 0; k < n; k++) { data[k] = l[i + k] * gain; data[n + k] = r[i + k] * gain; }
    const a = new AudioData({ format: "f32-planar", sampleRate: sr, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / sr) * 1e6), data });
    enc.encode(a); a.close();
    if (enc.encodeQueueSize > 24) await new Promise((ok) => setTimeout(ok, 4));
  }
  if (!failed) await enc.flush();
  if (enc.state !== "closed") enc.close();
  if (failed || !frames.length) throw failed ?? new Error("nothing encoded");
  // Without its own notes: AAC-LC, this rate, two channels.
  const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000], at = RATES.indexOf(sr);
  const asc = setup ?? new Uint8Array([(2 << 3) | (at >> 1), ((at & 1) << 7) | (2 << 3)]);

  const N = frames.length, long = N * 1024, size = frames.reduce((n, f) => n + f.length, 0);
  const matrix = [...be(0x10000), ...be(0), ...be(0), ...be(0), ...be(0x10000), ...be(0), ...be(0), ...be(0), ...be(0x40000000)];
  const esds = full("esds", tag(3, join([0, 1, 0], tag(4, join([0x40, 0x15, 0, 0, 0], be(256000), be(192000), tag(5, asc))), tag(6, [2]))));
  const mp4a = box("mp4a", be(0, 6), be(1, 2), be(0), be(0), be(2, 2), be(16, 2), be(0), be(sr, 2), be(0, 2), esds);
  const ftyp = box("ftyp", str("M4A "), be(0), str("M4A mp42isom"));
  const start = ftyp.length + 8;
  const stbl = box("stbl", full("stsd", be(1), mp4a), full("stts", be(1), be(N), be(1024)), full("stsc", be(1), be(1), be(N), be(1)),
    full("stsz", be(0), be(N), join(...frames.map((f) => be(f.length)))), full("stco", be(1), be(start)));
  const minf = box("minf", full("smhd", be(0)), box("dinf", full("dref", be(1), box("url ", [0, 0, 0, 1]))), stbl);
  const mdia = box("mdia", full("mdhd", be(0), be(0), be(sr), be(long), be(0x55c4, 2), be(0, 2)), full("hdlr", be(0), str("soun"), be(0, 12), str("Sound"), [0]), minf);
  const tkhd = box("tkhd", [0, 0, 0, 7], be(0), be(0), be(1), be(0), be(long), be(0, 8), be(0, 2), be(0, 2), be(0x100, 2), be(0, 2), matrix, be(0), be(0));
  const moov = box("moov", full("mvhd", be(0), be(0), be(sr), be(long), be(0x10000), be(0x100, 2), be(0, 10), matrix, be(0, 24), be(2)), box("trak", tkhd, mdia));
  return new Blob([ftyp, join(be(size + 8), str("mdat")), ...frames as Uint8Array<ArrayBuffer>[], moov], { type: "audio/mp4" });
}
