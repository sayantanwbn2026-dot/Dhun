import { useSyncExternalStore } from "react";
import { Refused, bring, bringSound, gone, keepTake, kept, mostTape, tidy } from "./files";
import { all, newPiece, put, sounds } from "./library";
import { burst, settleSides } from "./engine/take";
import { BEAT, BPM, END, keyName, LOOPS, MOST_FX, MOST_LAYERS, MOST_NOTES, MOST_PADS, REST, STEP, autoOf, barOf, barsOf, clamp, filesOf, free, isTake, layer, nextHue, part, rebar, rekey, remeter, roundAt, roundsOf, tickSeconds, uid, unwarp, warp, BAR, type Auto, type Dot, type Effect, type Key, type Kind, type Layer, type Master, type Note, type PadSet, type Part, type Piece } from "./model";
import { Player, type Caught, type Status } from "./player";
import { decode, encode, fromLink } from "./recipe";
import { fromMidi, openProject } from "./project";
import { bassUnder, chordal, compose, isBass, kicksIn, layOut, STYLES, weave, withFill, withGhosts, around, type Style, type Walk } from "./make";
import { blank, starter, type Idea, type Loop } from "./starters";
import { Input } from "./input";
import { beat, hits, sung, tune } from "./hum";
import { theka, type Taal } from "./raga";
import { joinClips, moveClips, splitClip } from "./clips";
import type { KeySet } from "./keys";
import { store } from "./store";
import { kitOf } from "./sound/drums";
import { effect } from "./sound/fx";
import { toneOf } from "./sound/tones";
import { w } from "@/content/say";

/* Everything the screen shows, everything it can do, and the way back from each of them. */
export type Tab = "notes" | "ideas" | "play" | "sound" | "fx" | "lines";
/** What the mixer shows: every level, or what is on the whole piece. */
export type Mix = "levels" | "fx" | "lines" | /** What is plugged in, in the same place. */ "tape";
/** What a press does on the notes. */
export type Pen = "draw" | "pick" | "cut" | "rub";
/** How Play is played: on keys or pads, on the water, or on strings. */
export type Way = "keys" | "waves" | "strings";
/** How a chord is struck while its button stays down. */
export type Strum = "once" | "beat" | "folk" | "off";
/** What the water does with a finger. */
export type Surf = { /** Ticks between notes while the finger stays down. Nothing means they follow the finger. */ every: number; side: "tone" | "loud" | "room" | "echo"; follow: boolean; keep: boolean; /** The chord on the strings: 1 to 7, 0 for whatever the other layers play, -1 for the whole scale. */ chord: number; strum: Strum };
/** What a press does on the tracks. */
export type Hand = "pick" | "draw" | "slice" | "erase" | "hush";
/** Every panel there is. Each can stand in its place or on its own as a window. */
export type Pane = "lib" | "notes" | "sound" | "lines" | "ideas" | "play" | "mixer" | "tape";
export type Box = { x: number; y: number; w: number; h: number };
/** The panel in the strip at the bottom. */
export const dockOf = (s: Pick<State, "open" | "mix" | "tab" | "layer">): Pane | null => !s.open ? null : s.mix === "tape" ? "tape" : s.mix ? "mixer" : s.layer === null ? null : s.tab === "fx" ? "sound" : s.tab;
/** A panel is on the screen, in its place or as a window. */
export const seen = (s: State, x: Pane) => !!s.out[x] || (x === "lib" ? s.lib : dockOf(s) === x);
/** What the drawer beside the layers holds. */
export type Shelf = "sounds" | "loops" | "fx" | "own";
/** A layer, or the master. */
export type Strip = number | null;
export { store };
export type State = {
  piece: Piece; layer: number | null; part: number | null; /** Several blocks picked at once. */ many: number[]; open: boolean; tab: Tab; mix: Mix | null;
  status: Status; playing: boolean; rec: "off" | "count" | "on"; /** Sound is being recorded, not notes. */ tape: boolean; /** The layer the last recording became, and whether it was too loud. */ took: { id: number; burst: boolean; /** The clips it made, when the track was there before. */ parts?: number[]; /** It became notes. */ notes?: number } | null;
  loop: boolean; range: [number, number] | null; click: boolean;
  snap: number; pen: Pen; tools: boolean; ghosts: boolean; /** The pad whose row or sound is open. */ pad: number; /** The notes that are picked. */ sel: ReadonlySet<Note>; keyOnly: boolean; loud: boolean; tidy: boolean; octave: number; chords: boolean; way: Way; surf: Surf; lib: boolean; rack: Shelf; /** The effect whose dials are open. */ fx: number | null;
  /** What a press does on the tracks, and what clips land on: ticks, -1 for whole bars, 0 for whatever suits how close someone looks. */ hand: Hand; grid: number; /** How close the song is, and how often someone asked to see all of it. */ zoom: number; whole: number; /** The panels that are windows, and the one in front. */ out: Partial<Record<Pane, Box>>; front: Pane | null; /** What the mixer shows when it is a window. */ desk: Exclude<Mix, "tape">; /** The browser stands on the right. */ right: boolean; keys: KeySet; /** Where the hands were last: on the tracks or in a panel. */ area: "song" | "pane"; /** The energy line is shown. */ energy: boolean; /** What a recording becomes: sound, a tune, or a beat. */ make: "sound" | "tune" | "beat"; /** The mix check stands beside the mixer. */ checking: boolean; /** Notes are called Sa Re Ga. */ sargam: boolean;
  busy: string | null; error: string | null; say: string; gone: string[]; undo: number; redo: number; changed: number; /** Goes up when another piece is opened. */ opened: number;
};
export const nameOf = (l: Layer) => l.name || (l.own ? l.own.name : l.kind === "drums" ? w(kitOf(l.sound).name) : l.kind === "tone" ? w(toneOf(l.sound).name) : l.song!.name);

/** Every pad that makes a sound: the ten of the kit, and those someone added. */
export const padName = (l: Layer, p: number) => { const x = l.pads?.[p], from = x?.kit ? kitOf(x.kit).pads[x.pad ?? 0] : kitOf(l.sound).pads[p]; return x?.name || x?.own?.name || (from ? w(from[0]) : w("Pad {n}", { n: p + 1 })); };
export const padsOf = (l: Layer) => Array.from({ length: MOST_PADS }, (_, p) => p).filter((p) => p < 10 || l.pads?.[p]?.kit || l.pads?.[p]?.own);

class Studio {
  s: State = {
    piece: starter(0), layer: null, part: null, many: [], open: false, tab: "notes", mix: null, status: "off", playing: false, rec: "off", tape: false, took: null, loop: false, range: null, click: false,
    snap: STEP, pen: "draw", tools: false, ghosts: false, pad: 0, sel: new Set(), keyOnly: true, loud: false, tidy: true, octave: 0, chords: false, way: "keys", surf: { every: 48, side: "tone", follow: true, keep: true, chord: 0, strum: "once" }, lib: false, rack: "sounds", fx: null, hand: "pick", grid: 0, zoom: 0, whole: 0, out: {}, front: null, desk: "levels", right: false, keys: "fl", area: "song", energy: false, make: "sound", checking: false, sargam: false, busy: null, error: null, say: "", gone: [], undo: 0, redo: 0, changed: 0, opened: 0,
  };
  private subs = new Set<() => void>(); private past: Piece[] = []; private future: Piece[] = []; private last = { tag: "", at: 0 };
  player = new Player({
    piece: () => this.s.piece, loop: () => (this.take ? this.take.range : this.loopRange()), click: () => this.s.click, status: (status) => this.set({ status }),
    playing: (playing) => { this.set({ playing }); if (!playing && this.player.caught) this.keep(); if (!playing && this.take) void this.land(); }, counted: () => this.set({ rec: this.player.caught || this.take ? "on" : "off" }),
  });
  input = new Input({ wake: () => this.player.wake(), listen: (n) => this.player.listen(n), mode: (on) => this.player.mode(on), lost: () => { if (this.take) this.player.stop(); else if (!this.landing) this.input.close(); } });
  sub = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  set(p: Partial<State>) {
    const was = this.s; let s = { ...was, ...p }; if (p.mix && p.mix !== "tape") s.desk = p.mix;
    // A panel that is a window comes to the front there. What is at the bottom stays.
    const x = dockOf(s);
    if (x && s.out[x]) {
      s = { ...s, front: x, tab: was.tab, mix: was.mix, open: was.open }; const y = dockOf(s);
      if (y && s.out[y]) { const next = (["notes", "sound", "lines", "ideas", "play"] as const).find((t) => !s.out[t] && this.fits(t, s.layer)); s = { ...s, mix: null, tab: next ?? s.tab, open: s.open && !!next && s.layer !== null }; }
    }
    this.s = s; this.subs.forEach((f) => f());
  }
  /** A song has no notes to play or to have ideas about. */
  private fits(t: Tab, id: number | null) { return (t !== "ideas" && t !== "play") || this.s.piece.layers.find((l) => l.id === id)?.kind !== "song"; }

  /* ---------- panels ---------- */
  /** Remembers how someone arranged the studio. */
  private keepDesk() { const { out, right } = this.s; store.set("desk", JSON.stringify({ out, right, spots: this.spots })); }
  private spots: Partial<Record<Pane, Box>> = {};
  /** Shows a panel where it belongs. Asking for the one that is there already puts it away. */
  show(x: Pane, toggle = true) {
    const { s } = this, on = seen(s, x) && (!s.out[x] || s.front === x);
    if (x === "lib") { if (s.out.lib) { if (s.front === "lib" && toggle) this.dock("lib", false); else this.set({ front: "lib" }); } else this.shelf(!(on && toggle)); return; }
    if (on && toggle) { if (s.out[x]) this.dock(x, false); else this.close(); return; }
    if (x === "mixer") { this.set({ mix: s.desk, open: true }); return; }
    if (x === "tape") { this.set({ mix: "tape", open: true }); return; }
    let l = this.layer; if (!l || !this.fits(x as Tab, l.id)) l = s.piece.layers.find((q) => this.fits(x as Tab, q.id)) ?? null;
    if (l) this.pick(l.id, undefined, x as Tab);
  }
  /** Takes a panel out of its place and makes it a window. */
  float(x: Pane, at?: Box) {
    const W = innerWidth, H = innerHeight, size = { lib: [260, 460], mixer: [760, 380], tape: [720, 340], notes: [820, 400], sound: [820, 360], lines: [760, 320], ideas: [760, 380], play: [760, 340] }[x], n = Object.keys(this.s.out).length, w = Math.min(size[0], W - 32), h = Math.min(size[1], H - 140), box = at ?? this.spots[x] ?? { x: Math.round((W - w) / 2 + n * 28), y: Math.round(Math.max(90, (H - h) / 2 - 60) + n * 28), w, h };
    this.spots[x] = box; const was = dockOf(this.s) === x; this.set({ out: { ...this.s.out, [x]: box }, front: x, ...(x === "lib" && { lib: false }), ...(was && this.s.mix && { mix: null, open: this.s.layer !== null }) }); this.keepDesk();
  }
  /** Moves or resizes a window. */
  place(x: Pane, box: Box) { if (!this.s.out[x]) return; this.spots[x] = box; this.set({ out: { ...this.s.out, [x]: box } }); clearTimeout(this.desked); this.desked = window.setTimeout(() => this.keepDesk(), 300); }
  private desked = 0;
  /** Puts a window back in its place, or only closes it. */
  dock(x: Pane, show = true) { const { [x]: gone, ...out } = this.s.out; if (!gone) return; this.set({ out, front: null }); if (show) this.show(x, false); else if (x === "tape" && !this.taping) this.input.close(); this.keepDesk(); }
  /** Everything back to where it was the first time. */
  tidyDesk() { this.spots = {}; this.set({ out: {}, front: null, right: false }); for (const x of ["tall", "side", "rows", "wide"]) store.set(x, ""); this.keepDesk(); dispatchEvent(new Event("sideb-desk")); this.shelf(true); }
  /** The line over the song, shown or not. */
  setEnergyLine(energy: boolean) { this.set({ energy }); store.set("energy", energy ? "1" : ""); }
  setSargam(sargam: boolean) { this.set({ sargam }); store.set("sargam", sargam ? "1" : ""); }
  /** The recorder, set to turn a voice into notes. */
  hum() { const there = seen(this.s, "tape") && this.s.make !== "sound"; if (there) { this.set({ make: "sound" }); this.show("tape"); return; } this.set({ make: this.s.make === "beat" || this.layer?.kind === "drums" ? "beat" : "tune" }); this.show("tape", false); }
  /** The mixer, with everything the check found beside it. */
  checkMix() { const on = seen(this.s, "mixer") && this.s.checking; this.set({ checking: !on }); if (!on) { this.set({ desk: "levels", ...(this.s.mix && this.s.mix !== "tape" && { mix: "levels" as const }) }); this.show("mixer", false); } }
  setRight(right: boolean) { this.set({ right }); this.keepDesk(); }
  setKeys(keys: KeySet) { this.set({ keys }); store.set("keys", keys); }

  /* ---------- changing the piece ---------- */
  /** Changes that share a tag in quick succession, or in one drag, are undone together. */
  edit(f: (p: Piece) => Piece, tag = "", more: Partial<State> = {}) {
    const was = this.s.piece, now = f(was);
    if (now === was) { this.set(more); return; }
    const t = performance.now(), same = tag && tag === this.last.tag && (tag.startsWith("drag") || t - this.last.at < 900);
    if (!same) { this.past.push(was); if (this.past.length > 100) this.past.shift(); }
    this.last = { tag, at: t }; this.future = [];
    this.settle(was, now, more);
  }
  private settle(was: Piece, piece: Piece, more: Partial<State> = {}) {
    // A changed piece is still the same project. One that was opened has its own place already.
    if (!this.ids.has(piece)) { const id = this.ids.get(was); if (id) this.ids.set(piece, { id: id.id, keep: true }); }
    this.set({ piece, undo: this.past.length, redo: this.future.length, changed: this.s.changed + 1, ...more });
    const l = this.layer; if (this.s.layer !== null && !l) this.set({ layer: null, part: null, open: this.s.open && !!this.s.mix }); else if (l && this.s.part !== null && !l.parts.some((x) => x.id === this.s.part)) this.set({ part: l.parts[0]?.id ?? null });
    if (this.s.many.length) { const all = new Set(piece.layers.flatMap((x) => x.parts.map((q) => q.id))); if (this.s.many.some((id) => !all.has(id))) this.set({ many: this.s.many.filter((id) => all.has(id)) }); }
    this.player.changed(was, piece); this.save();
  }
  undo() { const p = this.past.pop(); if (!p) return; this.future.push(this.s.piece); this.last.tag = ""; this.settle(this.s.piece, p, { say: w("Undone") }); }
  redo() { const p = this.future.pop(); if (!p) return; this.past.push(this.s.piece); this.last.tag = ""; this.settle(this.s.piece, p, { say: w("Done again") }); }
  private timer = 0;
  /** Which project each state of the piece belongs to, so Undo across two projects leads back to the right one. */
  private ids = new WeakMap<Piece, { id: string; keep: boolean }>(); private wrote = "";
  private save() { clearTimeout(this.timer); this.timer = window.setTimeout(() => this.saveNow(), 500); }
  saveNow() {
    clearTimeout(this.timer); const { piece } = this.s, recipe = encode(piece), me = this.ids.get(piece); store.set("piece", recipe); store.set("now", me?.keep ? me.id : "-");
    if (me?.keep && this.wrote !== me.id + recipe) { this.wrote = me.id + recipe; void put({ id: me.id, name: piece.name, at: Date.now(), recipe }); }
  }

  get layer() { return this.s.piece.layers.find((l) => l.id === this.s.layer) ?? null; }
  get part() { return this.layer?.parts.find((x) => x.id === this.s.part) ?? null; }
  private on(id: number, f: (l: Layer) => Layer) { return (p: Piece): Piece => ({ ...p, layers: p.layers.map((l) => (l.id === id ? f(l) : l)) }); }
  /** Changes one block. New notes reach every block that shares them. */
  private onPart(id: number, f: (x: Part, l: Layer) => Part) {
    return (p: Piece): Piece => ({ ...p, layers: p.layers.map((l) => {
      const x = l.parts.find((q) => q.id === id); if (!x) return l;
      const y = f(x, l), all = x.link && y.link === x.link && (y.notes !== x.notes || y.loop !== x.loop);
      return { ...l, parts: l.parts.map((q) => (q.id === id ? y : all && q.link === x.link ? { ...q, notes: y.notes, loop: y.loop } : q)) };
    }) });
  }
  private get bar() { return barOf(this.s.piece); }
  private holder(id: number) { return this.s.piece.layers.find((l) => l.parts.some((x) => x.id === id)) ?? null; }

  /* ---------- the whole piece ---------- */
  setName(name: string) { this.edit((p) => ({ ...p, name: name.slice(0, 40) }), "name"); }
  /** What is being recorded was played at this speed. */
  private get fixed() { return !!this.take; }
  setBpm(bpm: number) { if (this.fixed) return; bpm = Math.round(clamp(bpm, ...BPM)); if (bpm !== this.s.piece.bpm) this.edit((p) => ({ ...p, bpm }), "bpm"); }
  setSwing(swing: number) { if (this.fixed) return; this.edit((p) => ({ ...p, swing: clamp(swing, 0.5, 0.66) }), "swing"); }
  /** Moves every tune with it, so the piece stays in tune with itself. */
  setKey(key: Key) { this.edit((p) => ({ ...p, root: key.root, minor: key.minor, scale: key.scale, layers: p.layers.map((l) => (l.kind !== "tone" ? l : { ...l, parts: l.parts.map((x) => ({ ...x, notes: x.notes.map((n) => ({ ...n, p: rekey(n.p, p, key) })) })) })) })); }
  setMeter(meter: number) { if (this.fixed) return; this.set({ range: null, loop: false }); this.edit((p) => remeter(p, meter)); }
  private taps: number[] = [];
  /** Four presses in time are enough to find a tempo. */
  tap() {
    const t = performance.now(); if (t - (this.taps[this.taps.length - 1] ?? 0) > 2200) this.taps = [];
    this.taps.push(t); if (this.taps.length > 8) this.taps.shift(); const n = this.taps.length;
    if (n > 2) this.setBpm(60000 / ((t - this.taps[0]) / (n - 1)));
  }
  setMark(t: number, name: string | null) { this.edit((p) => { const rest = (p.marks ?? []).filter((m) => m.t !== t), marks = name === null ? rest : [...rest, { t, name: name.slice(0, 24) }].sort((a, b) => a.t - b.t).slice(0, 64); return { ...p, marks: marks.length ? marks : undefined }; }, `mark${t}`); }

  /** Another piece takes this one's place. Undo brings the old one back. */
  /** `keep`: it goes into the list of projects at once. An empty one waits until something is in it. */
  open(piece: Piece, say: string, keep = true) { this.saveNow(); this.ids.set(piece, { id: newPiece(), keep }); this.player.stop(); this.player.spot = 0; this.edit(() => piece, "", { layer: null, part: null, many: [], open: false, mix: null, range: null, loop: false, gone: [], error: null, say, opened: this.s.opened + 1 }); this.reopen(); }
  start(i: number | null) { const p = i === null ? blank() : starter(i); this.open(p, w("{name} is open", { name: p.name }), false); if (i === null) this.pick(p.layers[0].id, p.layers[0].parts[0].id); }

  /* ---------- layers ---------- */
  /** Shows a layer, or one of its parts, in the editor. */
  pick(id: number, partId?: number | null, tab?: Tab) {
    const l = this.s.piece.layers.find((x) => x.id === id); if (!l) return;
    const kept = l.parts.some((x) => x.id === this.s.part) ? this.s.part : l.parts[0]?.id ?? null;
    this.set({ layer: id, part: partId === undefined ? kept : partId, many: [], mix: null, open: true, tab: tab ?? (this.s.layer === id ? this.s.tab : l.kind === "song" && (this.s.tab === "play" || this.s.tab === "ideas") ? "notes" : this.s.tab) });
  }
  close() { this.set({ open: false, mix: null }); }
  /** The mixer takes the editor's place, and gives it back. */
  mixer(mix: Mix = "levels") { this.show(mix === "tape" ? "tape" : "mixer"); }
  addLayer(kind: Exclude<Kind, "song">, sound: string, more: Partial<Layer> = {}) {
    const p = this.s.piece;
    if (p.layers.length >= MOST_LAYERS) { this.set({ error: w("A piece holds {most} tracks. Delete one first.", { most: MOST_LAYERS }) }); return; }
    const x = part(0, clamp(barsOf(p), 4, 32), kind === "drums" ? 1 : 2, [], 0, barOf(p)), bass = kind === "tone" && toneOf(sound).group === "Bass", l = layer(kind, sound, nextHue(p), [x], { room: kind === "drums" ? 0.06 : bass ? 0 : 0.25, vol: bass || kind === "drums" ? 0.75 : 0.65, ...more });
    this.edit((q) => ({ ...q, layers: [...q.layers, l] }), "", { layer: l.id, part: x.id, many: [], mix: null, open: true, tab: "notes", say: w("{name} added", { name: nameOf(l) }) });
  }
  setLayer(id: number, patch: Partial<Layer>, tag = "") { this.edit(this.on(id, (l) => ({ ...l, ...patch })), tag && `${tag}${id}`); }
  setSong(id: number, patch: Partial<NonNullable<Layer["song"]>>) { this.edit(this.on(id, (l) => ({ ...l, song: { ...l.song!, ...patch } }))); }
  /** Another instrument. The notes move by whole octaves if it can't reach them. */
  setSound(id: number, sound: string) {
    this.edit(this.on(id, (l) => {
      if (l.kind !== "tone") return { ...l, sound };
      l = { ...l, own: undefined, patch: undefined };
      const t = toneOf(sound), all = l.parts.flatMap((x) => x.notes.map((n) => n.p)).sort((a, b) => a - b), mid = all[Math.floor(all.length / 2)];
      let up = 0; if (all.length) { while (mid + up < t.low) up += 12; while (mid + up > t.high) up -= 12; }
      return { ...l, sound, parts: up ? l.parts.map((x) => ({ ...x, notes: x.notes.map((n) => ({ ...n, p: clamp(n.p + up, 21, 108) })) })) : l.parts };
    }), `sound${id}`);
  }
  copyLayer(id: number) {
    const l = this.s.piece.layers.find((x) => x.id === id); if (!l) return;
    if (this.s.piece.layers.length >= MOST_LAYERS) { this.set({ error: w("A piece holds {most} tracks. Delete one first.", { most: MOST_LAYERS }) }); return; }
    const y: Layer = { ...l, id: uid(), hue: nextHue(this.s.piece), solo: false, parts: l.parts.map((x) => ({ ...x, id: uid(), notes: x.notes.map((n) => ({ ...n })) })) };
    this.edit((p) => ({ ...p, layers: p.layers.flatMap((x) => (x.id === id ? [x, y] : [x])) }), "", { layer: y.id, part: y.parts[0]?.id ?? null, say: w("{name} copied", { name: nameOf(l) }) });
  }
  dropLayer(id: number) { const l = this.s.piece.layers.find((x) => x.id === id); if (l) this.edit((p) => ({ ...p, layers: p.layers.filter((x) => x.id !== id) }), "", { say: w("{name} deleted. Undo brings it back.", { name: nameOf(l) }) }); }
  shiftLayer(id: number, by: number) { this.edit((p) => { const i = p.layers.findIndex((l) => l.id === id), j = i + by; if (i < 0 || j < 0 || j >= p.layers.length) return p; const layers = [...p.layers]; [layers[i], layers[j]] = [layers[j], layers[i]]; return { ...p, layers }; }); }

  /* ---------- parts ---------- */
  addPart(id: number, bar: number) {
    const l = this.s.piece.layers.find((x) => x.id === id); if (!l || l.kind === "song") return;
    let n = 0; while (n < 4 && free(l, (bar + n) * this.bar, (bar + n + 1) * this.bar)) n++;
    if (!n) return;
    const x = part(bar, n, Math.min(n, l.kind === "drums" ? 1 : n >= 2 ? 2 : 1), [], 0, this.bar);
    this.edit(this.on(id, (q) => ({ ...q, parts: [...q.parts, x].sort((a, b) => a.at - b.at) })), "", { layer: id, part: x.id, many: [], mix: null, open: true, tab: "notes", say: w("New clip at bar {bar}", { bar: bar + 1 }) });
  }
  /** Every block that is picked: several, or the one that is open. */
  get chosen() { return this.s.many.length ? this.s.many : this.s.part === null ? [] : [this.s.part]; }
  choose(many: number[]) { const one = many.length === 1 ? this.holder(many[0]) : null; this.set(one ? { many: [], layer: one.id, part: many[0] } : { many }); }
  dropPart() { const gone = new Set(this.chosen); if (gone.size) this.edit((p) => ({ ...p, layers: p.layers.map((l) => (l.parts.some((x) => gone.has(x.id)) ? { ...l, parts: l.parts.filter((x) => !gone.has(x.id)) } : l)) }), "", { many: [], say: gone.size > 1 ? w("{n} clips deleted. Undo brings them back.", { n: gone.size }) : w("Clip deleted. Undo brings it back.") }); }
  mutePart() { const ids = new Set(this.chosen), all = this.s.piece.layers.flatMap((l) => l.parts).filter((x) => ids.has(x.id)), mute = all.some((x) => !x.mute); if (all.length) this.edit((p) => ({ ...p, layers: p.layers.map((l) => ({ ...l, parts: l.parts.map((x) => (ids.has(x.id) ? { ...x, mute: mute || undefined } : x)) })) }), "", { say: mute ? w("Silent, but still there") : w("Heard again") }); }
  /** Puts a copy straight after what is picked, or in the next gap where all of it fits. A linked copy shares its notes. */
  copyPart(linked = false) { const ids = new Set(this.chosen); this.lay(this.s.piece.layers.flatMap((l) => l.parts.filter((x) => ids.has(x.id)).map((x) => ({ l: l.id, x }))), null, linked); }
  private clip: { l: number; x: Part }[] = [];
  get canPaste() { return this.clip.length > 0; }
  /** Remembers what is picked, for pasting at the line. */
  keepParts(cut = false) { const ids = new Set(this.chosen); this.clip = this.s.piece.layers.flatMap((l) => l.parts.filter((x) => ids.has(x.id)).map((x) => ({ l: l.id, x }))); if (cut) this.dropPart(); else this.set({ say: w("Copied") }); }
  pasteParts() { this.lay(this.clip.filter((c) => this.s.piece.layers.some((l) => l.id === c.l)), Math.floor(this.player.tick() / this.bar) * this.bar, false); }
  private lay(list: { l: number; x: Part }[], at: number | null, linked: boolean) {
    if (!list.length) return;
    const p = this.s.piece, a = Math.min(...list.map((c) => c.x.at)), b = Math.max(...list.map((c) => c.x.at + c.x.len)), grid = list.every((c) => p.layers.find((l) => l.id === c.l)?.kind === "song") ? BEAT : this.bar, from = at ?? a + Math.ceil((b - a) / grid) * grid;
    for (let to = from; to + b - a <= END; to += grid) if (list.every((c) => free(p.layers.find((l) => l.id === c.l)!, to + c.x.at - a, to + c.x.at - a + c.x.len))) {
      let next = Math.max(0, ...p.layers.flatMap((l) => l.parts.map((x) => x.link ?? 0))); const links = new Map<number, number>(), made: number[] = [];
      const copies = list.map(({ l, x }) => { let link = linked && !p.layers.find((q) => q.id === l)?.song ? x.link : undefined; if (linked && !link && !p.layers.find((q) => q.id === l)?.song) { link = ++next; links.set(x.id, link); } const y: Part = { ...x, id: uid(), at: to + x.at - a, link, notes: link ? x.notes : x.notes.map((n) => ({ ...n })) }; made.push(y.id); return { l, y }; });
      this.edit((q) => ({ ...q, layers: q.layers.map((l) => { const mine = copies.filter((c) => c.l === l.id).map((c) => c.y); return mine.length || l.parts.some((x) => links.has(x.id)) ? { ...l, parts: [...l.parts.map((x) => (links.has(x.id) ? { ...x, link: links.get(x.id) } : x)), ...mine].sort((m, n) => m.at - n.at) } : l; }) }), "", { ...(made.length > 1 ? { many: made } : { many: [], layer: copies[0].l, part: made[0] }), say: w("Copied to bar {n}", { n: Math.floor(to / this.bar) + 1 }) });
      return;
    }
    this.set({ error: w("There's no room left after this clip.") });
  }
  /** Gives a block notes of its own again. */
  unlink(id = this.s.part) { if (id !== null) this.edit((p) => { const l = p.layers.find((q) => q.parts.some((x) => x.id === id)), x = l?.parts.find((q) => q.id === id); if (!l || !x?.link) return p; const left = l.parts.filter((q) => q.link === x.link && q.id !== id); return this.on(l.id, (q) => ({ ...q, parts: q.parts.map((o) => (o.id === id ? { ...o, link: undefined, notes: o.notes.map((n) => ({ ...n })) } : left.length === 1 && o.id === left[0].id ? { ...o, link: undefined } : o)) }))(p); }, "", { say: w("This clip now has notes of its own") }); }
  /** Moves or stretches a part. Nothing happens where another part is in the way. */
  setPart(id: number, patch: Partial<Pick<Part, "at" | "len" | "from" | "in" | "out">>, tag = "part") {
    const l = this.holder(id), x = l?.parts.find((q) => q.id === id); if (!l || !x) return false;
    const y = { ...x, ...patch }; if (y.len < STEP || !free(l, y.at, y.at + y.len, id)) return false;
    if (y.at !== x.at || y.len !== x.len || y.from !== x.from || y.in !== x.in || y.out !== x.out) this.edit((p) => { const q = this.onPart(id, () => y)(p); return { ...q, layers: q.layers.map((o) => (o.id === l.id ? { ...o, parts: [...o.parts].sort((a, b) => a.at - b.at) } : o)) }; }, `${tag}${id}`);
    return true;
  }
  setNotes(id: number, notes: Note[], tag = "") { if (notes.length <= MOST_NOTES) this.edit(this.onPart(id, (x) => ({ ...x, notes })), tag && `${tag}${id}`); else this.set({ error: w("This clip is full. Start another one after it.") }); }
  /** Adds notes, and makes the pattern longer when they start after its end. Gives back the ones that fit. */
  layNotes(id: number, made: Note[]): Note[] {
    const l = this.holder(id), x = l?.parts.find((q) => q.id === id); if (!l || !x) return [];
    const last = Math.max(...made.map((n) => n.t)); let loop = x.loop; while (loop <= last && loop * 2 <= 16 * this.bar) loop *= 2;
    const fit = made.filter((n) => n.t < loop).map((n) => ({ ...n, d: Math.min(n.d, loop - n.t) }));
    if (!fit.length || x.notes.length + fit.length > MOST_NOTES) { this.set({ error: w("This clip is full. Start another one after it.") }); return []; }
    this.edit(this.onPart(id, (q, o) => { let len = q.len; while (len < loop && free(o, q.at, q.at + len + this.bar, q.id)) len += this.bar; return { ...q, loop, len, notes: [...q.notes, ...fit] }; }));
    return fit;
  }
  /** A longer pattern starts as copies of what was there. A shorter one keeps its beginning. */
  setLoop(id: number, bars: number) {
    this.edit(this.onPart(id, (x, l) => {
      const bar = this.bar, loop = bars * bar; if (loop === x.loop) return x;
      const notes = loop > x.loop ? Array.from({ length: Math.ceil(loop / x.loop) }, (_, k) => x.notes.map((n) => ({ ...n, t: n.t + k * x.loop }))).flat().filter((n) => n.t < loop).slice(0, MOST_NOTES) : x.notes.filter((n) => n.t < loop).map((n) => ({ ...n, d: Math.min(n.d, loop - n.t) }));
      let len = x.len; while (len < loop && free(l, x.at, x.at + len + bar, x.id)) len += bar;
      return { ...x, loop, len, notes };
    }));
  }
  useIdea(id: number, idea: Idea) {
    this.edit((p) => this.onPart(id, (x, l) => { const bar = this.bar, loop = idea.bars * bar; let len = x.len; while (len < loop && free(l, x.at, x.at + len + bar, x.id)) len += bar; return { ...x, loop, len, notes: rebar(idea.notes(p), BAR, bar) }; })(p), "idea", { say: w("{name} is in this clip. Undo brings back what was there.", { name: idea.name }) });
    if (!this.s.playing) { const x = this.part; if (x) this.player.play(x.at); }
  }
  /** A ready pattern on a layer of its own, with a sound that suits it. */
  addLoop(x: Loop, bar = 0) {
    const p = this.s.piece; if (p.layers.length >= MOST_LAYERS) { this.set({ error: w("A piece holds {most} tracks. Delete one first.", { most: MOST_LAYERS }) }); return; }
    const B = this.bar, bass = x.kind === "tone" && toneOf(x.sound).group === "Bass", y = part(bar, clamp(barsOf(p) - bar, 4, 32), x.bars, rebar(x.notes(p), BAR, B), 0, B), l = layer(x.kind, x.sound, nextHue(p), [y], { room: x.kind === "drums" ? 0.06 : bass ? 0 : 0.25, vol: bass || x.kind === "drums" ? 0.75 : 0.62 });
    this.edit((q) => ({ ...q, layers: [...q.layers, l] }), "", { layer: l.id, part: y.id, many: [], mix: null, open: true, tab: "notes", say: w("{name} added", { name: x.name }) });
  }
  /** A cycle for the tabla. The bars change to fit it, and it goes on the tabla track if there is one. */
  addTaal(t: Taal, quick: boolean) {
    const x = theka(t, quick), p = this.s.piece, fixed = p.layers.some((l) => l.song) && barOf({ meter: x.meter }) !== this.bar; if (fixed) { this.set({ error: w("{name} needs other bars, and a recording can't change its bars. Start a new piece for it.", { name: t.name }) }); return; }
    const old = p.layers.find((l) => l.kind === "drums" && l.sound === "tabla"); if (!old && p.layers.length >= MOST_LAYERS) { this.set({ error: w("A piece holds {most} tracks. Delete one first.", { most: MOST_LAYERS }) }); return; }
    let to = { id: 0, part: 0 }; this.set({ range: null, loop: false });
    this.edit((q) => { const r = remeter(q, x.meter), B = barOf(r), n = clamp(barsOf(r), 4, 32), long = x.loop / B, y = part(0, Math.ceil(n / long) * long, long, x.notes, 0, B), l = old ? { ...r.layers.find((o) => o.id === old.id)!, parts: [y] } : layer("drums", "tabla", nextHue(r), [y], { room: 0.12, name: w("Tabla") }); to = { id: l.id, part: y.id }; return { ...r, layers: old ? r.layers.map((o) => (o.id === old.id ? l : o)) : [...r.layers, l] }; }, "", { say: w("{name} added", { name: t.name }) });
    this.set({ layer: to.id, part: to.part, many: [], ...(!this.s.mix && { tab: "notes" as const, open: true }) }); if (!this.s.playing) this.player.play(0);
  }
  addDrone(x: { notes: Note[]; loop: number }) {
    const p = this.s.piece, B = this.bar; if (p.layers.length >= MOST_LAYERS) { this.set({ error: w("A piece holds {most} tracks. Delete one first.", { most: MOST_LAYERS }) }); return; }
    const y = part(0, clamp(barsOf(p), 4, 32), x.loop / B, x.notes, 0, B), l = layer("tone", "tanpura", nextHue(p), [y], { room: 0.3, vol: 0.55 });
    this.edit((q) => ({ ...q, layers: [...q.layers, l] }), "", { layer: l.id, part: y.id, many: [], say: w("{name} added", { name: nameOf(l) }) }); if (!this.s.playing) this.player.play(0);
  }
  /** A ready pattern dropped on a layer: into the block that is there, or as a new one. */
  dropLoop(id: number, x: Loop, bar: number) {
    const l = this.s.piece.layers.find((q) => q.id === id), B = this.bar; if (!l || l.kind !== x.kind) return this.addLoop(x, bar);
    const here = l.parts.find((q) => q.at <= bar * B && q.at + q.len > bar * B); if (here) { this.pick(l.id, here.id, "notes"); this.useIdea(here.id, x); return; }
    let n = 0; while (n < Math.max(4, x.bars) && free(l, (bar + n) * B, (bar + n + 1) * B)) n++; if (!n) return;
    const y = part(bar, n, x.bars, rebar(x.notes(this.s.piece), BAR, B), 0, B);
    this.edit(this.on(id, (q) => ({ ...q, parts: [...q.parts, y].sort((a, b) => a.at - b.at) })), "", { layer: id, part: y.id, many: [], mix: null, open: true, tab: "notes", say: w("New clip at bar {bar}", { bar: bar + 1 }) });
  }
  /** New notes for the open block, as long as they need, heard at once. */
  fill(notes: Note[], loop: number, say: string, tag = "") {
    const x = this.part; if (!x) return;
    this.edit(this.onPart(x.id, (q, l) => { let len = q.len; while (len < loop && free(l, q.at, q.at + len + this.bar, q.id)) len += this.bar; return { ...q, loop, len, notes: notes.filter((n) => n.t < loop).slice(0, MOST_NOTES).map((n) => ({ ...n, d: Math.min(n.d, loop - n.t) })) }; }), tag && `${tag}${x.id}`, { sel: new Set(), say });
    if (!this.s.playing) this.player.play(this.part?.at ?? x.at);
  }
  /** Gives the open block a bass that plays the root of every chord above it. */
  bassLine(walk: Walk) {
    const l = this.layer, x = this.part, p = this.s.piece; if (!l || !x) return;
    const long = Math.max(x.loop, ...p.layers.filter((o) => o.id !== l.id && chordal(o)).flatMap((o) => o.parts.filter((q) => q.at < x.at + x.len && q.at + q.len > x.at).map((q) => q.loop))), loop = Math.min(16 * this.bar, Math.max(this.bar, Math.min(long, Math.max(x.len, x.loop)))), here = { at: x.at, loop }, t = toneOf(l.sound);
    this.fill(bassUnder(around(p, l, here, (o) => chordal(o)), kicksIn(p, here), p, loop, this.bar, walk, isBass(l) ? t.low : Math.max(28, t.low)), loop, w("The bass follows the chords now"), "walk");
  }
  /** What a drummer adds: a fill at the end, or quiet hits between the loud ones. */
  drummer(what: "fill" | "ghosts") {
    const x = this.part; if (!x) return; const B = this.bar;
    if (what === "ghosts") { this.setNotes(x.id, withGhosts(x.notes.filter((n) => !(n.p === 1 && n.v < 50)), x.loop)); return; }
    // A fill in every bar would be no fill, so a short pattern grows first.
    const loop = Math.max(x.loop, Math.min(4 * B, Math.max(B, x.len))), notes = Array.from({ length: Math.ceil(loop / x.loop) }, (_, k) => x.notes.map((n) => ({ ...n, t: n.t + k * x.loop }))).flat().filter((n) => n.t < loop);
    this.fill(withFill(notes, loop, B), loop, w("A fill at the end of bar {n}", { n: Math.round(loop / B) }));
  }
  /** A whole new piece in one style. */
  surprise(id?: string) { const s: Style = STYLES.find((x) => x.id === id) ?? STYLES[Math.floor(Math.random() * STYLES.length)], p = compose(s); this.open(p, w("{name} is open", { name: p.name }), false); this.player.play(0); }
  /** The loop that is there, laid out as a whole song. */
  arrange(id: string) { this.set({ loop: false, range: null, many: [] }); this.edit((p) => layOut(p, id), "", { say: w("Laid out as a song. Undo brings back the loop."), opened: this.s.opened + 1 }); const l = this.layer; if (l && !l.parts.some((x) => x.id === this.s.part)) this.set({ part: l.parts[0]?.id ?? null }); }
  /** What clips land on when a key moves them, in ticks. */
  get step() { return this.s.grid > 0 ? this.s.grid : this.bar; }
  /** Picks a track, or one of its clips, and leaves the panels as they are. */
  select(id: number, partId?: number | null) {
    const l = this.s.piece.layers.find((x) => x.id === id); if (!l) return; const same = this.s.layer === id;
    this.set({ layer: id, part: partId === undefined ? (same ? this.s.part : l.parts[0]?.id ?? null) : partId, many: [], ...(!this.fits(this.s.tab, id) && { tab: "notes" as const }) });
  }
  /** Moves what is picked by one step. */
  nudge(way: 1 | -1) { const ids = new Set(this.chosen); if (ids.size) this.edit((p) => moveClips(p, ids, way * this.step).piece, "nudge"); }
  /** A new clip as long as someone drew it. */
  drawPart(id: number, at: number, len: number) {
    const l = this.s.piece.layers.find((q) => q.id === id), B = this.bar; if (!l || l.kind === "song") return; const loop = Math.max(1, l.kind === "drums" ? 1 : Math.min(4, Math.ceil(len / B))) * B, x: Part = { ...part(0, 1, 1, [], 0, B), at, len, loop: LOOPS.map((n) => n * B).find((n) => n >= loop)! };
    if (!free(l, at, at + len)) return; this.edit(this.on(id, (q) => ({ ...q, parts: [...q.parts, x].sort((a, b) => a.at - b.at) })), "", { layer: id, part: x.id, many: [], mix: null, say: w("New clip at bar {bar}", { bar: Math.floor(at / B) + 1 }) });
  }
  /** Cuts a clip where someone pressed. */
  sliceAt(id: number, at: number) { const r = splitClip(this.s.piece, id, at); if (r) this.edit(() => r.piece, "", { part: r.second, layer: this.holder(id)!.id, many: [], say: w("Split in two") }); }
  /** One clip out of several on the same track. */
  join() {
    const ids = new Set(this.chosen); if (!ids.size) return; const r = joinClips(this.s.piece, ids, MOST_NOTES), l = this.holder([...ids][0]);
    if (!r) { this.set({ error: l && ![...ids].every((id) => l.parts.some((x) => x.id === id)) ? w("Pick clips on one track. Then join them.") : l?.kind === "song" ? w("Only pieces of a recording that still follow each other can be joined.") : w("That would make a clip longer than 16 bars, which is the most one can hold.") }); return; }
    this.edit(() => r.piece, "", { many: [], layer: l!.id, part: r.id, say: w("Joined into one clip") });
  }
  /** Pulls notes onto the grid of the editor. */
  quantize() {
    const l = this.layer, x = this.part; if (!l || !x || l.kind === "song") { this.set({ error: w("Pick a clip with notes first. Then quantize.") }); return; }
    const g = this.s.snap, some = this.s.sel.size > 0, sel = new Set<Note>(), notes = x.notes.map((n) => { if (some && !this.s.sel.has(n)) return n; const t = (Math.round(n.t / g) * g) % x.loop, y = { ...n, t, d: Math.min(n.d, x.loop - t) }; if (some) sel.add(y); return y; });
    this.edit(this.onPart(x.id, (q) => ({ ...q, notes })), "", { sel, say: w("On the grid now") });
  }
  /** Loops exactly what is picked. */
  loopPicked() { const ids = new Set(this.chosen), all = this.s.piece.layers.flatMap((l) => l.parts).filter((x) => ids.has(x.id)); if (all.length) this.set({ loop: true, range: [Math.min(...all.map((x) => x.at)), Math.max(...all.map((x) => x.at + x.len))] }); }
  /** Puts a track in another place in the list. */
  placeLayer(id: number, to: number, tag = "") { this.edit((p) => { const i = p.layers.findIndex((l) => l.id === id); to = clamp(to, 0, p.layers.length - 1); if (i < 0 || i === to) return p; const layers = [...p.layers], [l] = layers.splice(i, 1); layers.splice(to, 0, l); return { ...p, layers }; }, tag); }
  /** Cuts a block in two where the line is. */
  split(id = this.s.part) {
    const x = id === null ? null : this.holder(id)?.parts.find((q) => q.id === id), at = Math.round(this.player.tick() / STEP) * STEP, r = x && splitClip(this.s.piece, x.id, at);
    if (!r) { this.set({ error: w("Move the playhead to a place inside this clip first. Then split.") }); return; }
    this.edit(() => r.piece, "", { part: r.second, say: w("Split in two") });
  }

  /* ---------- effects, lines and sounds ---------- */
  stripOf(id: Strip): { fx: Effect[]; autos: Auto[] } { const l = id === null ? this.s.piece.master ?? REST : this.s.piece.layers.find((x) => x.id === id); return { fx: l?.fx ?? [], autos: l?.autos ?? [] }; }
  private strip(id: Strip, f: (x: { fx: Effect[]; autos: Auto[] }) => { fx?: Effect[]; autos?: Auto[] }, tag = "", more: Partial<State> = {}) {
    const now = { ...this.stripOf(id), ...f(this.stripOf(id)) };
    this.edit((p) => (id === null ? { ...p, master: { ...(p.master ?? REST), ...now } } : this.on(id, (l) => ({ ...l, fx: now.fx.length ? now.fx : undefined, autos: now.autos.length ? now.autos : undefined }))(p)), tag, more);
  }
  setMaster(patch: Partial<Master>) { this.edit((p) => ({ ...p, master: { ...(p.master ?? REST), ...patch } }), "master"); }
  addFx(id: Strip, list: Effect[], name: string) {
    if (this.stripOf(id).fx.length + list.length > MOST_FX) { this.set({ error: w("A chain holds {most} effects. Delete one first.", { most: MOST_FX }) }); return; }
    this.strip(id, ({ fx }) => ({ fx: [...fx, ...list] }), "", { fx: list[0]?.id ?? null, say: w("{name} added", { name }) });
  }
  setFx(id: Strip, fx: number, patch: Partial<Effect>, tag = "") { this.strip(id, (x) => ({ fx: x.fx.map((e) => (e.id === fx ? { ...e, ...patch } : e)) }), tag && `${tag}${fx}`); }
  /** The effect as it came. */
  plainFx(id: Strip, e: Effect) { this.setFx(id, e.id, { v: effect(e.kind).v }); }
  dropFx(id: Strip, fx: number) { this.strip(id, (x) => ({ fx: x.fx.filter((e) => e.id !== fx), autos: x.autos.filter((a) => !a.to.startsWith(`fx:${fx}:`)) }), "", { say: w("Effect deleted. Undo brings it back.") }); }
  moveFx(id: Strip, fx: number, by: number) { this.strip(id, (x) => { const i = x.fx.findIndex((e) => e.id === fx), j = i + by, list = [...x.fx]; if (i < 0 || j < 0 || j >= list.length) return {}; [list[i], list[j]] = [list[j], list[i]]; return { fx: list }; }); }
  addLine(id: Strip, to: string, dots: Dot[]) { const a: Auto = { id: uid(), to, on: true, dots }; this.strip(id, (x) => (x.autos.some((y) => y.to === to) ? {} : { autos: [...x.autos, a] })); return a.id; }
  setLine(id: Strip, line: number, patch: Partial<Auto>, tag = "") { this.strip(id, (x) => ({ autos: x.autos.map((a) => (a.id === line ? { ...a, ...patch } : a)) }), tag); }
  dropLine(id: Strip, line: number) { this.strip(id, (x) => ({ autos: x.autos.filter((a) => a.id !== line) }), "", { say: w("Line deleted. Undo brings it back.") }); }
  lined(id: Strip, to: string) { return !!autoOf(this.stripOf(id).autos, to); }
  setDial(id: number, dial: string, v: number | null) { this.edit(this.on(id, (l) => { const { [dial]: _, ...rest } = l.patch ?? {}, patch = v === null ? rest : { ...rest, [dial]: v }; return { ...l, patch: Object.keys(patch).length ? patch : undefined }; }), `dial${dial}${id}`); }
  setPad(id: number, pad: number, patch: PadSet | null, tag = "") { this.edit(this.on(id, (l) => { const { [pad]: was, ...rest } = l.pads ?? {}, next = patch && Object.fromEntries(Object.entries({ ...was, ...patch }).filter(([, v]) => v !== undefined && v !== false)) as PadSet | null, pads = next && Object.keys(next).length ? { ...rest, [pad]: next } : rest; return { ...l, pads: Object.keys(pads).length ? pads : undefined }; }), tag && `${tag}${id}:${pad}`); }

  /* ---------- songs from this device ---------- */
  async bringSong(file: File) {
    if (this.s.piece.layers.length >= MOST_LAYERS) return this.set({ error: w("A piece holds {most} tracks. Delete one first.", { most: MOST_LAYERS }) });
    const ctx = this.player.wake(); if (!ctx || this.s.busy) return;
    this.set({ busy: w("Opening your song"), error: null });
    try {
      const { song, key } = await bring(ctx, file, (busy) => this.set({ busy })), p = this.s.piece, fresh = !p.layers.some((l) => l.parts.some((x) => x.notes.length || l.song));
      // With nothing written yet the piece takes the song's tempo and key. Otherwise the song keeps to the piece.
      const bpm = fresh && song.bpm && song.bpm >= BPM[0] && song.bpm <= BPM[1] ? Math.round(song.bpm) : p.bpm; song.fit = !!song.bpm;
      const k = song.fit ? bpm / song.bpm! : 1, beats = song.seconds / k / (60 / bpm), len = clamp(Math.floor(beats - (song.first / k) / (60 / bpm)), 1, END / BEAT) * BEAT, l = layer("song", "song", nextHue(p), [{ ...part(0, 1), len, from: song.first }], { room: 0, vol: 0.7, song });
      this.edit((q) => ({ ...q, bpm, ...(fresh && key ? { root: key.root, minor: key.minor, scale: undefined, swing: 0.5 } : {}), layers: [...q.layers, l] }), "", { layer: l.id, part: l.parts[0].id, many: [], mix: null, open: true, tab: "notes", busy: null, say: w("{name} added", { name: song.name }) });
    } catch (e) { this.set({ busy: null, error: e instanceof Refused ? e.message : w("That song didn't open. Try it once more, or try another file.") }); }
  }
  /** Gives a layer its song back when this browser doesn't have it. */
  async giveBack(id: number, file: File) {
    const l = this.s.piece.layers.find((x) => x.id === id), ctx = this.player.wake(); if (!l || !ctx || this.s.busy) return;
    this.set({ busy: w("Opening your song"), error: null });
    try { const { song } = await bring(ctx, file, (busy) => this.set({ busy })), was = l.song!.file; this.edit(this.on(id, (q) => ({ ...q, song: { ...q.song!, file: song.file, name: song.name, seconds: song.seconds } })), "", { busy: null, gone: this.s.gone.filter((g) => g !== was) }); }
    catch (e) { this.set({ busy: null, error: e instanceof Refused ? e.message : w("That song didn't open. Try another file.") }); }
  }
  /** Whatever someone drops here or picks: a song, notes, or a whole piece. */
  async bringAny(file: File) {
    const kind = file.name.toLowerCase().split(".").pop();
    if (kind === "sideb") return this.bringProject(file);
    if (kind === "mid" || kind === "midi") return this.bringMidi(file);
    return this.bringSong(file);
  }
  async bringProject(file: File) { this.set({ busy: w("Opening your piece"), error: null }); const p = await openProject(file).catch(() => null); this.set({ busy: null }); if (p) this.open(p, w("{name} is open", { name: p.name })); else this.set({ error: w("That isn't a piece made here, or the file is damaged.") }); return !!p; }
  async bringMidi(file: File) {
    const p = this.s.piece, fresh = !p.layers.some((l) => l.parts.some((x) => x.notes.length || l.song)), got = file.size < 5e6 ? fromMidi(new Uint8Array(await file.arrayBuffer()), fresh ? { ...p, layers: [] } : p, fresh) : null;
    if (!got) { this.set({ error: w("There are no notes in that file this page can read.") }); return; }
    this.edit((q) => ({ ...q, ...got.piece, layers: fresh ? got.layers : [...q.layers, ...got.layers] }), "", { layer: got.layers[0].id, part: got.layers[0].parts[0].id, many: [], mix: null, open: true, tab: "notes", say: w(got.layers.length === 1 ? "{n} track added" : "{n} tracks added", { n: got.layers.length }), ...(fresh && { opened: this.s.opened + 1 }) });
  }
  /** Opens one short sound and hands it on. */
  private async sound<T>(file: File, then: (own: Awaited<ReturnType<typeof bringSound>>) => T) {
    const ctx = this.player.wake(); if (!ctx || this.s.busy) return;
    this.set({ busy: w("Opening your sound"), error: null });
    try { const own = await bringSound(ctx, file); this.set({ busy: null }); return then(own); } catch (e) { this.set({ busy: null, error: e instanceof Refused ? e.message : w("That sound didn't open. Try another file.") }); }
  }
  /** One sound from this device becomes an instrument, on a new layer or in place of what a layer plays. */
  bringOwn(file: File, id: number | null) {
    return this.sound(file, (own) => {
      const full = { ...own, key: 60, loop: false };
      if (id === null) this.addLayer("tone", "own", { own: full, room: 0.1 }); else this.setLayer(id, { sound: "own", own: full, patch: undefined });
    });
  }
  bringPad(file: File, id: number, pad: number) { return this.sound(file, (own) => { this.setPad(id, pad, { own, kit: undefined, pad: undefined, name: own.name.slice(0, 24) }); const l = this.s.piece.layers.find((x) => x.id === id); if (l) this.player.sample(l, pad, 104); }); }
  /** A sound this browser no longer has, given back. Everything that used it uses the new one. */
  returnSound(was: string, file: File) {
    return this.sound(file, (own) => { const swap = <T extends { file: string; from: number; to: number }>(o: T): T => (o.file === was ? { ...o, file: own.file, from: Math.min(o.from, own.to - 0.01), to: Math.min(o.to, own.to) } : o); this.edit((p) => ({ ...p, layers: p.layers.map((l) => ({ ...l, ...(l.own && { own: swap(l.own) }), ...(l.pads && { pads: Object.fromEntries(Object.entries(l.pads).map(([i, x]) => [i, x.own ? { ...x, own: swap(x.own) } : x])) }) })) }), "", { gone: this.s.gone.filter((g) => g !== was) }); });
  }
  /** Sixteen pieces of a song, one on each pad, and a pattern that plays them in order. */
  chop() {
    const l = this.layer, x = this.part, p = this.s.piece; if (!l?.song || !x) return;
    if (p.layers.length >= MOST_LAYERS) { this.set({ error: w("A piece holds {most} tracks. Delete one first.", { most: MOST_LAYERS }) }); return; }
    const s = l.song, k = s.fit && s.bpm ? p.bpm / s.bpm : 1, bars = Math.min(2, Math.max(1, Math.floor(x.len / this.bar))), step = Math.round((bars * this.bar) / 16), one = step * tickSeconds(p.bpm) * k;
    const pads = Object.fromEntries(Array.from({ length: 16 }, (_, i) => [i, { own: { file: s.file, name: s.name, from: x.from + i * one, to: Math.min(s.seconds, x.from + (i + 1) * one) }, name: w("Piece {n}", { n: i + 1 }), ...(k !== 1 && { tune: clamp(0.5 + Math.log2(k) / 2, 0, 1) }) }]).filter(([, q]) => { const o = (q as PadSet).own!; return o.to - o.from > 0.02; }));
    const y = part(0, bars, bars, Array.from({ length: 16 }, (_, i) => ({ t: i * step, d: step, p: i, v: 100 })), 0, this.bar), made = layer("drums", "studio", nextHue(p), [{ ...y, at: Math.floor(x.at / this.bar) * this.bar }], { vol: 0.75, name: w("{name}, chopped", { name: s.name }).slice(0, 24), pads });
    this.edit((q) => ({ ...q, layers: q.layers.flatMap((o) => (o.id === l.id ? [{ ...o, mute: true }, made] : [o])) }), "", { layer: made.id, part: y.id, many: [], open: true, tab: "notes", say: w("Sixteen pieces are on the pads. The song itself is muted.") });
  }
  private reopen() { const p = this.s.piece; if (p.layers.some((l) => filesOf(l).length)) void this.player.reopen(p).then((gone) => { this.set({ gone, changed: this.s.changed + 1 }); if (this.s.playing) this.player.changed({ ...p, layers: [] }, this.s.piece); }); }

  /* ---------- playing and recording ---------- */
  loopRange(): [number, number] | null { const { loop, range, piece } = this.s; return loop ? range ?? [0, Math.max(1, barsOf(piece)) * barOf(piece)] : null; }
  toggle() { if (this.s.playing) this.player.stop(); else this.player.play(); }
  toStart() { const l = this.loopRange(); this.player.seek(l && this.s.range ? l[0] : 0); this.set({}); }
  seek(t: number) { this.player.seek(t); this.set({}); }
  /** Repeats one part on its own ground, for working on it. */
  cycle(id = this.s.part) {
    const x = id === null ? null : this.holder(id)?.parts.find((q) => q.id === id); if (!x) return;
    const range: [number, number] = [x.at, x.at + Math.min(x.len, x.loop > this.bar ? x.loop : this.bar * 2)], same = this.s.loop && this.s.range?.[0] === range[0] && this.s.range[1] === range[1];
    this.set(same ? { loop: false, range: null } : { loop: true, range }); if (!same) this.player.play(range[0]);
  }
  record() {
    if (this.s.rec !== "off") { this.player.stop(); return; }
    if (seen(this.s, "tape")) { void this.roll(); return; }
    let l = this.layer; if (!l || l.kind === "song") l = this.s.piece.layers.find((x) => x.kind !== "song") ?? null;
    if (!l) { this.set({ error: w("Add drums or an instrument first. Then record.") }); return; }
    this.target = l.id; this.pick(l.id, undefined, "play");
    this.player.arm();
    if (this.s.playing) { this.set({ rec: "on", say: w("Recording") }); return; }
    const loop = this.loopRange(), at = loop ? loop[0] : Math.floor(this.player.spot / this.bar) * this.bar;
    this.set({ rec: "count", say: w("Recording after one bar of clicks") }); this.player.play(at, true);
  }
  private target = 0;

  /* ---------- recording sound ---------- */
  private take: { at: number; loop: number; range: [number, number] | null; opened: number } | null = null; private landing = false;
  /** The input has to stay open for this. */
  get taping() { return !!this.take || this.landing; }
  /** Records what comes in, from the bar the line is in, after one bar of clicks. Over a loop every round is a take. */
  async roll() {
    if (this.landing || this.s.rec !== "off") return;
    if (this.input.s.on !== "on") { if (this.input.s.on === "off") await this.input.open(); return; }
    if (this.input.s.measuring) return;
    if (this.s.piece.layers.length >= MOST_LAYERS) { this.set({ error: w("A piece holds {most} tracks. Delete one first.", { most: MOST_LAYERS }) }); return; }
    const loop = this.loopRange(), B = this.bar, at = loop ? loop[0] : Math.min(END - B, Math.floor(this.player.tick() / B) * B);
    this.take = { at, loop: loop ? loop[1] - loop[0] : 0, range: loop, opened: this.s.opened }; this.player.taping = true; this.input.roll();
    this.set({ rec: "count", tape: true, took: null, error: null, say: w("Recording after one bar of clicks") }); this.player.play(at, true);
    clearTimeout(this.full); this.full = window.setTimeout(() => { if (this.take) { this.player.stop(); this.set({ error: w("That is as long as one recording can be here. It is kept, so carry on in a new one.") }); } }, mostTape() * 1000);
  }
  /** A voice becomes notes on the picked track if there is room for them, or on a new one. The sound itself is let go. */
  private write(x: readonly Float32Array[], sr: number, { at, len, from, spt, late }: { at: number; len: number; from: number; spt: number; late: boolean }) {
    const p = this.s.piece, drums = this.s.make === "beat", mono = new Float32Array(Math.max(0, Math.min(x[0].length - Math.round(from * sr), Math.round(warp(len, p.swing) * spt * sr)))), o = Math.round(from * sr); for (const c of x) for (let i = 0; i < mono.length; i++) mono[i] += (c[o + i] ?? 0) / x.length;
    const tick = (s: number) => unwarp(s / spt, p.swing), now = this.layer, mine = now && now.kind === (drums ? "drums" : "tone") && free(now, at, at + len) ? now : null, sound = mine?.sound ?? (drums ? p.layers.find((l) => l.kind === "drums")?.sound ?? "studio" : "flute");
    const notes = drums ? beat(hits(mono, sr), tick, len) : tune(sung(mono, sr), p, tick, len, toneOf(sound).home + 5); if (!notes.length) { this.set({ busy: null, error: drums ? w("No beat could be heard. Say it louder and closer: boom, ka, ts.") : w("No tune could be heard. Hum one note at a time, closer to the microphone.") }); return; }
    const l = mine ?? layer(drums ? "drums" : "tone", sound, nextHue(p), [], { room: drums ? 0.06 : 0.25, vol: drums ? 0.75 : 0.65, name: drums ? w("My beat") : w("My tune") }), { parts } = this.pour(l, notes.map((n) => ({ ...n, t: n.t + at }))), made = parts.filter((q) => !l.parts.some((r) => r.id === q.id)).map((q) => q.id);
    this.edit((q) => ({ ...q, layers: mine ? q.layers.map((r) => (r.id === l.id ? { ...r, parts } : r)) : [...q.layers, { ...l, parts }] }), "", { layer: l.id, part: made[0] ?? null, many: [], busy: null, took: { id: l.id, burst: late, notes: notes.length, ...(mine && { parts: made }) }, say: w(notes.length === 1 ? "{n} note, in {key}" : "{n} notes, in {key}", { n: notes.length, key: keyName(p) }) }); this.seek(at);
  }
  private full = 0;
  /** What was recorded becomes a layer, right where it was played. */
  private async land() {
    const t = this.take!, { piece: p } = this.s, { input, player } = this, spt = tickSeconds(p.bpm), stalls = player.stalls.map((x) => ({ ...x })), heard = player.ctx!.currentTime - player.behind - player.began - stalls.reduce((n, x) => n + x.by, 0);
    this.take = null; player.taping = false; clearTimeout(this.full);
    const done = () => { this.landing = false; if (!seen(this.s, "tape")) input.close(); };
    if (heard < 0.15) { input.drop(); this.set({ rec: "off", tape: false, say: w("Nothing was recorded") }); done(); return; }
    this.landing = true; this.set({ rec: "off", tape: false, busy: w("Putting your recording in place") });
    try {
      // The bar before it is kept too, so a word that came early can be brought back by pulling the start of the block.
      const before = this.bar * spt, round = t.loop * spt, full = t.loop ? Math.floor(heard / round + 0.02) : 0, rounds = t.loop ? Math.max(1, full + (heard / round - full > 0.25 ? 1 : 0)) : 1;
      const len = t.loop || clamp(Math.ceil(unwarp(heard / spt, p.swing) / BEAT - 0.05) * BEAT, BEAT, END - t.at), long = t.loop ? rounds * round : warp(len, p.swing) * spt, late = input.delay;
      const got = await input.cut(player.began + late - before, before + long, stalls.map((x) => ({ at: x.at + late, by: x.by }))); if (!got) throw new Error("empty");
      if (this.s.make !== "sound") { this.write(got.x, got.sr, { at: t.at, len, from: before + Math.max(0, full - 1) * round, spt, late: burst(got.x) }); done(); return; }
      const x = input.s.socket === "auto" ? settleSides(got.x) : got.x, kept = await keepTake(x, got.sr); if (this.s.opened !== t.opened) { this.set({ busy: null }); done(); return; }
      const name = w("Recording {n}", { n: this.s.piece.layers.filter(isTake).length + 1 }), from = before + Math.max(0, full - 1) * round;
      const l = layer("song", "song", nextHue(this.s.piece), [{ ...part(0, 1), at: t.at, len, from }], { room: 0, vol: 0.75, song: { file: kept.file, name, seconds: kept.seconds, bpm: p.bpm, first: before, fit: true, voice: true, ...(rounds > 1 && { pass: t.loop }) } });
      this.edit((q) => ({ ...q, layers: [...q.layers, l] }), "", { layer: l.id, part: l.parts[0].id, many: [], busy: null, took: { id: l.id, burst: burst(x) }, say: w("{name} is a track now", { name }) }); this.seek(t.at);
      if (!kept.kept) this.set({ error: w("This browser has no room to keep the recording after you leave. Export your piece before you close the page.") });
    } catch { this.set({ busy: null, error: w("Nothing came in from your sound card. Check the cable and the input, then record once more.") }); }
    done();
  }
  /** Throws the last one away and starts over from the same bar. */
  again() { const { took } = this.s; if (took?.parts) this.edit((p) => ({ ...p, layers: p.layers.map((l) => (l.id === took.id ? { ...l, parts: l.parts.filter((x) => !took.parts!.includes(x.id)) } : l)) })); else if (took && this.s.piece.layers.some((l) => l.id === took.id)) this.dropLayer(took.id); void this.roll(); }
  /** Another round of a recording made over a loop. */
  round(id: number, to: number) { const l = this.holder(id), x = l?.parts.find((q) => q.id === id), r = l?.song && roundsOf(l.song); if (!x || !r) return; this.setPart(id, { from: Math.max(0, x.from + (to - roundAt(l.song!, r, x.from)) * r.long) }, "round"); }

  /** What was played becomes parts on the layer: added to what is there, or new where there was nothing. */
  private keep() {
    const got = this.player.caught ?? []; this.player.caught = null; this.set({ rec: "off" });
    const l = this.s.piece.layers.find((x) => x.id === this.target); if (!l || !got.length) return;
    const notes = this.neat(got, this.player.spot), { parts, made } = this.pour(l, notes);
    this.edit(this.on(l.id, (q) => ({ ...q, parts })), "", { layer: l.id, part: made?.id ?? parts.find((x) => notes[0].t >= x.at && notes[0].t < x.at + x.len)?.id ?? null, many: [], mix: null, open: true, tab: "notes", say: w(got.length === 1 ? "Recorded {n} note" : "Recorded {n} notes", { n: got.length }) });
    this.player.spot = Math.floor(notes.reduce((m, n) => Math.min(m, n.t), Infinity) / this.bar) * this.bar;
  }
  /** On the beat, unless someone wants it as it was played. */
  private neat(got: readonly Caught[], end: number): Note[] { const snap = this.s.tidy ? STEP : 1; return got.map((c) => (c.sure ? { t: Math.max(0, Math.round(c.t)), d: c.d ?? STEP, p: c.p, v: c.v } : { t: Math.max(0, Math.round(c.t / snap) * snap), d: Math.max(this.s.tidy ? STEP / 2 : 6, Math.round(c.d ?? Math.max(STEP, end - c.t))), p: c.p, v: c.v })); }
  private pour(l: Layer, notes: readonly Note[]): { parts: Part[]; made: Part | null } {
    const B = this.bar; let parts = l.parts.map((x) => ({ ...x, notes: [...x.notes] })); const loose: Note[] = [], put = (x: Part, n: Note) => { const t = (n.t - x.at) % x.loop, i = x.notes.findIndex((o) => o.p === n.p && Math.abs(o.t - t) < STEP / 2), y = { ...n, t, d: Math.min(n.d, x.loop - t) }; if (i >= 0) x.notes[i] = y; else if (x.notes.length < MOST_NOTES) x.notes.push(y); };
    for (const n of notes) { const x = parts.find((q) => n.t >= q.at && n.t < q.at + q.len); if (x) { put(x, n); if (x.link) for (const y of parts) if (y !== x && y.link === x.link) y.notes = x.notes; } else if (n.t < END) loose.push(n); }
    loose.sort((a, b) => a.t - b.t);
    let made: Part | null = null;
    while (loose.length) {
      const a = Math.floor(loose[0].t / B); let b = a + 1; const x = part(a, 1, 1, [], 0, B), ground = { ...l, parts };
      while (loose[0] && loose[0].t < (a + 8) * B && free(ground, a * B, (Math.floor(loose[0].t / B) + 1) * B)) { const n = loose.shift()!; b = Math.max(b, Math.floor(n.t / B) + 1); x.notes.push({ ...n, t: n.t - x.at }); }
      if (!x.notes.length) { loose.shift(); continue; }
      x.len = x.loop = LOOPS.find((n) => n >= b - a)! * B; if (!free(ground, x.at, x.at + x.len)) x.len = (b - a) * B; x.notes = x.notes.slice(0, MOST_NOTES).map((n) => ({ ...n, d: Math.min(n.d, x.loop - n.t) })); parts = [...parts, x]; made ??= x;
    }
    return { parts: parts.sort((a, b) => a.at - b.at), made };
  }

  /* ---------- the water and the strings ---------- */
  setSurf(p: Partial<Surf>) { this.set({ surf: { ...this.s.surf, ...p } }); store.set("surf", JSON.stringify(this.s.surf)); }
  /** What is dragged needs something to be in time with, so the open block goes round. */
  ground() {
    const l = this.layer; if (!l || l.kind === "song" || this.s.playing || !this.s.surf.keep) return;
    if (!this.part) { const B = this.bar; let bar = Math.floor(this.player.spot / B); while (bar < 127 && !free(l, bar * B, (bar + 1) * B)) bar++; this.addPart(l.id, bar); this.set({ tab: "play" }); }
    const x = this.part; if (!x) return; this.set({ loop: true, range: [x.at, x.at + Math.min(x.len, x.loop > this.bar ? x.loop : this.bar * 2)] }); this.player.play(x.at);
  }
  /** What a hand drew becomes notes in the block, and its movement a line of the control it moved. */
  jot(id: number, all: Caught[], strum: boolean, side: "tone" | "room" | "echo" | null, moves: Dot[]) {
    // A finger that stays down for several rounds is still finding the tune. The last round is the one that counts.
    const long = this.s.loop && this.s.range ? this.s.range[1] - this.s.range[0] : Infinity, round = <T extends { t: number }>(x: T[]) => { let sum = 0, i = x.length - 1; for (; i > 0; i--) { const d = x[i].t - x[i - 1].t; sum += d < -STEP ? d + long : Math.max(0, d); if (sum >= long) break; } return i > 0 ? x.slice(i) : x; };
    const l = this.s.piece.layers.find((x) => x.id === id), got = round(all), moved = round(moves); if (!l || !got.length) return;
    let notes = this.neat(got, this.player.tick());
    if (strum) { let from = -99, last = -99, shift = 0; notes = got.map((c) => { if (c.sure) return { t: Math.round(c.t), d: c.d ?? STEP, p: c.p, v: c.v }; if (c.t - last > STEP / 2 || c.t < last) { from = c.t; shift = Math.round(c.t / STEP) * STEP - c.t; } last = c.t; return { t: Math.max(0, Math.round(this.s.tidy ? from + shift + Math.min(STEP, c.t - from) : c.t)), d: Math.round(Math.max(STEP, c.d ?? BEAT * 2)), p: c.p, v: c.v }; }); }
    const { parts, made } = this.pour(l, notes), x = made ?? parts.find((q) => notes[0].t >= q.at && notes[0].t < q.at + q.len); let autos = l.autos;
    if (side && moved.length && x) { const line = autos?.find((a) => a.to === side), rest = side === "tone" ? (l.tone + 1) / 2 : l[side]; if (line || moved.some((d) => Math.abs(d.v - rest) > 0.03)) { const dots = weave(line?.dots ?? [], rest, moved, x); if (dots) autos = line ? autos!.map((a) => (a === line ? { ...a, dots, on: true } : a)) : [...(autos ?? []), { id: uid(), to: side, on: true, dots }]; else this.set({ error: w("This line is full. Take some dots away first.") }); } }
    this.edit(this.on(id, (q) => ({ ...q, parts, autos })), "", { ...(x && { part: x.id }), say: w(got.length === 1 ? "{n} note written" : "{n} notes written", { n: got.length }) });
  }
  /** The drawer beside the layers. Asking for the shelf that is already out puts it away. */
  shelf(show: Shelf | boolean = !this.s.lib) { const rack = typeof show === "string" ? show : this.s.rack, lib = typeof show === "string" ? !(this.s.lib && this.s.rack === show) : show; this.set({ lib, rack }); store.set("lib", lib ? "1" : "0"); }
  /** Opens the water, or the strings, on a layer that can be played. */
  surface(way: Way) {
    const now = this.layer; if (this.s.open && !this.s.mix && this.s.tab === "play" && this.s.way === way && now) { this.set({ way: "keys", tab: "notes" }); return; }
    const l = now && now.kind !== "song" && (way !== "strings" || now.kind === "tone") ? now : this.s.piece.layers.find((x) => x.kind === "tone" && !chordal(x) && !isBass(x)) ?? this.s.piece.layers.find((x) => x.kind === "tone");
    if (l) this.pick(l.id, undefined, "play"); else this.addLayer("tone", way === "strings" ? "nylon" : "flute"); this.set({ way, tab: "play" });
  }
  /** Empties the open block, with the movement that was drawn over it. */
  wipe() {
    const l = this.layer, x = this.part; if (!l || !x) return;
    this.edit((p) => { const q = this.onPart(x.id, (o) => ({ ...o, notes: [] }))(p); return this.on(l.id, (o) => { const autos = o.autos?.map((a) => (["tone", "room", "echo"].includes(a.to) ? { ...a, dots: a.dots.filter((d) => d.t < x.at - 1 || d.t > x.at + x.len + 1) } : a)).filter((a) => a.dots.length > 1 || !["tone", "room", "echo"].includes(a.to)); return { ...o, autos: autos?.length ? autos : undefined }; })(q); }, "", { say: w("The clip is empty. Undo brings it back.") });
  }

  /* ---------- opening the page ---------- */
  /** What someone put aside to sign in comes first, then a link, then what the start page asked for, then what this browser remembers. */
  arrive(): "back" | "link" | "own" | "new" | "ask" | "file" {
    this.past = []; this.future = [];
    const own = decode(store.get("piece") ?? "", 3e6), draft = decode(store.get("draft") ?? "", 3e6), sent = fromLink(location.hash), broken = !sent && location.hash.startsWith("#tape="), ask = store.get("ask"), now = store.get("now");
    if (draft) store.set("draft", ""); if (ask) store.set("ask", "");
    if (sent || broken) history.replaceState(history.state, "", location.pathname);
    const empty = !draft && !sent && ask ? blank() : null, piece = draft ?? sent ?? empty ?? own ?? starter(0), mine = !!own && (now ? now !== "-" : store.get("piece") !== encode(starter(0))), same = !!own && encode(piece) === encode(own);
    if (own) this.ids.set(own, { id: mine && now ? now : newPiece(), keep: mine });
    // Signing in to save doesn't make a second project out of the first.
    if (own && (draft || same)) this.ids.set(piece, { ...this.ids.get(own)!, keep: mine || !!draft }); else if (piece !== own) this.ids.set(piece, { id: newPiece(), keep: !!sent });
    if (own && piece !== own && !same) { this.past.push(own); if (mine) void put({ id: this.ids.get(own)!.id, name: own.name, at: Date.now() - 1, recipe: encode(own) }); }
    this.s = { ...this.s, piece, layer: null, part: null, many: [], mix: null, open: false, undo: this.past.length, redo: 0, range: null, loop: false, error: broken ? w("That link is broken or cut short, so it can't be opened. Ask for it again.") : null, busy: null, say: "", opened: this.s.opened + 1 };
    this.saveNow();
    try { const x = JSON.parse(store.get("surf") ?? "{}") as Partial<Surf>, d = this.s.surf; this.s.surf = { every: [0, 96, 48, 32, 24].includes(x.every!) ? x.every! : d.every, side: (["tone", "loud", "room", "echo"] as const).find((q) => q === x.side) ?? d.side, follow: x.follow !== false, keep: x.keep !== false, chord: 0, strum: (["once", "beat", "folk", "off"] as const).find((q) => q === x.strum) ?? d.strum }; } catch { /* as it comes */ }
    try { const d = JSON.parse(store.get("desk") ?? "{}") as { out?: Record<string, Box>; right?: boolean; spots?: Record<string, Box> }, fine = (o?: Record<string, Box>) => Object.fromEntries((["lib", "notes", "sound", "lines", "ideas", "play", "mixer"] as const).flatMap((x) => { const b = o?.[x]; return b && [b.x, b.y, b.w, b.h].every(Number.isFinite) ? [[x, { x: b.x, y: b.y, w: b.w, h: b.h }]] : []; })); this.spots = fine(d.spots); if (matchMedia("(min-width: 768px) and (min-height: 541px)").matches) { this.s.out = fine(d.out); this.s.keyOnly = false; this.s.loud = true; } this.s.right = !!d.right; } catch { /* as it comes */ }
    const keys = store.get("keys"); this.s.keys = keys === "live" || keys === "logic" ? keys : "fl"; this.s.sargam = store.get("sargam") === "1"; this.s.energy = store.get("energy") === "1";
    this.set({}); this.reopen();
    // Sounds nothing plays any more are let go of, but only when the whole list could be read.
    void all().then((list) => { if (list) void tidy(["hand", ...sounds(list), ...[this.s.piece, ...this.past].flatMap((p) => p.layers.flatMap(filesOf))]); });
    if (empty && ask === "file") void kept("hand").then(async (f) => { if (f) { await gone("hand"); await this.bringAny(f instanceof File ? f : new File([f], w("Your song"))); const l = this.s.piece.layers.find((x) => x.song); if (l && this.s.piece.name === piece.name) this.setName(l.song!.name); } });
    return draft ? "back" : sent ? "link" : empty ? (ask === "file" ? "file" : "ask") : own ? "own" : "new";
  }
}
export const studio = new Studio();
export const useStudio = () => useSyncExternalStore(studio.sub, () => studio.s, () => studio.s);
