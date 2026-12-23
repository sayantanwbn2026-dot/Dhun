import { GROOVES, chordNote, scaleNote } from "./grooves";
import { BAR, BEAT, BPM, MOST_BARS, MOST_LAYERS, MOST_NOTES, STEP, clamp, layer, part, type Kind, type Layer, type Note, type Part, type Piece } from "./model";
import { bassNotes, beatNotes, chordNotes, starter } from "./starters";
import { w } from "@/content/say";

/*
  A whole piece as one word: letters, numbers, - and _. Links carry it in the
  part of the address browsers don't send to servers, and accounts save it.
  Whatever arrives is treated as untrusted. The sound of a song is never in it.
*/
export const LONGEST = 32000;
/** Only ever add to the end of these lists. Saved pieces count on the order. */
const KIT_IDS = ["studio", "deep", "house", "dusty", "tabla"], TONE_IDS = ["piano", "electric", "organ", "musicbox", "marimba", "finger", "sub", "acid", "nylon", "steel", "sitar", "strings", "pad", "lead", "game", "flute", "brass", "voices"], KINDS: Kind[] = ["drums", "tone", "song"];
const VERSION = 3;

class Out {
  b: number[] = [];
  n(v: number) { v = Math.max(0, Math.round(v)); while (v > 127) { this.b.push((v & 127) | 128); v = Math.floor(v / 128); } this.b.push(v); }
  pct(v: number) { this.n(clamp(v, 0, 1) * 100); }
  s(v: string) { const u = new TextEncoder().encode(v); this.n(u.length); for (const x of u) this.b.push(x); }
}
class In {
  at = 0;
  constructor(private b: Uint8Array) {}
  n(max: number) { let v = 0, k = 1; for (let i = 0; i < 5; i++) { if (this.at >= this.b.length) throw new Error("short"); const x = this.b[this.at++]; v += (x & 127) * k; k *= 128; if (x < 128) { if (v > max) throw new Error("range"); return v; } } throw new Error("long"); }
  pct() { return this.n(100) / 100; }
  s(max: number) { const n = this.n(max * 4); if (this.at + n > this.b.length) throw new Error("short"); const v = new TextDecoder("utf-8", { fatal: true }).decode(this.b.subarray(this.at, this.at + n)); this.at += n; return v.replace(/\p{C}/gu, "").slice(0, max); }
  get done() { return this.at === this.b.length; }
}

export function encode(p: Piece): string {
  const o = new Out(), pats: string[] = [], bodies: number[][] = [];
  // Parts that hold the same notes share one pattern.
  const pattern = (x: Part) => {
    const q = new Out(), notes = [...x.notes].sort((a, b) => a.t - b.t || a.p - b.p);
    q.n(x.loop / BEAT); q.n(notes.length);
    let at = 0; for (const n of notes) { q.n(n.t - at); q.n(n.d); q.n(n.p); q.n(n.v); at = n.t; }
    const key = q.b.join(); let i = pats.indexOf(key); if (i < 0) { i = pats.push(key) - 1; bodies.push(q.b); }
    return i;
  };
  const rows = p.layers.map((l) => ({ l, parts: l.parts.map((x) => ({ x, i: l.kind === "song" ? 0 : pattern(x) })) }));
  o.n(VERSION); o.s(p.name); o.n(p.bpm); o.n(p.swing * 100); o.n(p.root + (p.minor ? 12 : 0));
  o.n(bodies.length); for (const b of bodies) o.b.push(...b);
  o.n(rows.length);
  for (const { l, parts } of rows) {
    o.n(KINDS.indexOf(l.kind)); o.n(l.kind === "song" ? 0 : (l.kind === "drums" ? KIT_IDS : TONE_IDS).indexOf(l.sound)); o.n(l.hue); o.n((l.mute ? 1 : 0) | (l.solo ? 2 : 0));
    o.pct(l.vol); o.pct((l.pan + 1) / 2); o.pct((l.tone + 1) / 2); o.pct(l.room); o.pct(l.echo);
    if (l.song) { const s = l.song; o.s(s.file); o.s(s.name); o.n(s.seconds * 10); o.n((s.bpm ?? 0) * 100); o.n(s.first * 1000); o.n((s.fit ? 1 : 0) | (s.voice ? 2 : 0)); }
    o.n(parts.length); for (const { x, i } of parts) { o.n(x.at / BEAT); o.n(x.len / BEAT); o.n(l.kind === "song" ? x.from * 1000 : i); }
  }
  let s = ""; for (let i = 0; i < o.b.length; i += 8192) s += String.fromCharCode(...o.b.slice(i, i + 8192));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** `most` is higher for what this browser kept for itself, so a very full piece is never lost. */
export function decode(code: string, most = LONGEST): Piece | null {
  if (!/^[\w-]+$/.test(code) || code.length > most) return null;
  try {
    const raw = atob(code.replace(/-/g, "+").replace(/_/g, "/")), b = Uint8Array.from(raw, (c) => c.charCodeAt(0));
    return b[0] === 1 || b[0] === 2 ? older(b) : b[0] === VERSION ? newer(b) : null;
  } catch { return null; }
}
function newer(b: Uint8Array): Piece {
  const r = new In(b); r.n(VERSION);
  const name = r.s(40).trim() || w("A piece"), bpm = r.n(BPM[1]), swing = r.n(66) / 100, key = r.n(23);
  if (bpm < BPM[0] || swing < 0.5) throw new Error("range");
  const pats = Array.from({ length: r.n(600) }, () => {
    const loop = r.n(32) * BEAT; if (loop < BAR || loop % BAR) throw new Error("loop");
    let at = 0; const notes: Note[] = Array.from({ length: r.n(MOST_NOTES) }, () => { at += r.n(loop); if (at >= loop) throw new Error("note"); return { t: at, d: clamp(r.n(loop), 1, loop), p: r.n(108), v: Math.max(1, r.n(127)) }; });
    return { loop, notes };
  });
  const layers: Layer[] = Array.from({ length: r.n(MOST_LAYERS) }, () => {
    const kind = KINDS[r.n(2)], si = r.n(kind === "drums" ? KIT_IDS.length - 1 : kind === "tone" ? TONE_IDS.length - 1 : 0), hue = r.n(5), f = r.n(3);
    const l = layer(kind, kind === "drums" ? KIT_IDS[si] : kind === "tone" ? TONE_IDS[si] : "song", hue, [], { mute: !!(f & 1), solo: !!(f & 2), vol: r.pct(), pan: r.pct() * 2 - 1, tone: r.pct() * 2 - 1, room: r.pct(), echo: r.pct() });
    if (kind === "song") { const file = r.s(40), title = r.s(40) || w("Your song"), seconds = r.n(72000) / 10, tempo = r.n(40000) / 100, first = r.n(7200000) / 1000, g = r.n(3); if (!/^\w*$/.test(file)) throw new Error("file"); l.song = { file, name: title, seconds, bpm: tempo > 20 ? tempo : null, first, fit: !!(g & 1), voice: !!(g & 2) }; }
    let end = 0;
    l.parts = Array.from({ length: r.n(MOST_BARS) }, () => ({ at: r.n(MOST_BARS * 4) * BEAT, len: r.n(MOST_BARS * 4) * BEAT, x: r.n(7200000) })).sort((x, y) => x.at - y.at).map(({ at, len, x }) => {
      if (at < end || len < BEAT || at + len > MOST_BARS * BAR) throw new Error("part");
      end = at + len;
      const made = part(0, 1); made.at = at; made.len = len;
      if (kind === "song") made.from = x / 1000; else { const q = pats[x]; if (!q) throw new Error("pattern"); if (q.notes.some((n) => (kind === "drums" ? n.p > 9 : n.p < 21))) throw new Error("pitch"); made.loop = q.loop; made.notes = q.notes.map((n) => ({ ...n })); }
      return made;
    });
    return l;
  });
  if (!r.done) throw new Error("extra");
  return { name, bpm, swing, root: key % 12, minor: key > 11, layers };
}

/** Beats made on the first Side B: a groove, a grid, strings and drawn melodies. */
function older(raw: Uint8Array): Piece | null {
  let at = 0;
  const next = (max: number) => { if (at >= raw.length) throw new Error("short"); const v = raw[at++]; if (v > max) throw new Error("range"); return v; };
  const version = next(2), gi = next(GROOVES.length - 1), a = next(127); next(240);
  const swing = next(66) / 100, b = next(31), bpm = version > 1 ? next(180) : 0, g = GROOVES[gi], kit = (a >> 1) & 3, tone = (a >> 3) & 3, lead = (a >> 5) & 3, follow = !!(b & 4), up = ((b >> 3) - 1) * 12;
  if ((bpm && bpm < 60) || kit > 2 || tone > 2 || lead > 2 || up > 12 || swing < 0.5) return null;
  const grid = new Uint8Array(96);
  for (let i = 0; i < 96; i += 4) { const v = next(255); for (let k = 0; k < 4; k++) { const c = (v >> (k * 2)) & 3; if (c > 2) return null; grid[i + k] = c; } }
  const strings: Note[] = Array.from({ length: next(48) }, () => { const st = next(31), iv = next(255), i = iv & 15; next(255); if (i > 12) throw new Error("string"); return { t: st * STEP, d: STEP * 2, p: clamp((follow ? chordNote(g, Math.floor(st / 16), i) : scaleNote(g, i)) + up, 21, 108), v: clamp(Math.round(45 + (iv >> 4) * 5), 1, 127) }; });
  const tune: Note[] = Array.from({ length: next(4) }, () => {
    const start = next(31), len = Math.max(0.6, next(224) / 7), pts = Array.from({ length: next(48) }, () => ({ s: next(224) / 7, y: next(10), x: next(255) })), turns = pts.filter((q, i) => !i || q.y !== pts[i - 1].y);
    return turns.flatMap((q, i) => { const from = start + q.s, to = start + (turns[i + 1]?.s ?? len); return from < 32 && to > from ? [{ t: Math.round(from * STEP), d: Math.max(6, Math.round((Math.min(to, 32) - from) * STEP)), p: scaleNote(g, 5 + q.y), v: 88 }] : []; });
  }).flat();
  if (at !== raw.length) return null;
  const p = starter(gi), [drums, bass, chords] = p.layers, KITS = ["studio", "deep", "house"], TONES = ["nylon", "steel", "steel"], LEADS = ["lead", "game", "musicbox"];
  drums.sound = gi === 6 ? "tabla" : KITS[kit]; drums.parts = [part(0, 8, 1, beatNotes(grid))]; bass.parts = [part(0, 8, 4, bassNotes(g))]; chords.parts = [part(0, 8, 4, chordNotes(g))];
  const layers = [drums, bass, chords];
  if (strings.length) layers.push(layer("tone", TONES[tone], 3, [part(0, 8, 2, strings)], { room: 0.3 }));
  if (tune.length) layers.push(layer("tone", LEADS[lead], 4, [part(0, 8, 2, tune)], { vol: 0.6, room: 0.3, echo: 0.3 }));
  return { ...p, swing, bpm: bpm || g.bpm, layers };
}
export const makeLink = (p: Piece) => `${location.origin}/side-b#tape=${encode(p)}`;
export const fromLink = (hash: string) => { const m = /^#tape=([\w-]+)$/.exec(hash); return m ? decode(m[1]) : null; };
