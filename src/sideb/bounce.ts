import { soundOf } from "./files";
import { BAR, BEAT, STEP, barsOf, heard, notesIn, tickSeconds, warp, type Layer, type Piece } from "./model";
import { Desk, master } from "./sound/desk";
import { toneOf } from "./sound/tones";

/*
  From a piece to a file. It is not recorded, it is worked out: every note goes
  through the same desk that plays it, a few bars at a time, and the bars are
  laid over each other so that nothing is cut off.
*/
const CHUNK = 4, TAIL = 4;
export type Sheet = { l: Float32Array<ArrayBuffer>; r: Float32Array<ArrayBuffer>; sr: number };

/** The desk's sum before the last stage, for every layer or for one. */
async function sum(p: Piece, layers: Layer[], sr: number, tick: (part: number) => void): Promise<Sheet> {
  const spt = tickSeconds(p.bpm), bars = barsOf(p), at = (t: number) => warp(t, p.swing) * spt, total = Math.ceil((at(bars * BAR) + TAIL) * sr), l = new Float32Array(total), r = new Float32Array(total);
  const add = (b: AudioBuffer, from: number) => { const n = Math.min(b.length, total - from), x = b.getChannelData(0), y = b.getChannelData(1); for (let i = 0; i < n; i++) { l[from + i] += x[i]; r[from + i] += y[i]; } };
  const songs = layers.filter((x) => x.kind === "song"), notes = layers.filter((x) => x.kind !== "song"), jobs: (() => Promise<void>)[] = [];
  if (songs.length) jobs.push(async () => {
    const c = new OfflineAudioContext(2, total, sr), d = new Desk(c, c.destination); d.sync(p);
    for (const x of songs) { const s = soundOf(x.song!, p.bpm); if (s) for (const part of x.parts) d.song(x, part, s, part.at, part.at + part.len, at(part.at), p); }
    add(await c.startRendering(), 0);
  });
  for (let bar = 0; bar < bars; bar += CHUNK) jobs.push(async () => {
    const a = bar * BAR, b = Math.min(bars, bar + CHUNK) * BAR, from = Math.round(at(a) * sr), list = notes.map((x) => [x, [...notesIn(x, a, b)].sort((m, n) => m.t - n.t)] as const);
    if (!list.some(([, n]) => n.length)) return;
    const last = list.reduce((m, [x, n]) => n.reduce((k, o) => Math.max(k, x.kind === "drums" ? o.t : o.t + o.d), m), b);
    const c = new OfflineAudioContext(2, Math.ceil((at(last) + TAIL) * sr) - from, sr), d = new Desk(c, c.destination); d.sync(p);
    for (const [x, n] of list) for (const o of n) d.start(x, o.p, o.v, at(o.t) - from / sr, at(o.t + o.d) - at(o.t));
    add(await c.startRendering(), from);
  });
  let next = 0, done = 0;
  await Promise.all([0, 1, 2].map(async () => { while (next < jobs.length) { await jobs[next++](); tick(++done / jobs.length); } }));
  return { l, r, sr };
}
/** Cuts the silence off the end, but never into the last bar. */
function trim(s: Sheet, least: number) {
  let n = s.l.length; const min = Math.min(n, Math.ceil(least * s.sr));
  while (n > min && Math.abs(s.l[n - 1]) < 0.0004 && Math.abs(s.r[n - 1]) < 0.0004) n--;
  n = Math.min(s.l.length, n + Math.floor(s.sr * 0.05));
  const l = s.l.slice(0, n), r = s.r.slice(0, n), f = Math.min(n, Math.floor(s.sr * 0.05));
  for (let i = 0; i < f; i++) { const g = i / f; l[n - 1 - i] *= g; r[n - 1 - i] *= g; }
  return { l, r, sr: s.sr };
}
/** The last mix, so a second kind of file from the same piece is ready at once. */
let last: { p: Piece; sheet: Sheet } | null = null;
export async function mixdown(p: Piece, sr = 48000, tick: (part: number) => void = () => {}): Promise<Sheet> {
  if (last?.p === p && last.sheet.sr === sr) { tick(1); return last.sheet; }
  const s = await sum(p, p.layers.filter(heard(p)), sr, (v) => tick(v * 0.9));
  const c = new OfflineAudioContext(2, s.l.length + 512, sr), src = c.createBufferSource(), b = new AudioBuffer({ numberOfChannels: 2, length: s.l.length, sampleRate: sr });
  b.copyToChannel(s.l, 0); b.copyToChannel(s.r, 1); src.buffer = b; src.connect(master(c, c.destination).input); src.start();
  const out = await c.startRendering(), late = Math.floor(0.006 * sr); // the last stage looks 6 ms ahead
  tick(1);
  const sheet = trim({ l: out.getChannelData(0).slice(late), r: out.getChannelData(1).slice(late), sr }, warp(barsOf(p) * BAR, p.swing) * tickSeconds(p.bpm));
  if (!p.layers.some((l) => l.song)) last = { p, sheet };
  return sheet;
}
/** Each layer alone and all the same length, so they line up in any music software. */
export async function stems(p: Piece, sr = 48000, tick: (part: number) => void = () => {}) {
  const on = p.layers.filter((l) => heard(p)(l) && l.parts.length), out: { layer: Layer; sheet: Sheet }[] = [];
  for (const [i, layer] of on.entries()) out.push({ layer, sheet: await sum(p, [layer], sr, (v) => tick((i + v) / on.length)) });
  return out;
}

/* ---------- MIDI ---------- */
const DRUM = [36, 38, 39, 37, 42, 46, 45, 50, 76, 49], GM: Record<string, number> = { piano: 0, electric: 4, organ: 16, musicbox: 10, marimba: 12, finger: 33, sub: 38, acid: 38, nylon: 24, steel: 25, sitar: 104, strings: 48, pad: 89, lead: 81, game: 80, flute: 73, brass: 62, voices: 52 };
const varlen = (n: number) => { const o = [n & 127]; while ((n >>= 7)) o.unshift((n & 127) | 128); return o; };
const text = (s: string) => [...s].map((c) => { const n = c.charCodeAt(0); return n > 31 && n < 127 ? n : 95; });
const be = (n: number, bytes: number) => Array.from({ length: bytes }, (_, i) => (n >>> (8 * (bytes - 1 - i))) & 255);
const chunk = (id: string, d: number[]) => [...text(id), ...be(d.length, 4), ...d];
/** The notes of every layer, one track each. It opens in any music software. */
export function midi(p: Piece, nameOf: (l: Layer) => string) {
  const END = Math.max(1, barsOf(p)) * BAR, pos = (t: number) => Math.round(warp(t, p.swing)), tracks: number[][] = [];
  let ch = 0;
  for (const l of p.layers) {
    if (l.kind === "song") continue;
    const list = [...notesIn(l, 0, END)].sort((a, b) => a.t - b.t); if (!list.length) continue;
    const c = l.kind === "drums" ? 9 : (ch === 9 ? (ch = 10) : ch, ch++ % 16), ev: { t: number; b: number[] }[] = [], next = new Map<number, number>();
    for (let i = list.length - 1; i >= 0; i--) {
      const n = list[i], k = l.kind === "drums" ? DRUM[n.p] : n.p, from = pos(n.t), stop = next.get(k) ?? END;
      if (from >= stop) continue;
      const to = Math.min(stop, Math.max(from + 6, l.kind === "drums" ? from + STEP / 2 : pos(n.t + n.d)));
      ev.push({ t: from, b: [0x90 | c, k, Math.max(1, Math.min(127, n.v))] }, { t: to, b: [0x80 | c, k, 0] }); next.set(k, from);
    }
    ev.sort((a, b) => a.t - b.t || a.b[0] - b.b[0]); // a note ends before the same one starts again
    const name = text(nameOf(l)), out = [0, 0xff, 3, name.length, ...name, ...(l.kind === "tone" ? [0, 0xc0 | c, GM[toneOf(l.sound).id] ?? 0] : [])];
    let at = 0; for (const e of ev) { out.push(...varlen(e.t - at), ...e.b); at = e.t; }
    out.push(...varlen(Math.max(0, END - at)), 0xff, 0x2f, 0); tracks.push(chunk("MTrk", out));
  }
  const title = text(p.name).slice(0, 60), tempo = chunk("MTrk", [0, 0xff, 3, title.length, ...title, 0, 0xff, 0x51, 3, ...be(Math.round(60e6 / p.bpm), 3), 0, 0xff, 0x58, 4, 4, 2, 24, 8, ...varlen(END), 0xff, 0x2f, 0]);
  const bytes: number[] = [...chunk("MThd", [...be(1, 2), ...be(tracks.length + 1, 2), ...be(BEAT, 2)]), ...tempo]; for (const t of tracks) for (const x of t) bytes.push(x);
  return new Uint8Array(bytes);
}
