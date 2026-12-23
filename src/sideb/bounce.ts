import { soundOf } from "./files";
import { BEAT, REST, STEP, barOf, barsOf, heard, notesIn, tickSeconds, warp, type Layer, type Piece } from "./model";
import { Desk, master } from "./sound/desk";
import { tailOf } from "./sound/fx";
import { toneOf } from "./sound/tones";

/*
  From a piece to a file. It is not recorded, it is worked out: every note, line
  and effect goes through the same desk that plays it, in the same small steps,
  so the file is what was heard. Long pieces are handed over a little at a time.
*/
export type Sheet = { l: Float32Array<ArrayBuffer>; r: Float32Array<ArrayBuffer>; sr: number };
const lengthOf = (p: Piece) => warp(barsOf(p) * barOf(p), p.swing) * tickSeconds(p.bpm);

/** Runs a piece through a desk of its own, from the first bar to the last echo. */
async function run(whole: Piece, p: Piece, seconds: number, c: OfflineAudioContext, d: Desk, tick: (part: number) => void) {
  const spt = tickSeconds(p.bpm), at = (t: number) => warp(t, p.swing) * spt, end = Math.max(barOf(p), barsOf(whole) * barOf(p)), CHUNK = BEAT * 4;
  const book = (a: number) => {
    for (let from = a; from < Math.min(end, a + CHUNK); from += STEP) {
      const to = Math.min(end, from + STEP); d.run(from, to, at, whole);
      for (const l of p.layers) if (l.kind === "song") { const s = soundOf(l.song!, p.bpm); if (s) for (const x of l.parts) if (x.at >= from && x.at < to) d.song(l, x, s, x.at, x.at + x.len, at(x.at), p); } else for (const n of notesIn(l, from, to)) d.start(l, n.p, n.v, at(n.t), at(n.t + n.d) - at(n.t));
    }
  };
  d.sync(p);
  // Not every browser can pause while it works a file out. Those get everything at once.
  const steps = typeof c.suspend === "function";
  for (let a = 0; a < end; a += CHUNK) { const t = at(a) - 0.2; if (!steps || t < 0.05) book(a); else void c.suspend(t).then(() => { book(a); tick(t / seconds); return c.resume(); }); }
  const b = await c.startRendering(); tick(1);
  return b;
}
/** The sum before the master, for every layer or for one. */
async function sum(p: Piece, layers: Layer[], sr: number, tick: (part: number) => void): Promise<Sheet> {
  const seconds = lengthOf(p) + 4 + layers.reduce((n, l) => Math.max(n, tailOf(l.fx ?? [])), 0), total = Math.ceil(seconds * sr), l = new Float32Array(total), r = new Float32Array(total);
  const at = seconds > 420 ? 1 : 3, groups = Array.from({ length: Math.min(at, layers.length) }, () => [] as Layer[]), done = groups.map(() => 0);
  layers.forEach((x, i) => groups[i % groups.length].push({ ...x, mute: false, solo: false }));
  await Promise.all(groups.map(async (g, i) => {
    const c = new OfflineAudioContext(2, total, sr), b = await run(p, { ...p, layers: g, master: undefined }, seconds, c, new Desk(c, c.destination), (v) => { done[i] = v; tick(done.reduce((m, x) => m + x, 0) / groups.length); });
    const x = b.getChannelData(0), y = b.getChannelData(1); for (let k = 0; k < total; k++) { l[k] += x[k]; r[k] += y[k]; }
  }));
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
  const s = await sum(p, p.layers.filter(heard(p)), sr, (v) => tick(v * 0.9)), seconds = s.l.length / sr + tailOf((p.master ?? REST).fx);
  const c = new OfflineAudioContext(2, Math.ceil(seconds * sr) + 512, sr), d = new Desk(c, master(c, c.destination).input), src = c.createBufferSource(), b = new AudioBuffer({ numberOfChannels: 2, length: s.l.length, sampleRate: sr });
  b.copyToChannel(s.l, 0); b.copyToChannel(s.r, 1); src.buffer = b; src.connect(d.bus); src.start();
  const out = await run(p, { ...p, layers: [] }, seconds, c, d, (v) => tick(0.9 + v * 0.1)), late = Math.floor(0.006 * sr); // the last stage looks 6 ms ahead
  const sheet = trim({ l: out.getChannelData(0).slice(late), r: out.getChannelData(1).slice(late), sr }, lengthOf(p));
  if (s.l.length < sr * 420) last = { p, sheet };
  return sheet;
}
/** Each layer alone and all the same length, so they line up in any music software. */
export async function stems(p: Piece, sr = 48000, tick: (part: number) => void = () => {}) {
  const on = p.layers.filter((l) => heard(p)(l) && l.parts.length), out: { layer: Layer; sheet: Sheet }[] = [];
  for (const [i, layer] of on.entries()) out.push({ layer, sheet: await sum(p, [layer], sr, (v) => tick((i + v) / on.length)) });
  return out;
}

/* ---------- MIDI ---------- */
export const DRUM = [36, 38, 39, 37, 42, 46, 45, 50, 76, 49, 54, 56, 63, 64, 70, 51], GM: Record<string, number> = { piano: 0, electric: 4, organ: 16, musicbox: 10, marimba: 12, finger: 33, sub: 38, acid: 38, nylon: 24, steel: 25, sitar: 104, strings: 48, pad: 89, lead: 81, game: 80, flute: 73, brass: 62, voices: 52, clav: 7, vibes: 11, bells: 14, kalimba: 108, harmonium: 20, upright: 32, bass808: 39, reese: 38, violin: 40, pizz: 45, harp: 46, santoor: 15, tanpura: 104, synth: 80, supersaw: 90, pluck: 84, trumpet: 56, clarinet: 71, shehnai: 111, own: 80 };
const varlen = (n: number) => { const o = [n & 127]; while ((n >>= 7)) o.unshift((n & 127) | 128); return o; };
const text = (s: string) => [...s].map((c) => { const n = c.charCodeAt(0); return n > 31 && n < 127 ? n : 95; });
const be = (n: number, bytes: number) => Array.from({ length: bytes }, (_, i) => (n >>> (8 * (bytes - 1 - i))) & 255);
const chunk = (id: string, d: number[]) => [...text(id), ...be(d.length, 4), ...d];
/** The notes of every layer, one track each. It opens in any music software. */
export function midi(p: Piece, nameOf: (l: Layer) => string) {
  const END = Math.max(1, barsOf(p)) * barOf(p), meter = p.meter ?? 8, pos = (t: number) => Math.round(warp(t, p.swing)), tracks: number[][] = [];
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
  const title = text(p.name).slice(0, 60), tempo = chunk("MTrk", [0, 0xff, 3, title.length, ...title, 0, 0xff, 0x51, 3, ...be(Math.round(60e6 / p.bpm), 3), 0, 0xff, 0x58, 4, ...(meter % 2 ? [meter, 3] : [meter / 2, 2]), 24, 8, ...varlen(END), 0xff, 0x2f, 0]);
  const bytes: number[] = [...chunk("MThd", [...be(1, 2), ...be(tracks.length + 1, 2), ...be(BEAT, 2)]), ...tempo]; for (const t of tracks) for (const x of t) bytes.push(x);
  return new Uint8Array(bytes);
}
