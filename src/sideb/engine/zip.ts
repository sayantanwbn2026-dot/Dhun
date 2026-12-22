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
