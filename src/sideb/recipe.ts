import { GROOVES, chordNote, scaleNote } from "./grooves";
import { BAR, BEAT, BPM, END, METERS, MOST_BARS, MOST_DOTS, MOST_FX, MOST_LAYERS, MOST_NOTES, MOST_PADS, SCALES, STEP, barOf, clamp, layer, part, uid, type Auto, type Effect, type Kind, type Layer, type Note, type Own, type PadSet, type Part, type Piece } from "./model";
import { DIALS } from "./sound/dials";
import { EFFECTS } from "./sound/fx";
import { bassNotes, beatNotes, chordNotes, starter } from "./starters";
import { w } from "@/content/say";

/*
  A whole piece as one word: letters, numbers, - and _. Links carry it in the
  part of the address browsers don't send to servers, and accounts save it.
  Whatever arrives is treated as untrusted. The sound of a song is never in it.
*/
export const LONGEST = 32000;
/** Only ever add to the end of these lists. Saved pieces count on the order. */
const KIT_IDS = ["studio", "deep", "house", "dusty", "tabla", "r808", "techno", "rock", "dhol", "hands"], TONE_IDS = ["piano", "electric", "organ", "musicbox", "marimba", "finger", "sub", "acid", "nylon", "steel", "sitar", "strings", "pad", "lead", "game", "flute", "brass", "voices",
  "clav", "vibes", "bells", "kalimba", "harmonium", "upright", "bass808", "reese", "violin", "pizz", "harp", "santoor", "tanpura", "synth", "supersaw", "pluck", "trumpet", "clarinet", "shehnai", "own"], KINDS: Kind[] = ["drums", "tone", "song"];
const VERSION = 4, KNOBS = ["vol", "pan", "tone", "room", "echo"];
const PADS = ["vol", "pan", "tune", "len"] as const;

class Out {
  b: number[] = [];
  n(v: number) { v = Math.max(0, Math.round(v)); while (v > 127) { this.b.push((v & 127) | 128); v = Math.floor(v / 128); } this.b.push(v); }
  pct(v: number) { this.n(clamp(v, 0, 1) * 100); }
  /** A setting from 0 to 1, in thousandths. */
  fine(v: number) { this.n(clamp(v, 0, 1) * 1000); }
  own(o: Own) { this.s(o.file); this.s(o.name); this.n(o.from * 1e4); this.n(o.to * 1e4); }
  s(v: string) { const u = new TextEncoder().encode(v); this.n(u.length); for (const x of u) this.b.push(x); }
}
class In {
  at = 0;
  constructor(private b: Uint8Array) {}
  n(max: number) { let v = 0, k = 1; for (let i = 0; i < 5; i++) { if (this.at >= this.b.length) throw new Error("short"); const x = this.b[this.at++]; v += (x & 127) * k; k *= 128; if (x < 128) { if (v > max) throw new Error("range"); return v; } } throw new Error("long"); }
  pct() { return this.n(100) / 100; }
  fine() { return this.n(1000) / 1000; }
  file() { const v = this.s(40); if (!/^\w*$/.test(v)) throw new Error("file"); return v; }
  own(): Own { const file = this.file(), name = this.s(40) || w("Your sound"), from = this.n(72e6) / 1e4, to = this.n(72e6) / 1e4; if (to <= from) throw new Error("sound"); return { file, name, from, to }; }
  s(max: number) { const n = this.n(max * 4); if (this.at + n > this.b.length) throw new Error("short"); const v = new TextDecoder("utf-8", { fatal: true }).decode(this.b.subarray(this.at, this.at + n)); this.at += n; return v.replace(/\p{C}/gu, "").slice(0, max); }
  get done() { return this.at === this.b.length; }
}

export function encode(p: Piece): string {
  const o = new Out(), pats: string[] = [], bodies: number[][] = [];
  // Parts that hold the same notes share one pattern.
  const pattern = (x: Part) => {
    const q = new Out(), notes = [...x.notes].sort((a, b) => a.t - b.t || a.p - b.p);
    q.n(x.loop / STEP); q.n(notes.length);
    let at = 0; for (const n of notes) { q.n(n.t - at); q.n(n.d); q.n(n.p); q.n(n.v); at = n.t; }
    const key = q.b.join(); let i = pats.indexOf(key); if (i < 0) { i = pats.push(key) - 1; bodies.push(q.b); }
    return i;
  };
  const chain = (fx: readonly Effect[] = [], autos: readonly Auto[] = []) => {
    o.n(fx.length); for (const e of fx) { o.n(EFFECTS.findIndex((d) => d.id === e.kind)); o.n(e.on ? 1 : 0); o.n(e.v.length); for (const v of e.v) o.fine(v); }
    // A line that moves an effect names it by its place in the chain.
    const rows = autos.map((a) => { const [k, id, i] = a.to.split(":"), at = fx.findIndex((e) => e.id === +id); return { a, to: k === "fx" ? (at < 0 ? -1 : 5 + at * 16 + +i) : KNOBS.indexOf(k) }; }).filter((x) => x.to >= 0);
    o.n(rows.length); for (const { a, to } of rows) { o.n(to); o.n(a.on ? 1 : 0); o.n(a.dots.length); let at = 0; for (const d of a.dots) { o.n(d.t - at); o.fine(d.v); at = d.t; } }
  };
  const rows = p.layers.map((l) => ({ l, parts: l.parts.map((x) => ({ x, i: l.kind === "song" ? 0 : pattern(x) })) }));
  o.n(VERSION); o.s(p.name); o.n(p.bpm); o.n(p.swing * 100); o.n(p.root + (p.minor ? 12 : 0)); o.n(SCALES.findIndex((s) => s.id === p.scale) + 1); o.n(p.meter ?? 8);
  o.n(p.marks?.length ?? 0); for (const m of p.marks ?? []) { o.n(m.t / STEP); o.s(m.name); }
  o.n(p.master ? 1 : 0); if (p.master) { o.fine(p.master.vol); chain(p.master.fx, p.master.autos); }
  o.n(bodies.length); for (const b of bodies) for (const x of b) o.b.push(x);
  o.n(rows.length);
  for (const { l, parts } of rows) {
    const patch = Object.entries(l.patch ?? {}).flatMap(([id, v]) => { const i = DIALS.findIndex((d) => d.id === id); return i < 0 ? [] : [[i, v] as const]; }), pads = Object.entries(l.pads ?? {});
    o.n(KINDS.indexOf(l.kind)); o.n(l.kind === "song" ? 0 : (l.kind === "drums" ? KIT_IDS : TONE_IDS).indexOf(l.sound)); o.n(l.hue);
    o.n((l.mute ? 1 : 0) | (l.solo ? 2 : 0) | (l.name ? 4 : 0) | (l.fx?.length || l.autos?.length ? 8 : 0) | (patch.length ? 16 : 0) | (pads.length ? 32 : 0) | (l.own ? 64 : 0));
    o.pct(l.vol); o.pct((l.pan + 1) / 2); o.pct((l.tone + 1) / 2); o.pct(l.room); o.pct(l.echo);
    if (l.name) o.s(l.name);
    if (l.fx?.length || l.autos?.length) chain(l.fx, l.autos);
    if (patch.length) { o.n(patch.length); for (const [i, v] of patch) { o.n(i); o.fine(v); } }
    if (pads.length) { o.n(pads.length); for (const [i, x] of pads) { o.n(+i); o.n((x.name ? 1 : 0) | (x.kit ? 2 : 0) | (x.own ? 4 : 0) | (x.rev ? 8 : 0) | (x.mute ? 16 : 0) | PADS.reduce((n, k, j) => n | (x[k] === undefined ? 0 : 32 << j), 0)); if (x.name) o.s(x.name); if (x.kit) { o.n(KIT_IDS.indexOf(x.kit)); o.n(x.pad ?? 0); } if (x.own) o.own(x.own); for (const k of PADS) if (x[k] !== undefined) o.fine(x[k]); } }
    if (l.own) { o.own(l.own); o.n(l.own.key); o.n(l.own.loop ? 1 : 0); }
    if (l.song) { const s = l.song; o.s(s.file); o.s(s.name); o.n(s.seconds * 10); o.n((s.bpm ?? 0) * 100); o.n(s.first * 1000); o.n((s.fit ? 1 : 0) | (s.voice ? 2 : 0) | (s.back ? 4 : 0) | (s.pass ? 8 : 0)); o.n((s.pitch ?? 0) + 24); if (s.pass) o.n(s.pass / STEP); }
    o.n(parts.length); for (const { x, i } of parts) { o.n(x.at / STEP); o.n(x.len / STEP); o.n(l.kind === "song" ? x.from * 1000 : i); o.n((x.mute ? 1 : 0) | (x.link ? 2 : 0) | (x.in || x.out ? 4 : 0)); if (x.link) o.n(x.link); if (x.in || x.out) { o.n(x.in ?? 0); o.n(x.out ?? 0); } }
  }
  let s = ""; for (let i = 0; i < o.b.length; i += 8192) s += String.fromCharCode(...o.b.slice(i, i + 8192));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** `most` is higher for what this browser kept for itself, so a very full piece is never lost. */
export function decode(code: string, most = LONGEST): Piece | null {
  if (!/^[\w-]+$/.test(code) || code.length > most) return null;
  try {
    const raw = atob(code.replace(/-/g, "+").replace(/_/g, "/")), b = Uint8Array.from(raw, (c) => c.charCodeAt(0));
    return b[0] === 1 || b[0] === 2 ? older(b) : b[0] === 3 ? newer(b) : b[0] === VERSION ? newest(b) : null;
  } catch { return null; }
}
/** Reads the effects and the lines of one strip. */
function chain(r: In, knobs: readonly string[]): { fx?: Effect[]; autos?: Auto[] } {
  const fx: Effect[] = Array.from({ length: r.n(MOST_FX) }, () => { const d = EFFECTS[r.n(EFFECTS.length - 1)], on = !!r.n(1), v = Array.from({ length: r.n(16) }, () => r.fine()); return { id: uid(), kind: d.id, on, v: d.params.map((p, i) => v[i] ?? p.def) }; });
  const seen = new Set<string>(), autos: Auto[] = Array.from({ length: r.n(48) }, () => {
    const n = r.n(4 + MOST_FX * 16), on = !!r.n(1), e = fx[Math.floor((n - 5) / 16)], i = (n - 5) % 16; let to = "";
    if (n < 5) { if (knobs.includes(KNOBS[n])) to = KNOBS[n]; } else if (e && i < e.v.length) to = `fx:${e.id}:${i}`;
    let t = -1; const dots = Array.from({ length: r.n(MOST_DOTS) }, () => { const d = r.n(END); t = t < 0 ? d : t + d; if (t > END) throw new Error("dot"); return { t, v: r.fine() }; });
    return { id: uid(), to, on, dots };
  }).filter((a) => a.to && !seen.has(a.to) && seen.add(a.to));
  return { ...(fx.length && { fx }), ...(autos.length && { autos }) };
}
function newest(b: Uint8Array): Piece {
  const r = new In(b); r.n(VERSION);
  const name = r.s(40).trim() || w("A piece"), bpm = r.n(BPM[1]), swing = r.n(66) / 100, key = r.n(23), scale = SCALES[r.n(SCALES.length) - 1]?.id, meter = r.n(14);
  if (bpm < BPM[0] || swing < 0.5 || !METERS.some((m) => m[0] === meter)) throw new Error("range");
  const bar = barOf({ meter }), p: Piece = { name, bpm, swing, root: key % 12, minor: key > 11, layers: [] };
  if (scale) p.scale = scale; if (meter !== 8) p.meter = meter;
  const marks = Array.from({ length: r.n(64) }, () => ({ t: r.n(END / STEP) * STEP, name: r.s(24) || w("Part") })); if (marks.length) p.marks = marks.sort((x, y) => x.t - y.t);
  if (r.n(1)) { const vol = r.fine(), c = chain(r, ["vol"]); p.master = { vol, fx: c.fx ?? [], autos: c.autos ?? [] }; }
  const pats = Array.from({ length: r.n(2000) }, () => {
    const loop = r.n((16 * 14 * 48) / STEP) * STEP; if (loop < bar || loop % bar) throw new Error("loop");
    let at = 0; const notes: Note[] = Array.from({ length: r.n(MOST_NOTES) }, () => { at += r.n(loop); if (at >= loop) throw new Error("note"); return { t: at, d: clamp(r.n(loop), 1, loop), p: r.n(108), v: Math.max(1, r.n(127)) }; });
    return { loop, notes };
  });
  p.layers = Array.from({ length: r.n(MOST_LAYERS) }, () => {
    const kind = KINDS[r.n(2)], ids = kind === "drums" ? KIT_IDS : kind === "tone" ? TONE_IDS : ["song"], sound = ids[r.n(ids.length - 1)], hue = r.n(5), f = r.n(127);
    const l = layer(kind, sound, hue, [], { mute: !!(f & 1), solo: !!(f & 2), vol: r.pct(), pan: r.pct() * 2 - 1, tone: r.pct() * 2 - 1, room: r.pct(), echo: r.pct() });
    if (f & 4) { const n = r.s(24).trim(); if (n) l.name = n; }
    if (f & 8) Object.assign(l, chain(r, KNOBS));
    if (f & 16) l.patch = Object.fromEntries(Array.from({ length: r.n(DIALS.length) }, () => [DIALS[r.n(DIALS.length - 1)].id, r.fine()]));
    if (f & 32) l.pads = Object.fromEntries(Array.from({ length: r.n(MOST_PADS) }, () => {
      const i = r.n(MOST_PADS - 1), g = r.n(511), x: PadSet = {};
      if (g & 1) x.name = r.s(24); if (g & 2) { x.kit = KIT_IDS[r.n(KIT_IDS.length - 1)]; x.pad = r.n(9); } if (g & 4) x.own = r.own(); if (g & 8) x.rev = true; if (g & 16) x.mute = true;
      PADS.forEach((k, j) => { if (g & (32 << j)) x[k] = r.fine(); });
      return [i, x];
    }));
    if (f & 64) { const own = r.own(), k = r.n(108); l.own = { ...own, key: Math.max(21, k), loop: !!r.n(1) }; }
    if (kind === "song") { const file = r.file(), title = r.s(40) || w("Your song"), seconds = r.n(72000) / 10, tempo = r.n(40000) / 100, first = r.n(7200000) / 1000, g = r.n(15), pitch = r.n(48) - 24, pass = g & 8 ? r.n(END / STEP) * STEP : 0; l.song = { file, name: title, seconds, bpm: tempo > 20 ? tempo : null, first, fit: !!(g & 1), voice: !!(g & 2), ...(g & 4 && { back: true }), ...(pitch && { pitch }), ...(pass && { pass }) }; }
    let end = 0;
    l.parts = Array.from({ length: r.n(MOST_BARS) }, () => { const at = r.n(END / STEP) * STEP, len = r.n(END / STEP) * STEP, x = r.n(7200000), g = r.n(7); return { at, len, x, mute: !!(g & 1), link: g & 2 ? r.n(9999) : 0, in: g & 4 ? r.n(END) : 0, out: g & 4 ? r.n(END) : 0 }; }).sort((x, y) => x.at - y.at).map((x) => {
      if (x.at < end || x.len < STEP || x.at + x.len > END) throw new Error("part");
      end = x.at + x.len;
      const made = part(0, 1); made.at = x.at; made.len = x.len;
      if (x.mute) made.mute = true; if (x.link && kind !== "song") made.link = x.link; if (kind === "song") { if (x.in) made.in = Math.min(x.in, x.len); if (x.out) made.out = Math.min(x.out, x.len); }
      if (kind === "song") made.from = x.x / 1000; else { const q = pats[x.x]; if (!q) throw new Error("pattern"); if (q.notes.some((n) => (kind === "drums" ? n.p >= MOST_PADS : n.p < 21))) throw new Error("pitch"); made.loop = q.loop; made.notes = q.notes.map((n) => ({ ...n })); }
      return made;
    });
    return l;
  });
  if (!r.done) throw new Error("extra");
  return p;
}
/** The version before effects, lines and other kinds of bar. */
function newer(b: Uint8Array): Piece {
  const r = new In(b); r.n(3);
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
