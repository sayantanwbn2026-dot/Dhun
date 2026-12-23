/** One note from a MIDI file. Times are in beats. */
export type MidiNote = { t: number; d: number; p: number; v: number };
export type MidiTrack = { name: string; drums: boolean; program: number; notes: MidiNote[] };
export type MidiFile = { bpm: number | null; meter: [number, number] | null; tracks: MidiTrack[] };

/** Reads the notes of a MIDI file. Nothing in it is trusted: every read stays inside the file. */
export function readMidi(b: Uint8Array): MidiFile | null {
  let at = 0;
  const u8 = () => { if (at >= b.length) throw new Error("short"); return b[at++]; }, be = (n: number) => { let v = 0; while (n--) v = v * 256 + u8(); return v; }, varlen = () => { let v = 0; for (let i = 0; i < 4; i++) { const x = u8(); v = v * 128 + (x & 127); if (x < 128) return v; } throw new Error("long"); };
  const id = () => String.fromCharCode(u8(), u8(), u8(), u8());
  try {
    if (id() !== "MThd") return null;
    const head = be(4), start = at; be(2); const count = be(2), div = be(2); at = start + head;
    if (!div || div & 0x8000 || count > 512) return null;
    const file: MidiFile = { bpm: null, meter: null, tracks: [] };
    for (let k = 0; k < count && at + 8 <= b.length; k++) {
      const kind = id(), size = be(4), end = Math.min(b.length, at + size); if (kind !== "MTrk") { at = end; continue; }
      let tick = 0, status = 0, name = ""; const rows = new Map<number, MidiTrack>(), held = new Map<number, { t: number; v: number }>(), program = new Array<number>(16).fill(0);
      const row = (ch: number) => { let r = rows.get(ch); if (!r) rows.set(ch, (r = { name, drums: ch === 9, program: program[ch], notes: [] })); return r; };
      while (at < end) {
        tick += varlen(); const x = u8();
        if (x === 0xff) { const type = u8(), n = varlen(), from = at; if (type === 3 && !name) name = new TextDecoder().decode(b.subarray(at, at + n)); else if (type === 0x51 && n === 3 && !file.bpm) file.bpm = 60e6 / Math.max(1, be(3)); else if (type === 0x58 && n >= 2 && !file.meter) file.meter = [u8(), 2 ** Math.min(6, u8())]; at = from + n; continue; }
        if (x === 0xf0 || x === 0xf7) { at += varlen(); continue; }
        let one: number; if (x & 0x80) { status = x; one = u8(); } else { if (!status) throw new Error("status"); one = x; }
        const ch = status & 15, what = status >> 4;
        if (what === 12) { program[ch] = one & 127; const r = rows.get(ch); if (r && !r.notes.length) r.program = one & 127; continue; }
        if (what === 13) continue;
        const two = u8(), key = ch * 128 + (one & 127);
        if (what === 9 || what === 8) {
          const was = held.get(key); if (was) { row(ch).notes.push({ t: was.t / div, d: Math.max(0.02, (tick - was.t) / div), p: one & 127, v: was.v }); held.delete(key); }
          if (what === 9 && two) { row(ch); held.set(key, { t: tick, v: two & 127 }); }
        }
      }
      at = end;
      for (const r of rows.values()) { r.name = r.name || name; if (r.notes.length) file.tracks.push(r); }
    }
    return file.tracks.length ? file : null;
  } catch { return null; }
}
