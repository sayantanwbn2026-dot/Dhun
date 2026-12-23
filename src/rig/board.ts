import { useSyncExternalStore } from "react";
import { k, w } from "@/content/say";
import { keep } from "./keep";
import { BANK, KINDS, LEVEL, MOST_PATCHES, NAME, blank, clean, dialsOf, pedalOf, ready, realOf, same, slotOf, type Kind, type Patch } from "./kit";
import { Clock, Taps, cleanTies, meant, read, slides, type Job, type Tie } from "./midi";
import { AUTO, Sound, Trouble, isMic, type Device, type ForEngine } from "./sound";

/*
  THE BOARD
  All patches, the one that is played, and everything that can change it: a
  hand, a key or a foot. Changes are kept as they are made. Saving is what
  makes them the patch.
*/
export type Audio = "off" | "asking" | "on";
type S = {
  patches: Patch[]; /** What is played now, with its changes. */ edit: Patch; /** Changes that aren't saved yet, by patch. */ drafts: Record<number, Patch>; sel: Kind | null;
  stage: boolean; tuner: boolean; quiet: boolean; audio: Audio; riff: boolean; wrong: string; say: string; undo: { patch: Patch; at: number } | null;
  list: Device[]; outs: Device[]; id: string; out: string; many: number; pick: number; quick: number; gain: number; master: number; late: number;
  midi: "off" | "asking" | "on" | "none"; ports: string[]; ch: number; numbers: boolean; follow: boolean; clock: number | null; ties: Tie[]; learn: Job | null; /** The last thing a pedal said. */ foot: string;
  /** Where foot pedals have moved a dial to. It isn't part of the patch. */ moved: Record<string, number>; pedal: number; cab: string;
};
const num = (v: unknown, a: number, b: number, def: number) => (typeof v === "number" && v >= a && v <= b ? v : def), text = (v: unknown) => (typeof v === "string" ? v.slice(0, 300) : "");
/** The dial for how loud the guitar comes in: −12 to +36 dB. */
export const inGain = (v: number) => -12 + v * 48, REST = 0.25;
const lin = (dB: number) => 10 ** (dB / 20), outGain = (v: number) => (v <= 0 ? 0 : lin(-40 + v * 40 + (v > 0.8 ? (v - 0.8) * 30 : 0)));
export const outText = (v: number) => (v <= 0 ? k("Off") : `${(20 * Math.log10(outGain(v))).toFixed(1)} dB`.replace("-", "−"));

function first(): S {
  const b = (keep.get("board") ?? {}) as { patches?: unknown[]; drafts?: Record<string, unknown>; now?: unknown }, o = (keep.get("set") ?? {}) as Record<string, unknown>; let id = 0;
  let patches = Array.isArray(b.patches) ? b.patches.slice(0, MOST_PATCHES).flatMap((p) => { const was = (p as Patch)?.id, c = clean(p, Number.isInteger(was) && was > 0 && was < 1e9 ? was : 0); return c ? [c] : []; }) : []; if (!patches.length) patches = ready();
  const used = new Set<number>(); for (const p of patches) { id = Math.max(id, p.id); } for (const p of patches) { if (!p.id || used.has(p.id)) p.id = ++id; used.add(p.id); }
  const drafts: Record<number, Patch> = {}; for (const p of patches) { const d = b.drafts?.[p.id] ? clean(b.drafts[p.id], p.id) : null; if (d && !same(d, p)) drafts[p.id] = d; } const now = patches.find((p) => p.id === b.now) ?? patches[0], edit = drafts[now.id] ?? now;
  return {
    patches, edit, drafts, sel: edit.order.includes("amp") ? "amp" : edit.order[0] ?? null, stage: false, tuner: false, quiet: false, audio: "off", riff: false, wrong: "", say: "", undo: null, list: [], outs: [], id: text(o.id), out: text(o.out), many: 1, pick: num(o.pick, -2, 31, AUTO), quick: num(o.quick, 0, 2, 0), gain: num(o.gain, 0, 1, REST), master: num(o.master, 0, 1, 0.8), late: 0,
    midi: "off", ports: [], ch: num(o.ch, 0, 16, 0), numbers: o.numbers !== false, follow: o.follow !== false, clock: null, ties: cleanTies(o.ties), learn: null, foot: "", moved: {}, pedal: 1, cab: text((keep.get("cab") as { name?: unknown } | null)?.name),
  };
}

class Board {
  s: S = first(); private subs = new Set<() => void>(); private taps = new Taps(); private time = new Clock(); private held = new Map<string, boolean>(); private access: MIDIAccess | null = null; private later = 0; private settle = 0; private clocked = 0; private lost = "";
  sub = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  set(x: Partial<S>) { this.s = { ...this.s, ...x }; this.subs.forEach((f) => f()); }
  sound = new Sound({
    pick: () => this.s.pick, doors: (d) => this.set({ list: d.list, outs: d.outs, id: d.id, many: d.many, ...(this.s.pick >= d.many && { pick: AUTO }) }),
    lost: () => { this.lost = this.s.id; this.set({ audio: "off", wrong: w("The guitar input was unplugged. Plug it in again and it comes back by itself.") }); },
    // It was pulled out and is back: on a stage nobody has a hand free.
    back: () => { if (!this.lost) return; void navigator.mediaDevices.enumerateDevices().then((all) => { if (this.lost && all.some((d) => d.deviceId === this.lost)) { this.lost = ""; void this.start(false); } }); },
    howl: () => this.set({ quiet: true, wrong: w("That was the speakers going back into the microphone. Put on headphones, then turn the sound on again.") }),
  });
  private remember() { clearTimeout(this.later); this.later = window.setTimeout(this.saveNow, 250); }
  saveNow = () => { clearTimeout(this.later); const { patches, drafts, edit } = this.s; if (!keep.set("board", { v: 1, patches, drafts, now: edit.id })) this.set({ wrong: w("This browser has no room left to keep your patches. Export them to a file.") }); };
  /** Settings of this computer. They aren't part of any patch. */
  option(x: Partial<Pick<S, "pick" | "quick" | "gain" | "master" | "ch" | "numbers" | "follow" | "ties" | "out" | "id">>) {
    this.set(x); const { id, out, pick, quick, gain, master, ch, numbers, follow, ties } = this.s; keep.set("set", { id, out, pick, quick, gain, master, ch, numbers, follow, ties });
    if ("gain" in x) this.sound.post({ gain: lin(inGain(gain)) }); if ("master" in x) this.sound.post({ master: outGain(master) }); if ("pick" in x) this.sound.wire(); if ("follow" in x && !follow) { this.set({ clock: null }); this.echo(); }
    if ("out" in x) void this.sound.route(out).catch(() => { this.set({ out: "", wrong: w("That output didn't open. Pick another one.") }); }); if (("quick" in x || "id" in x) && this.s.audio === "on" && !this.s.riff) void this.start(false);
  }

  /* ---------- sound ---------- */
  get bpm() { return (this.s.follow && this.s.clock) || this.s.edit.bpm; }
  private dials(kind: Kind) { const v = dialsOf(this.s.edit, kind); return v.map((x, i) => this.s.moved[`${kind}:${i}`] ?? x); }
  private whole(): ForEngine { const p = this.s.edit; return { order: p.order, on: Object.fromEntries(p.on.map((q) => [q, true])), knobs: Object.fromEntries(p.order.map((q) => [q, realOf(q, this.dials(q), this.bpm)])), level: lin(p.level) }; }
  private send() { this.sound.post({ load: this.whole() }); }
  private echo() { if (this.s.edit.order.includes("delay")) this.sound.post({ turn: ["delay", realOf("delay", this.dials("delay"), this.bpm)] }); }
  /** With `play`, the test riff takes the place of the guitar. */
  async start(play: boolean) {
    const { id, out, quick, gain, master, quiet, pedal } = this.s; this.set({ audio: "asking", wrong: "", riff: play }); this.lost = "";
    try {
      await this.sound.open({ id, out, quick, play }, { load: this.whole(), gain: play ? 1 : lin(inGain(gain)), master: outGain(master), quiet, pedal, cab: this.cab() });
      if (!this.sound.on) return; const name = this.s.list.find((d) => d.id === this.s.id)?.name ?? ""; this.set({ audio: "on", late: this.sound.late }); setTimeout(() => { if (this.sound.on) this.set({ late: this.sound.late }); }, 1200);
      if (!play && isMic(name) && !keep.get("heard")) { this.hush(true); this.set({ wrong: w("This is the computer's own microphone, so it is muted for now. Put on headphones, then press Mute to hear yourself.") }); } else if (!play) keep.set("heard", true);
    } catch (e) { this.set({ audio: "off", riff: false, wrong: e instanceof Trouble ? e.message : w("The input didn't open. Unplug it, plug it in again, then try once more.") }); }
  }
  stop() { this.lost = ""; this.sound.close(); this.set({ audio: "off", riff: false }); }
  hush(quiet = !this.s.quiet) { this.sound.post({ quiet }); this.set({ quiet }); if (!quiet) { this.set({ wrong: "" }); if (this.s.audio === "on" && !this.s.riff) keep.set("heard", true); } }
  tune(tuner = !this.s.tuner) { this.set({ tuner }); this.hush(tuner); }

  /* ---------- the patch ---------- */
  get at() { return Math.max(0, this.s.patches.findIndex((p) => p.id === this.s.edit.id)); }
  get saved() { return this.s.patches[this.at]; }
  get changed() { return !same(this.s.edit, this.saved); }
  /** Changes on stage last until the next patch. Changes made while editing wait to be saved. */
  private write(edit: Patch) { this.set({ edit }); if (!this.s.stage) { const drafts = { ...this.s.drafts }; if (same(edit, this.saved)) delete drafts[edit.id]; else drafts[edit.id] = edit; this.set({ drafts }); this.remember(); } }
  go(i: number) { const p = this.s.patches[i]; if (!p || (p.id === this.s.edit.id && !this.s.stage)) return; const edit = this.s.drafts[p.id] ?? p; this.set({ edit, moved: {}, sel: this.s.sel && edit.order.includes(this.s.sel) ? this.s.sel : edit.order.includes("amp") ? "amp" : edit.order[0] ?? null, say: w("Patch {slot}, {name}", { slot: slotOf(i), name: p.name }) }); this.send(); this.remember(); }
  step(d: number) { const n = this.s.patches.length; this.go((this.at + d + n) % n); }
  bank(d: number) { const n = this.s.patches.length, banks = Math.ceil(n / BANK), b = (Math.floor(this.at / BANK) + d + banks) % banks; this.go(Math.min(n - 1, b * BANK + (this.at % BANK))); }
  letter(i: number) { this.go(Math.floor(this.at / BANK) * BANK + i); }
  turn(kind: Kind, i: number, v: number) { const p = this.s.edit, all = dialsOf(p, kind); if (all[i] === v && !(`${kind}:${i}` in this.s.moved)) return; all[i] = v; const moved = { ...this.s.moved }; delete moved[`${kind}:${i}`]; this.set({ moved }); this.write({ ...p, knobs: { ...p.knobs, [kind]: all } }); this.sound.post({ turn: [kind, realOf(kind, this.dials(kind), this.bpm)] }); }
  press(kind: Kind) { const p = this.s.edit; if (!p.order.includes(kind)) return; const on = !p.on.includes(kind); this.write({ ...p, on: on ? [...p.on, kind] : p.on.filter((q) => q !== kind) }); this.sound.post({ press: [kind, on] }); }
  add(kind: Kind) { const p = this.s.edit; if (p.order.includes(kind)) return; const i = p.order.findIndex((q) => KINDS.indexOf(q) > KINDS.indexOf(kind)), order = [...p.order]; order.splice(i < 0 ? order.length : i, 0, kind); this.write({ ...p, order, on: [...p.on, kind] }); this.set({ sel: kind }); this.send(); }
  take(kind: Kind) { const p = this.s.edit, i = p.order.indexOf(kind), order = p.order.filter((q) => q !== kind); this.write({ ...p, order, on: p.on.filter((q) => q !== kind) }); this.set({ sel: order[Math.min(i, order.length - 1)] ?? null }); this.send(); }
  move(kind: Kind, to: number) { const p = this.s.edit, order = p.order.filter((q) => q !== kind); order.splice(Math.max(0, Math.min(order.length, to)), 0, kind); if (order.join() === p.order.join()) return; this.write({ ...p, order }); this.send(); }
  level(v: number) { const level = Math.round((LEVEL[0] + v * (LEVEL[1] - LEVEL[0])) * 10) / 10; this.write({ ...this.s.edit, level }); this.sound.post({ level: lin(level) }); }
  name(v: string) { this.write({ ...this.s.edit, name: [...v].slice(0, NAME).join("") }); }
  tempo(bpm: number) { this.write({ ...this.s.edit, bpm: Math.round(Math.max(30, Math.min(300, bpm))) }); this.echo(); }
  tap(at = performance.now()) { const b = this.taps.tap(at); if (b && !(this.s.follow && this.s.clock)) this.tempo(b); }

  private lists(patches: Patch[], x: Partial<S> = {}) { const ids = new Set(patches.map((p) => p.id)); this.set({ patches, drafts: Object.fromEntries(Object.entries(this.s.drafts).filter(([id]) => ids.has(+id))), ...x }); this.remember(); }
  private get fresh() { return Math.max(0, ...this.s.patches.map((p) => p.id)) + 1; }
  private room(n = 1) { if (this.s.patches.length + n <= MOST_PATCHES) return true; this.set({ wrong: w("There is room for {n} patches. Delete one first.", { n: MOST_PATCHES }) }); return false; }
  save() { const { edit } = this.s, named = edit.name.trim() ? edit : { ...edit, name: this.saved.name || w("New patch") }, drafts = { ...this.s.drafts }; delete drafts[edit.id]; this.set({ edit: named }); this.lists(this.s.patches.map((p) => (p.id === edit.id ? named : p)), { drafts, say: w("Saved") }); }
  revert() { const { edit } = this.s, drafts = { ...this.s.drafts }; delete drafts[edit.id]; const p = this.saved; this.set({ edit: p, drafts, moved: {}, sel: this.s.sel && p.order.includes(this.s.sel) ? this.s.sel : p.order[0] ?? null }); this.send(); this.remember(); }
  /** The sound as it is now, as a patch of its own. The one it came from stays as it was saved. */
  copy(i = this.at) { if (!this.room()) return; const own = i === this.at, from = own ? this.s.edit : this.s.patches[i], p: Patch = { ...structuredClone(from), id: this.fresh, name: [...w("{name} 2", { name: from.name })].slice(0, NAME).join("") }, all = [...this.s.patches], drafts = { ...this.s.drafts }; if (own) delete drafts[from.id]; all.splice(i + 1, 0, p); this.lists(all, { drafts }); this.go(i + 1); }
  create() { if (!this.room()) return; const p = blank(this.fresh, w("New patch")); this.lists([...this.s.patches, p]); this.go(this.s.patches.length - 1); }
  remove(i: number) { const { patches } = this.s, p = patches[i]; if (!p || patches.length < 2) return; const all = patches.filter((q) => q !== p), own = p.id === this.s.edit.id; if (own) this.go(i ? i - 1 : 1); this.lists(all, { undo: { patch: p, at: i } }); }
  restore() { const u = this.s.undo; if (!u) return; const all = [...this.s.patches]; all.splice(u.at, 0, u.patch); this.lists(all, { undo: null }); this.go(all.indexOf(u.patch)); }
  shift(from: number, to: number) { const all = [...this.s.patches], [p] = all.splice(from, 1); all.splice(to, 0, p); this.lists(all); }
  /** Patches from a file go after the ones that are here. */
  async bring(f: File) {
    let list: Patch[] = []; try { if (f.size > 2e6) throw 0; const x = JSON.parse(await f.text()) as { patches?: unknown }; let id = this.fresh; list = (Array.isArray(x?.patches) ? x.patches : []).slice(0, MOST_PATCHES).flatMap((p) => { const c = clean(p, id); if (!c || !c.order.length) return []; id++; return [{ ...c, name: c.name || w("New patch") }]; }); } catch { /* said below */ }
    if (!list.length) return this.set({ wrong: w("There are no patches in that file.") }); if (!this.room(list.length)) return; const at = this.s.patches.length; this.lists([...this.s.patches, ...list]); this.go(at);
  }
  file(only?: number) { const { patches } = this.s, some = only === undefined ? patches : [only === this.at ? this.s.edit : patches[only]]; return new Blob([JSON.stringify({ dhun: "guitar", v: 1, patches: some.map(({ id: _, ...p }) => p) }, null, 1)], { type: "application/json" }); }

  /* ---------- a speaker of your own ---------- */
  private cab(): Float32Array | null {
    const c = keep.get("cab") as { sr?: number; x?: string } | null, to = this.sound.ctx?.sampleRate ?? 48000; if (!c?.x || !c.sr) return null; try { const b = Uint8Array.from(atob(c.x), (q) => q.charCodeAt(0)), a = new Int16Array(b.buffer, 0, b.length >> 1), r = c.sr / to, n = Math.min(1024, Math.floor(a.length / r)), x = new Float32Array(n); let e = 0; for (let i = 0; i < n; i++) { const p = i * r, j = Math.floor(p), v = a[j] + ((a[j + 1] ?? 0) - a[j]) * (p - j); x[i] = v; e += v * v; } const g = 0.62 / Math.sqrt(e || 1); return x.map((v) => v * g); } catch { return null; }
  }
  async speaker(f: File) {
    try { if (f.size > 3e7) throw 0; const c = new OfflineAudioContext(1, 1, 48000), b = await c.decodeAudioData(await f.arrayBuffer()); if (b.duration > 12) return this.set({ wrong: w("That is a whole recording. A speaker file is a very short one, often called an IR.") }); const d = b.getChannelData(0); let top = 0; for (const v of d) top = Math.max(top, Math.abs(v)); if (!top) throw 0; const from = Math.max(0, d.findIndex((v) => Math.abs(v) > top * 0.02) - 2), x = Int16Array.from(d.subarray(from, from + 1100), (v) => Math.round((v / top) * 32000)); let s = ""; for (const q of new Uint8Array(x.buffer)) s += String.fromCharCode(q);
      if (!keep.set("cab", { name: f.name.replace(/\.[^.]*$/, "").slice(0, 60), sr: 48000, x: btoa(s) })) throw 0; this.set({ cab: f.name.replace(/\.[^.]*$/, "").slice(0, 60) }); this.sound.post({ cab: this.cab() }); this.turn("cab", 0, 5);
    } catch { this.set({ wrong: w("That file didn't open as a speaker. Use a WAV file.") }); }
  }

  /* ---------- the foot ---------- */
  do(job: Job, v = 1) {
    if (job.startsWith("on:")) return this.press(job.slice(3) as Kind); if (slides(job)) { if (job === "volume") { this.set({ pedal: v }); this.sound.post({ pedal: v ** 1.6 }); return; } const kind = job.split(":")[0] as Kind; if (!this.s.edit.order.includes(kind)) return; this.set({ moved: { ...this.s.moved, [job]: v } }); this.sound.post({ turn: [kind, realOf(kind, this.dials(kind), this.bpm)] }); return; }
    const i = "abcd".indexOf(job); if (job.length === 1 && i >= 0) return this.letter(i); if (job === "next") this.step(1); else if (job === "prev") this.step(-1); else if (job === "up") this.bank(1); else if (job === "down") this.bank(-1); else if (job === "tap") this.tap(); else if (job === "tuner") this.tune(); else if (job === "mute") this.hush();
  }
  learn(job: Job | null) { clearTimeout(this.settle); this.set({ learn: job }); if (job && this.s.midi !== "on") void this.plug(); }
  forget(job: Job) { this.option({ ties: this.s.ties.filter((t) => t.job !== job) }); }
  /** Any message from any pedal. */
  midi(d: ArrayLike<number>, at: number) {
    const m = read(d); if (!m) return; if (m.type === "start" || m.type === "stop") return; if (m.type === "clock") { this.clocked = at; if (this.s.follow) { const b = this.time.tick(at); if (b) { this.set({ clock: b }); this.echo(); } } return; }
    const { ch, learn } = this.s, name = m.type === "pc" ? w("Patch number {n}", { n: m.n + 1 }) : m.type === "cc" ? `CC ${m.n}` : w("Note {n}", { n: m.n }); this.set({ foot: name }); if (ch && m.ch !== ch) return;
    if (learn && m.type !== "pc") {
      if (m.type === "note" && (slides(learn) || !m.v)) return; if (!slides(learn) && m.v < 64) return; const tie: Tie = { job: learn, type: m.type, ch: m.ch, n: m.n }, rest = this.s.ties.filter((t) => t.job !== learn && !(t.type === m.type && t.n === m.n && t.ch === m.ch)); this.held.set(`${m.type}${m.ch}:${m.n}`, true); this.option({ ties: [...rest, tie] }); this.set({ learn: null });
      // A switch that springs back says so when the foot lifts. One that doesn't stays down.
      if (!slides(learn) && m.type === "cc") { clearTimeout(this.settle); this.settle = window.setTimeout(() => { if (this.held.get(`cc${m.ch}:${m.n}`)) this.option({ ties: this.s.ties.map((t) => (t.job === learn ? { ...t, stays: true } : t)) }); }, 1500); } return;
    }
    if (m.type === "pc") { if (this.s.numbers) { if (m.n < this.s.patches.length) this.go(m.n); else this.set({ say: w("There is no patch {n}", { n: m.n + 1 }) }); } return; }
    for (const x of meant(m, this.s.ties, ch, this.held)) this.do(x.job, x.v);
  }
  async plug() {
    if (this.s.midi === "on" || this.s.midi === "asking") return; if (!navigator.requestMIDIAccess) return this.set({ midi: "none", learn: null }); this.set({ midi: "asking" });
    try { const a = await navigator.requestMIDIAccess({ sysex: false }); this.access = a; keep.set("midi", true); const all = () => { const ports: string[] = []; a.inputs.forEach((i) => { if (i.state === "disconnected") return; i.onmidimessage = (e) => { if (e.data) this.midi(e.data, e.timeStamp); }; ports.push(i.name || w("Foot pedal")); }); this.set({ ports }); }; a.onstatechange = all; all(); this.set({ midi: "on" }); }
    catch { this.set({ midi: "off", learn: null, wrong: w("The browser didn't let this page use MIDI. Press the icon beside the address, allow MIDI, then try again.") }); }
  }

  /** The page is open. */
  arrive() {
    const off = this.sound.watch(), clock = setInterval(() => { if (this.s.clock && performance.now() - this.clocked > 2000) { this.set({ clock: null }); this.echo(); } }, 1000); addEventListener("pagehide", this.saveNow); if (keep.get("midi")) void navigator.permissions?.query({ name: "midi" as PermissionName }).then((p) => { if (p.state === "granted") void this.plug(); }).catch(() => {});
    let again = false; try { again = !!sessionStorage.getItem("rig.on"); sessionStorage.removeItem("rig.on"); } catch { /* nothing to go on with */ } if (again) void this.start(false);
    return () => { off(); clearInterval(clock); removeEventListener("pagehide", this.saveNow); this.saveNow(); this.stop(); this.access?.inputs.forEach((i) => { i.onmidimessage = null; }); this.access = null; this.set({ midi: "off", stage: false, tuner: false, quiet: false }); };
  }
  /** What a job is called, wherever it is shown. */
  jobName(job: Job) { if (job.startsWith("on:")) return w("{pedal} on and off", { pedal: w(pedalOf(job.slice(3) as Kind).name) }); const [a, b] = job.split(":"); return b === undefined ? "" : `${w(pedalOf(a as Kind).name)}: ${w(pedalOf(a as Kind).dials[+b].name)}`; }
}
export const board = new Board();
export const useBoard = () => useSyncExternalStore(board.sub, () => board.s, () => board.s);
