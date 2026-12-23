import { unzip, zip } from "./engine/zip";
import { kept, putBack } from "./files";
import { readMidi, type MidiFile } from "./engine/midi";
import { BEAT, BPM, END, METERS, MOST_LAYERS, MOST_NOTES, STEP, barOf, clamp, filesOf, layer, nextHue, part, type Layer, type Note, type Piece } from "./model";
import { decode, encode } from "./recipe";
import { settle } from "./tools";

/* A whole piece in one file, with every sound from this device inside it, and the notes of a MIDI file as layers. */
const WORD = "piece.txt", SOUNDS = "sounds/";
export async function saveProject(p: Piece) {
  const files = [{ name: WORD, data: new TextEncoder().encode(encode(p)) as Uint8Array<ArrayBuffer> }];
  for (const id of new Set(p.layers.flatMap(filesOf))) { const b = await kept(id); if (b) files.push({ name: SOUNDS + id, data: new Uint8Array(await b.arrayBuffer()) }); }
  return zip(files);
}
/** A sound that is already here stays as it is. */
export async function openProject(f: Blob): Promise<Piece | null> {
  const all = unzip(new Uint8Array(await f.arrayBuffer())), word = all.get(WORD), p = word ? decode(new TextDecoder().decode(word), 3e6) : null;
  if (!p) return null;
  for (const id of new Set(p.layers.flatMap(filesOf))) { const b = all.get(SOUNDS + id); if (b && !(await kept(id))) await putBack(id, new Blob([b])); }
  return p;
}

/** Which instrument stands closest to each family in a MIDI file. */
const FAMILY = ["piano", "marimba", "organ", "nylon", "finger", "strings", "strings", "brass", "clarinet", "flute", "lead", "pad", "synth", "sitar", "kalimba", "bells"], CLOSE: Record<number, string> = { 4: "electric", 5: "electric", 7: "clav", 10: "musicbox", 11: "vibes", 14: "bells", 15: "santoor", 20: "harmonium", 25: "steel", 32: "upright", 38: "sub", 39: "acid", 40: "violin", 45: "pizz", 46: "harp", 52: "voices", 53: "voices", 54: "voices", 56: "trumpet", 80: "game", 90: "supersaw", 104: "sitar", 108: "kalimba", 111: "shehnai" };
const PADS: Record<number, number> = { 35: 0, 36: 0, 38: 1, 40: 1, 39: 2, 37: 3, 42: 4, 44: 4, 46: 5, 41: 6, 43: 6, 45: 6, 47: 7, 48: 7, 50: 7, 49: 9, 51: 9, 52: 9, 53: 9, 55: 9, 57: 9, 59: 9 };
const BLOCK = 4;
export function fromMidi(bytes: Uint8Array, room: Piece, fresh: boolean): { piece: Partial<Piece>; layers: Layer[] } | null {
  const f = readMidi(bytes); if (!f) return null;
  const piece: Partial<Piece> = {};
  if (fresh) { if (f.bpm) piece.bpm = Math.round(clamp(f.bpm, ...BPM)); piece.swing = 0.5; const m = f.meter && (f.meter[0] * 8) / f.meter[1]; piece.meter = m && m !== 8 && METERS.some((x) => x[0] === m) ? m : undefined; }
  const bar = barOf(fresh ? piece : room), now: Piece = { ...room, layers: [...room.layers] }, layers: Layer[] = [];
  for (const t of f.tracks) {
    if (now.layers.length >= MOST_LAYERS) break;
    const parts = blocks(t, bar); if (!parts.length) continue;
    const l = layer(t.drums ? "drums" : "tone", t.drums ? "studio" : CLOSE[t.program] ?? FAMILY[Math.floor(t.program / 8)], nextHue(now), parts, { room: t.drums ? 0.06 : 0.22, vol: t.drums ? 0.75 : 0.62 }), name = t.name.replace(/\p{C}/gu, "").trim().slice(0, 24);
    if (name) l.name = name; layers.push(l); now.layers.push(l);
  }
  return layers.length ? { piece, layers } : null;
}
function blocks(t: MidiFile["tracks"][number], bar: number) {
  const long = bar * BLOCK, all = new Map<number, Note[]>();
  for (const n of t.notes) {
    const at = Math.round(n.t * BEAT), p = t.drums ? PADS[n.p] ?? 8 : clamp(n.p, 21, 108); if (at < 0 || at >= END - long) continue;
    const i = Math.floor(at / long), row = all.get(i) ?? []; if (!all.has(i)) all.set(i, row);
    row.push({ t: at - i * long, d: clamp(Math.round(n.d * BEAT), t.drums ? STEP : 3, long - (at - i * long)), p, v: clamp(n.v, 1, 127) });
  }
  const out: ReturnType<typeof part>[] = []; let was = "";
  for (const [i, raw] of [...all].sort((a, b) => a[0] - b[0])) {
    const notes = settle(raw).slice(0, MOST_NOTES), key = JSON.stringify(notes), last = out[out.length - 1];
    if (last && key === was && last.at + last.len === i * long) last.len += long; else out.push(part(i * BLOCK, BLOCK, BLOCK, notes, 0, bar));
    was = key;
  }
  return out;
}
