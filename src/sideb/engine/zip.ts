const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (d: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = TABLE[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

/** A plain zip with nothing squeezed: audio hardly shrinks, and this way it needs no library. */
export function zip(files: { name: string; data: Uint8Array<ArrayBuffer> }[]) {
  const parts: Uint8Array<ArrayBuffer>[] = [], list: Uint8Array<ArrayBuffer>[] = [], enc = new TextEncoder();
  const now = new Date(), time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let at = 0;
  for (const f of files) {
    const name = enc.encode(f.name), head = new DataView(new ArrayBuffer(30)), row = new DataView(new ArrayBuffer(46)), sum = crc(f.data);
    head.setUint32(0, 0x04034b50, true); row.setUint32(0, 0x02014b50, true); row.setUint16(4, 20, true);
    [[head, 4], [row, 6]].forEach(([v, o]) => { const d = v as DataView, b = o as number; d.setUint16(b, 20, true); d.setUint16(b + 6, time, true); d.setUint16(b + 8, date, true); d.setUint32(b + 10, sum, true); d.setUint32(b + 14, f.data.length, true); d.setUint32(b + 18, f.data.length, true); d.setUint16(b + 22, name.length, true); });
    row.setUint32(42, at, true);
    parts.push(new Uint8Array(head.buffer), name, f.data); list.push(new Uint8Array(row.buffer), name);
    at += 30 + name.length + f.data.length;
  }
  const size = list.reduce((n, p) => n + p.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
  return new Blob([...parts, ...list, new Uint8Array(end.buffer)], { type: "application/zip" });
}
/** Opens a zip made by the function above. Whatever isn't in order is left out. */
export function unzip(b: Uint8Array<ArrayBuffer>) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), out = new Map<string, Uint8Array<ArrayBuffer>>();
  let e = b.length - 22; while (e >= 0 && e > b.length - 66000 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0 || v.getUint32(e, true) !== 0x06054b50) return out;
  let at = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0 && at + 46 <= e && v.getUint32(at, true) === 0x02014b50; i--) {
    const plain = v.getUint16(at + 10, true) === 0, size = v.getUint32(at + 20, true), n = v.getUint16(at + 28, true), head = v.getUint32(at + 42, true), name = new TextDecoder().decode(b.subarray(at + 46, at + 46 + n));
    if (plain && head + 30 <= b.length && v.getUint32(head, true) === 0x04034b50) { const from = head + 30 + v.getUint16(head + 26, true) + v.getUint16(head + 28, true); if (from + size <= b.length) out.set(name, b.slice(from, from + size)); }
    at += 46 + n + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return out;
}
