import { useSyncExternalStore } from "react";
import { Refused, bring, tidy } from "./files";
import { BAR, BEAT, BPM, MOST_BARS, MOST_LAYERS, MOST_NOTES, STEP, barsOf, clamp, free, layer, nextHue, part, rekey, tickSeconds, uid, type Kind, type Layer, type Note, type Part, type Piece } from "./model";
import { Player, type Caught, type Status } from "./player";
import { decode, encode, fromLink } from "./recipe";
import { blank, starter, type Idea } from "./starters";
import { kitOf } from "./sound/drums";
import { toneOf } from "./sound/tones";
import { w } from "@/content/say";

/* Everything the screen shows, everything it can do, and the way back from each of them. */
export type Tab = "notes" | "ideas" | "play" | "sound";
export type State = {
  piece: Piece; layer: number | null; part: number | null; open: boolean; tab: Tab;
  status: Status; playing: boolean; rec: "off" | "count" | "on";
  loop: boolean; range: [number, number] | null; click: boolean;
  snap: number; keyOnly: boolean; loud: boolean; tidy: boolean; octave: number; chords: boolean;
  busy: string | null; error: string | null; say: string; gone: string[]; undo: number; redo: number; changed: number; /** Goes up when another piece is opened. */ opened: number;
};
export const store = {
  get(k: string) { try { return localStorage.getItem(`sideb.${k}`); } catch { return null; } },
  set(k: string, v: string) { try { if (v) localStorage.setItem(`sideb.${k}`, v); else localStorage.removeItem(`sideb.${k}`); } catch { /* this visit only */ } },
};
export const nameOf = (l: Layer) => (l.kind === "drums" ? w(kitOf(l.sound).name) : l.kind === "tone" ? w(toneOf(l.sound).name) : l.song!.name);

class Studio {
  s: State = {
    piece: starter(0), layer: null, part: null, open: false, tab: "notes", status: "off", playing: false, rec: "off", loop: false, range: null, click: false,
    snap: STEP, keyOnly: true, loud: false, tidy: true, octave: 0, chords: false, busy: null, error: null, say: "", gone: [], undo: 0, redo: 0, changed: 0, opened: 0,
  };
  private subs = new Set<() => void>(); private past: Piece[] = []; private future: Piece[] = []; private last = { tag: "", at: 0 };
  player = new Player({
    piece: () => this.s.piece, loop: () => this.loopRange(), click: () => this.s.click, status: (status) => this.set({ status }),
    playing: (playing) => { this.set({ playing }); if (!playing && this.player.caught) this.keep(); }, counted: () => this.set({ rec: this.player.caught ? "on" : "off" }),
  });
  sub = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  set(p: Partial<State>) { this.s = { ...this.s, ...p }; this.subs.forEach((f) => f()); }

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
    this.set({ piece, undo: this.past.length, redo: this.future.length, changed: this.s.changed + 1, ...more });
    const l = this.layer; if (this.s.layer !== null && !l) this.set({ layer: null, part: null, open: false }); else if (l && this.s.part !== null && !l.parts.some((x) => x.id === this.s.part)) this.set({ part: l.parts[0]?.id ?? null });
    this.player.changed(was, piece); this.save();
  }
  undo() { const p = this.past.pop(); if (!p) return; this.future.push(this.s.piece); this.last.tag = ""; this.settle(this.s.piece, p, { say: w("Undone") }); }
  redo() { const p = this.future.pop(); if (!p) return; this.past.push(this.s.piece); this.last.tag = ""; this.settle(this.s.piece, p, { say: w("Done again") }); }
  private timer = 0;
  private save() { clearTimeout(this.timer); this.timer = window.setTimeout(() => store.set("piece", encode(this.s.piece)), 500); }
  saveNow() { clearTimeout(this.timer); store.set("piece", encode(this.s.piece)); }

  get layer() { return this.s.piece.layers.find((l) => l.id === this.s.layer) ?? null; }
  get part() { return this.layer?.parts.find((x) => x.id === this.s.part) ?? null; }
  private on(id: number, f: (l: Layer) => Layer) { return (p: Piece): Piece => ({ ...p, layers: p.layers.map((l) => (l.id === id ? f(l) : l)) }); }
  private onPart(id: number, f: (x: Part, l: Layer) => Part) { return (p: Piece): Piece => ({ ...p, layers: p.layers.map((l) => (l.parts.some((x) => x.id === id) ? { ...l, parts: l.parts.map((x) => (x.id === id ? f(x, l) : x)) } : l)) }); }
  private holder(id: number) { return this.s.piece.layers.find((l) => l.parts.some((x) => x.id === id)) ?? null; }

  /* ---------- the whole piece ---------- */
  setName(name: string) { this.edit((p) => ({ ...p, name: name.slice(0, 40) }), "name"); }
  setBpm(bpm: number) { bpm = Math.round(clamp(bpm, ...BPM)); if (bpm !== this.s.piece.bpm) this.edit((p) => ({ ...p, bpm }), "bpm"); }
  setSwing(swing: number) { this.edit((p) => ({ ...p, swing: clamp(swing, 0.5, 0.66) }), "swing"); }
  /** Moves every tune with it, so the piece stays in tune with itself. */
  setKey(root: number, minor: boolean) { this.edit((p) => ({ ...p, root, minor, layers: p.layers.map((l) => (l.kind !== "tone" ? l : { ...l, parts: l.parts.map((x) => ({ ...x, notes: x.notes.map((n) => ({ ...n, p: rekey(n.p, p, { root, minor }) })) })) })) })); }
  /** Another piece takes this one's place. Undo brings the old one back. */
  open(piece: Piece, say: string) { this.player.stop(); this.player.spot = 0; this.edit(() => piece, "", { layer: null, part: null, open: false, range: null, loop: false, gone: [], error: null, say, opened: this.s.opened + 1 }); this.reopen(); }
  start(i: number | null) { const p = i === null ? blank() : starter(i); this.open(p, w("{name} is open", { name: p.name })); if (i === null) this.pick(p.layers[0].id, p.layers[0].parts[0].id); }

  /* ---------- layers ---------- */
  /** Shows a layer, or one of its parts, in the editor. */
  pick(id: number, partId?: number | null, tab?: Tab) {
    const l = this.s.piece.layers.find((x) => x.id === id); if (!l) return;
    const kept = l.parts.some((x) => x.id === this.s.part) ? this.s.part : l.parts[0]?.id ?? null;
    this.set({ layer: id, part: partId === undefined ? kept : partId, open: true, tab: tab ?? (this.s.layer === id ? this.s.tab : l.kind === "song" && (this.s.tab === "play" || this.s.tab === "ideas") ? "notes" : this.s.tab) });
  }
  close() { this.set({ open: false }); }
  addLayer(kind: Exclude<Kind, "song">, sound: string) {
    const p = this.s.piece;
    if (p.layers.length >= MOST_LAYERS) { this.set({ error: w("A piece holds {most} layers. Delete one first.", { most: MOST_LAYERS }) }); return; }
    const x = part(0, clamp(barsOf(p), 4, 32), kind === "drums" ? 1 : 2), bass = kind === "tone" && toneOf(sound).group === "Bass", l = layer(kind, sound, nextHue(p), [x], { room: kind === "drums" ? 0.06 : bass ? 0 : 0.25, vol: bass || kind === "drums" ? 0.75 : 0.65 });
    this.edit((q) => ({ ...q, layers: [...q.layers, l] }), "", { layer: l.id, part: x.id, open: true, tab: "notes", say: w("{name} added", { name: nameOf(l) }) });
  }
  setLayer(id: number, patch: Partial<Layer>, tag = "") { this.edit(this.on(id, (l) => ({ ...l, ...patch })), tag && `${tag}${id}`); }
  setSong(id: number, patch: Partial<NonNullable<Layer["song"]>>) { this.edit(this.on(id, (l) => ({ ...l, song: { ...l.song!, ...patch } }))); }
  /** Another instrument. The notes move by whole octaves if it can't reach them. */
  setSound(id: number, sound: string) {
    this.edit(this.on(id, (l) => {
      if (l.kind !== "tone") return { ...l, sound };
      const t = toneOf(sound), all = l.parts.flatMap((x) => x.notes.map((n) => n.p)).sort((a, b) => a - b), mid = all[Math.floor(all.length / 2)];
      let up = 0; if (all.length) { while (mid + up < t.low) up += 12; while (mid + up > t.high) up -= 12; }
      return { ...l, sound, parts: up ? l.parts.map((x) => ({ ...x, notes: x.notes.map((n) => ({ ...n, p: clamp(n.p + up, 21, 108) })) })) : l.parts };
    }), `sound${id}`);
  }
  copyLayer(id: number) {
    const l = this.s.piece.layers.find((x) => x.id === id); if (!l) return;
    if (this.s.piece.layers.length >= MOST_LAYERS) { this.set({ error: w("A piece holds {most} layers. Delete one first.", { most: MOST_LAYERS }) }); return; }
    const y: Layer = { ...l, id: uid(), hue: nextHue(this.s.piece), solo: false, parts: l.parts.map((x) => ({ ...x, id: uid(), notes: x.notes.map((n) => ({ ...n })) })) };
    this.edit((p) => ({ ...p, layers: p.layers.flatMap((x) => (x.id === id ? [x, y] : [x])) }), "", { layer: y.id, part: y.parts[0]?.id ?? null, say: w("{name} copied", { name: nameOf(l) }) });
  }
  dropLayer(id: number) { const l = this.s.piece.layers.find((x) => x.id === id); if (l) this.edit((p) => ({ ...p, layers: p.layers.filter((x) => x.id !== id) }), "", { say: w("{name} deleted. Undo brings it back.", { name: nameOf(l) }) }); }
  shiftLayer(id: number, by: number) { this.edit((p) => { const i = p.layers.findIndex((l) => l.id === id), j = i + by; if (i < 0 || j < 0 || j >= p.layers.length) return p; const layers = [...p.layers]; [layers[i], layers[j]] = [layers[j], layers[i]]; return { ...p, layers }; }); }

  /* ---------- parts ---------- */
  addPart(id: number, bar: number) {
    const l = this.s.piece.layers.find((x) => x.id === id); if (!l || l.kind === "song") return;
    let n = 0; while (n < 4 && free(l, (bar + n) * BAR, (bar + n + 1) * BAR)) n++;
    if (!n) return;
    const x = part(bar, n, Math.min(n, l.kind === "drums" ? 1 : n >= 2 ? 2 : 1));
    this.edit(this.on(id, (q) => ({ ...q, parts: [...q.parts, x].sort((a, b) => a.at - b.at) })), "", { layer: id, part: x.id, open: true, tab: "notes", say: w("New block at bar {bar}", { bar: bar + 1 }) });
  }
  dropPart(id = this.s.part) { if (id !== null) this.edit((p) => ({ ...p, layers: p.layers.map((l) => (l.parts.some((x) => x.id === id) ? { ...l, parts: l.parts.filter((x) => x.id !== id) } : l)) }), "", { say: w("Block deleted. Undo brings it back.") }); }
  /** Puts a copy straight after it, or in the next gap that fits. */
  copyPart(id = this.s.part) {
    const l = id === null ? null : this.holder(id), x = l?.parts.find((q) => q.id === id);
    if (!l || !x) return;
    const grid = l.kind === "song" ? BEAT : BAR;
    for (let at = Math.ceil((x.at + x.len) / grid) * grid; at + x.len <= MOST_BARS * BAR; at += grid) if (free(l, at, at + x.len)) {
      const y: Part = { ...x, id: uid(), at, notes: x.notes.map((n) => ({ ...n })) };
      this.edit(this.on(l.id, (q) => ({ ...q, parts: [...q.parts, y].sort((a, b) => a.at - b.at) })), "", { layer: l.id, part: y.id, say: w("Copied to bar {n}", { n: Math.floor(at / BAR) + 1 }) });
      return;
    }
    this.set({ error: w("There's no room left after this block.") });
  }
  /** Moves or stretches a part. Nothing happens where another part is in the way. */
  setPart(id: number, patch: Partial<Pick<Part, "at" | "len" | "from">>, tag = "part") {
    const l = this.holder(id), x = l?.parts.find((q) => q.id === id); if (!l || !x) return false;
    const y = { ...x, ...patch }; if (y.len < BEAT || !free(l, y.at, y.at + y.len, id)) return false;
    if (y.at !== x.at || y.len !== x.len || y.from !== x.from) this.edit((p) => { const q = this.onPart(id, () => y)(p); return { ...q, layers: q.layers.map((o) => (o.id === l.id ? { ...o, parts: [...o.parts].sort((a, b) => a.at - b.at) } : o)) }; }, `${tag}${id}`);
    return true;
  }
  setNotes(id: number, notes: Note[], tag = "") { if (notes.length <= MOST_NOTES) this.edit(this.onPart(id, (x) => ({ ...x, notes })), tag && `${tag}${id}`); else this.set({ error: w("This block is full. Start another one after it.") }); }
  /** A longer pattern starts as copies of what was there. A shorter one keeps its beginning. */
  setLoop(id: number, bars: number) {
    this.edit(this.onPart(id, (x, l) => {
      const loop = bars * BAR; if (loop === x.loop) return x;
      const notes = loop > x.loop ? Array.from({ length: Math.ceil(loop / x.loop) }, (_, k) => x.notes.map((n) => ({ ...n, t: n.t + k * x.loop }))).flat().filter((n) => n.t < loop).slice(0, MOST_NOTES) : x.notes.filter((n) => n.t < loop).map((n) => ({ ...n, d: Math.min(n.d, loop - n.t) }));
      let len = x.len; while (len < loop && free(l, x.at, x.at + len + BAR, x.id)) len += BAR;
      return { ...x, loop, len, notes };
    }));
  }
  useIdea(id: number, idea: Idea) {
    this.edit((p) => this.onPart(id, (x, l) => { const loop = idea.bars * BAR; let len = x.len; while (len < loop && free(l, x.at, x.at + len + BAR, x.id)) len += BAR; return { ...x, loop, len, notes: idea.notes(p) }; })(p), "idea", { say: w("{name} is in this block. Undo brings back what was there.", { name: idea.name }) });
    if (!this.s.playing) { const x = this.part; if (x) this.player.play(x.at); }
  }
  /** Cuts a song in two where the line is. */
  split(id = this.s.part) {
    const l = id === null ? null : this.holder(id), x = l?.parts.find((q) => q.id === id), at = Math.round(this.player.tick() / BEAT) * BEAT;
    if (!l || !x || l.kind !== "song" || at <= x.at || at >= x.at + x.len) { this.set({ error: w("Move the line to a place inside this block first. Then split.") }); return; }
    const p = this.s.piece, k = l.song!.fit && l.song!.bpm ? p.bpm / l.song!.bpm : 1, y: Part = { ...x, id: uid(), at, len: x.at + x.len - at, from: x.from + (at - x.at) * tickSeconds(p.bpm) * k };
    this.edit(this.on(l.id, (q) => ({ ...q, parts: q.parts.flatMap((o) => (o.id === x.id ? [{ ...x, len: at - x.at }, y] : [o])) })), "", { part: y.id, say: w("Split in two") });
  }

  /* ---------- songs from this device ---------- */
  async bringSong(file: File) {
    if (this.s.piece.layers.length >= MOST_LAYERS) return this.set({ error: w("A piece holds {most} layers. Delete one first.", { most: MOST_LAYERS }) });
    const ctx = this.player.wake(); if (!ctx || this.s.busy) return;
    this.set({ busy: w("Opening your song"), error: null });
    try {
      const { song, key } = await bring(ctx, file, (busy) => this.set({ busy })), p = this.s.piece, fresh = !p.layers.some((l) => l.parts.some((x) => x.notes.length || l.song));
      // With nothing written yet the piece takes the song's tempo and key. Otherwise the song keeps to the piece.
      const bpm = fresh && song.bpm && song.bpm >= BPM[0] && song.bpm <= BPM[1] ? Math.round(song.bpm) : p.bpm; song.fit = !!song.bpm;
      const k = song.fit ? bpm / song.bpm! : 1, beats = song.seconds / k / (60 / bpm), len = clamp(Math.floor(beats - (song.first / k) / (60 / bpm)), 1, MOST_BARS * 4) * BEAT, l = layer("song", "song", nextHue(p), [{ ...part(0, 1), len, from: song.first }], { room: 0, vol: 0.7, song });
      this.edit((q) => ({ ...q, bpm, ...(fresh && key ? { root: key.root, minor: key.minor, swing: 0.5 } : {}), layers: [...q.layers, l] }), "", { layer: l.id, part: l.parts[0].id, open: true, tab: "notes", busy: null, say: w("{name} added", { name: song.name }) });
    } catch (e) { this.set({ busy: null, error: e instanceof Refused ? e.message : w("That song didn't open. Try it once more, or try another file.") }); }
  }
  /** Gives a layer its song back when this browser doesn't have it. */
  async giveBack(id: number, file: File) {
    const l = this.s.piece.layers.find((x) => x.id === id), ctx = this.player.wake(); if (!l || !ctx || this.s.busy) return;
    this.set({ busy: w("Opening your song"), error: null });
    try { const { song } = await bring(ctx, file, (busy) => this.set({ busy })), was = l.song!.file; this.edit(this.on(id, (q) => ({ ...q, song: { ...q.song!, file: song.file, name: song.name, seconds: song.seconds } })), "", { busy: null, gone: this.s.gone.filter((g) => g !== was) }); }
    catch (e) { this.set({ busy: null, error: e instanceof Refused ? e.message : w("That song didn't open. Try another file.") }); }
  }
  private reopen() { const p = this.s.piece; if (p.layers.some((l) => l.song)) void this.player.reopen(p).then((gone) => { this.set({ gone, changed: this.s.changed + 1 }); if (this.s.playing) this.player.changed({ ...p, layers: [] }, this.s.piece); }); }

  /* ---------- playing and recording ---------- */
  loopRange(): [number, number] | null { const { loop, range, piece } = this.s; return loop ? range ?? [0, Math.max(1, barsOf(piece)) * BAR] : null; }
  toggle() { if (this.s.playing) this.player.stop(); else this.player.play(); }
  toStart() { const l = this.loopRange(); this.player.seek(l && this.s.range ? l[0] : 0); this.set({}); }
  seek(t: number) { this.player.seek(t); this.set({}); }
  /** Repeats one part on its own ground, for working on it. */
  cycle(id = this.s.part) {
    const x = id === null ? null : this.holder(id)?.parts.find((q) => q.id === id); if (!x) return;
    const range: [number, number] = [x.at, x.at + Math.min(x.len, x.loop > BAR ? x.loop : Math.min(x.len, BAR * 2))], same = this.s.loop && this.s.range?.[0] === range[0] && this.s.range[1] === range[1];
    this.set(same ? { loop: false, range: null } : { loop: true, range }); if (!same) this.player.play(range[0]);
  }
  record() {
    if (this.s.rec !== "off") { this.player.stop(); return; }
    let l = this.layer; if (!l || l.kind === "song") l = this.s.piece.layers.find((x) => x.kind !== "song") ?? null;
    if (!l) { this.set({ error: w("Add drums or an instrument first. Then record.") }); return; }
    this.target = l.id; this.pick(l.id, undefined, "play");
    this.player.arm();
    if (this.s.playing) { this.set({ rec: "on", say: w("Recording") }); return; }
    const loop = this.loopRange(), at = loop ? loop[0] : Math.floor(this.player.spot / BAR) * BAR;
    this.set({ rec: "count", say: w("Recording after four clicks") }); this.player.play(at, true);
  }
  private target = 0;
  /** What was played becomes parts on the layer: added to what is there, or new where there was nothing. */
  private keep() {
    const got = this.player.caught ?? []; this.player.caught = null; this.set({ rec: "off" });
    const l = this.s.piece.layers.find((x) => x.id === this.target); if (!l || !got.length) return;
    const at = this.player.spot, snap = this.s.tidy ? STEP : 1, notes = got.map((c: Caught) => ({ t: Math.max(0, Math.round(c.t / snap) * snap), d: Math.max(this.s.tidy ? STEP / 2 : 6, Math.round(c.d ?? Math.max(STEP, at - c.t))), p: c.p, v: c.v }));
    let parts = l.parts.map((x) => ({ ...x, notes: [...x.notes] })); const loose: Note[] = [], put = (x: Part, n: Note) => { const t = (n.t - x.at) % x.loop, i = x.notes.findIndex((o) => o.p === n.p && Math.abs(o.t - t) < STEP / 2), y = { ...n, t, d: Math.min(n.d, x.loop - t) }; if (i >= 0) x.notes[i] = y; else if (x.notes.length < MOST_NOTES) x.notes.push(y); };
    for (const n of notes) { const x = parts.find((q) => n.t >= q.at && n.t < q.at + q.len); if (x) put(x, n); else if (n.t < MOST_BARS * BAR) loose.push(n); }
    loose.sort((a, b) => a.t - b.t);
    let made: Part | null = null;
    while (loose.length) {
      const a = Math.floor(loose[0].t / BAR); let b = a + 1; const x = part(a, 1), ground = { ...l, parts };
      while (loose[0] && loose[0].t < (a + 8) * BAR && free(ground, a * BAR, (Math.floor(loose[0].t / BAR) + 1) * BAR)) { const n = loose.shift()!; b = Math.max(b, Math.floor(n.t / BAR) + 1); x.notes.push({ ...n, t: n.t - x.at }); }
      if (!x.notes.length) { loose.shift(); continue; }
      x.len = x.loop = (b - a) * BAR; x.notes = x.notes.slice(0, MOST_NOTES).map((n) => ({ ...n, d: Math.min(n.d, x.loop - n.t) })); parts = [...parts, x]; made ??= x;
    }
    parts.sort((a, b) => a.at - b.at);
    this.edit(this.on(l.id, (q) => ({ ...q, parts })), "", { layer: l.id, part: made?.id ?? parts.find((x) => notes[0].t >= x.at && notes[0].t < x.at + x.len)?.id ?? null, open: true, tab: "notes", say: w(got.length === 1 ? "Recorded {n} note" : "Recorded {n} notes", { n: got.length }) });
    this.player.spot = Math.floor(notes.reduce((m, n) => Math.min(m, n.t), Infinity) / BAR) * BAR;
  }

  /* ---------- opening the page ---------- */
  /** What someone put aside to sign in comes first, then a link, then what this browser remembers. */
  arrive(): "back" | "link" | "own" | "new" {
    this.past = []; this.future = [];
    const own = decode(store.get("piece") ?? "", 3e6), draft = decode(store.get("draft") ?? "", 3e6), sent = fromLink(location.hash), broken = !sent && location.hash.startsWith("#tape=");
    if (draft) store.set("draft", "");
    if (sent || broken) history.replaceState(history.state, "", location.pathname);
    const piece = draft ?? sent ?? own;
    if (piece && own && piece !== own) this.past.push(own);
    this.s = { ...this.s, piece: piece ?? starter(0), layer: null, part: null, open: false, undo: this.past.length, redo: 0, range: null, loop: false, error: broken ? w("That link is broken or cut short, so it can't be opened. Ask for it again.") : null, busy: null, say: "", opened: this.s.opened + 1 };
    this.set({}); this.reopen();
    void tidy([this.s.piece, ...(own ? [own] : [])].flatMap((p) => p.layers.flatMap((l) => (l.song ? [l.song.file] : []))));
    return draft ? "back" : sent ? "link" : own ? "own" : "new";
  }
}
export const studio = new Studio();
export const useStudio = () => useSyncExternalStore(studio.sub, () => studio.s, () => studio.s);
