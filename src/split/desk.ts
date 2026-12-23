import { useSyncExternalStore } from "react";
import { k, w } from "@/content/say";
import { STEP, blocksOf } from "./engine/blocks";
import player from "./engine/player.js?url&no-inline";
import type { Read } from "./engine/read.worker";
import type { Job, Told } from "./engine/split.worker";
import { pack, wav, type Sound } from "./files";
import { drop, keep, list, open as reopen, type Card } from "./keep";

/** The six parts, in the order they are shown and played. The last is the song without the other five. */
export const PARTS = [["vocals", k("Vocals")], ["drums", k("Drums")], ["bass", k("Bass")], ["guitar", k("Guitar")], ["piano", k("Piano")], ["rest", k("Everything else")]] as const;
export const RATE = 44100;
/** Mixes people reach for. The number says which parts play. */
export const MIXES = [["all", k("Whole song"), [1, 1, 1, 1, 1, 1]], ["karaoke", k("No vocals"), [0, 1, 1, 1, 1, 1]], ["voice", k("Vocals only"), [1, 0, 0, 0, 0, 0]], ["drums", k("No drums"), [1, 0, 1, 1, 1, 1]], ["bass", k("No bass"), [1, 1, 0, 1, 1, 1]], ["guitar", k("No guitar"), [1, 1, 1, 0, 1, 1]]] as const;

export type State = {
  stage: "empty" | "reading" | "open"; share: number; name: string; artist: string; seconds: number; /** Only the first part of a longer song was opened: how long all of it is. */ cut: number;
  /** Pieces that are finished, of how many, and what is still to come first. */ done: number; of: number; net: number | null; gpu: boolean | null; pace: number; fresh: boolean;
  level: number[]; mute: boolean[]; solo: boolean[]; faint: boolean[]; playing: boolean; waits: boolean; loop: { a: number; b: number; on: boolean } | null;
  wrong: string; note: string; busy: number | null; kept: Card[]; drawn: number;
};
const EMPTY: State = { stage: "empty", share: 0, name: "", artist: "", seconds: 0, cut: 0, done: 0, of: 0, net: null, gpu: null, pace: 0, fresh: true, level: [1, 1, 1, 1, 1, 1], mute: Array(6).fill(false), solo: Array(6).fill(false), faint: Array(6).fill(false), playing: false, waits: false, loop: null, wrong: "", note: "", busy: null, kept: [], drawn: 0 };
const small = () => matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 900;
/** How many minutes of a song this device can hold taken apart. A minute needs about 64 MB. */
export const most = () => { const gb = (navigator as { deviceMemory?: number }).deviceMemory ?? 8; return small() || gb < 4 ? 6 : gb < 8 ? 8 : 12; };

class Desk {
  s: State = EMPTY; private heard = new Set<() => void>(); private reader: Worker | null = null; private maker: Worker | null = null; private ctx: AudioContext | null = null; private node: AudioWorkletNode | null = null; private id = 0; private clock = 0;
  sound: (Sound & { loud: number; ready: Int32Array }) | null = null; said: Float64Array | null = null; peaks: Uint8Array[] = []; /** The loudest moment of any part, which the drawings are measured against. */ tallest = 0; private buffers: { mix: SharedArrayBuffer; parts: SharedArrayBuffer[]; ready: SharedArrayBuffer; said: SharedArrayBuffer } | null = null; private key = ""; private wake: { release(): Promise<void> } | null = null;
  sub = (f: () => void) => { this.heard.add(f); return () => { this.heard.delete(f); }; };
  set(x: Partial<State>) { this.s = { ...this.s, ...x }; this.heard.forEach((f) => f()); }

  /** Shared memory only works on a page that arrived as one of its own. When someone came here from another page of the site without a fresh load, load it once more. */
  arrive() {
    if (!self.crossOriginIsolated) { try { if (!sessionStorage.getItem("split.again")) { sessionStorage.setItem("split.again", "1"); location.reload(); return; } } catch { /* goes on below */ } }
    else try { sessionStorage.removeItem("split.again"); } catch { /* nothing kept */ }
    if (!this.able) this.set({ wrong: w("This browser can't split songs. Open this page in a current version of Chrome, Edge, Safari or Firefox.") });
    void list().then((kept) => this.set({ kept }));
  }
  get able() { return typeof SharedArrayBuffer !== "undefined" && !!self.crossOriginIsolated && typeof AudioWorkletNode !== "undefined"; }

  /* ---------- opening ---------- */
  open(file: File) {
    if (!this.able) return;
    this.close(); this.set({ stage: "reading", share: 0, wrong: "", name: file.name.replace(/\.[^.]+$/, "").replace(/[_\p{C}]+/gu, " ").trim().slice(0, 80) || w("Your song") });
    this.worker().postMessage({ do: "get" } satisfies Job);
    void this.wire(); // Asked for now, while the press that chose the file still counts.
    const r = (this.reader = new Worker(new URL("./engine/read.worker.ts", import.meta.url), { type: "module" }));
    const fail = (why: Extract<Read, { is: "wrong" }>["why"]) => { this.shutReader(); this.set({ stage: "empty", wrong: { file: w("That isn't a sound or film file, or it's damaged. MP3, WAV, FLAC, M4A, MP4, MOV and most others work."), silent: w("There's no sound in that file."), kind: w("The sound in that file is of a kind that can't be opened. Save it as MP3 or WAV and try again."), locked: w("That file is locked by the shop it came from, so no program can open it."), empty: w("That song is shorter than half a second."), room: w("This device doesn't have enough free memory for that song. Close other tabs, or try a shorter one."), lost: w("The file reader didn't load. Check your connection and try again.") }[why] }); };
    r.onerror = () => fail("lost");
    r.onmessage = ({ data: m }: MessageEvent<Read>) => {
      if (m.is === "read") this.set({ share: m.share });
      else if (m.is === "wrong") fail(m.why);
      else { this.shutReader(); this.key = `s${Date.now().toString(36)}`; const ready = this.hold(m.mix, m.frames, m.loud); if (!ready) return fail("room"); this.set({ name: m.title.slice(0, 80) || this.s.name, artist: m.artist.slice(0, 80), cut: m.cut, fresh: true }); this.split(0); }
    };
    r.postMessage({ file, most: most() * 60 });
  }
  /** Makes room for the parts of a song and gives them to the player. */
  private hold(mix: SharedArrayBuffer, frames: number, loud: number) {
    const of = blocksOf(frames); let parts: SharedArrayBuffer[];
    try { parts = PARTS.slice(1).map(() => new SharedArrayBuffer(frames * 4)); } catch { return false; }
    const ready = new SharedArrayBuffer(of * 4), said = new SharedArrayBuffer(8 * 12); this.buffers = { mix, parts, ready, said };
    this.sound = { mix: new Int16Array(mix), parts: parts.map((b) => new Int16Array(b)), frames, loud, ready: new Int32Array(ready) }; this.said = new Float64Array(said);
    this.peaks = PARTS.map(() => new Uint8Array(Math.ceil(frames / 2048))); this.tallest = 0;
    this.set({ stage: "open", seconds: frames / RATE, done: 0, of, level: [1, 1, 1, 1, 1, 1], mute: Array(6).fill(false), solo: Array(6).fill(false), faint: Array(6).fill(false), loop: null, playing: false, waits: false, pace: 0 }); this.send(); return true;
  }
  private worker() {
    if (this.maker) return this.maker;
    const m = (this.maker = new Worker(new URL("./engine/split.worker.ts", import.meta.url), { type: "module" }));
    m.onerror = () => { m.terminate(); this.maker = null; this.stuck("run"); };
    m.onmessage = ({ data: t }: MessageEvent<Told>) => {
      if (t.is === "net") this.set({ net: t.share }); else if (t.is === "how") this.set({ net: null, gpu: t.gpu });
      else if (t.is === "wrong") this.stuck(t.why);
      else if (t.id !== this.id) return;
      else if (t.is === "part") { t.peaks.forEach((v, p) => this.peaks[p]?.set(v.subarray(0, this.peaks[p].length - t.first), t.first)); for (const v of t.peaks) for (const x of v) if (x > this.tallest) this.tallest = x; const pace = STEP / RATE / (t.ms / 1000), done = this.s.done + 1; this.set({ net: null, done, drawn: this.s.drawn + 1, pace: this.s.pace ? this.s.pace * 0.7 + pace * 0.3 : pace }); }
      else { m.terminate(); this.maker = null; /* It holds two gigabytes. The next song starts it again from what the browser kept. */ this.weigh(); void this.awake(false); void this.save(); }
    };
    return m;
  }
  private stuck(why: "net" | "room" | "run") { void this.awake(false); this.set({ net: null, wrong: why === "net" ? w("The splitter didn't finish loading. Check your connection, then press Try again.") : why === "room" ? w("This device ran out of memory. Close other tabs and press Try again, or use a shorter song.") : w("Splitting stopped. Press Try again to go on from here.") }); }
  private split(from: number) { const b = this.buffers, s = this.sound; if (!b || !s) return; this.id++; void this.awake(true); this.worker().postMessage({ do: "song", id: this.id, mix: b.mix, parts: b.parts, ready: b.ready, frames: s.frames, loud: s.loud, at: from } satisfies Job); }
  again() { const s = this.sound; this.set({ wrong: "" }); if (!s || this.s.done >= this.s.of) return; s.ready.fill(0); this.set({ done: 0 }); this.maker?.terminate(); this.maker = null; this.split(this.at * RATE); }
  /** The screen stays on while a phone works, or it would stop halfway. */
  private async awake(on: boolean) { try { if (on) this.wake ??= (await (navigator as unknown as { wakeLock?: { request(t: "screen"): Promise<{ release(): Promise<void> }> } }).wakeLock?.request("screen")) ?? null; else { const x = this.wake; this.wake = null; await x?.release(); } } catch { /* it does without */ } }
  /** Marks the parts that hardly play in this song. */
  private weigh() { const sum = this.peaks.map((p) => { let n = 0; for (const v of p) n += v * v; return Math.sqrt(n / Math.max(1, p.length)); }), top = Math.max(...sum); this.set({ faint: sum.map((v) => v < top * 0.06) }); }
  private async save() {
    const s = this.sound, id = this.key; if (!s) return;
    const copy = (x: Int16Array) => { const out: BlobPart[] = []; for (let a = 0; a < x.length; a += 1 << 21) out.push(x.slice(a, a + (1 << 21)) as Int16Array<ArrayBuffer>); return new Blob(out); };
    const ok = await keep({ id, name: this.s.name, artist: this.s.artist, at: Date.now(), frames: s.frames, loud: s.loud, peaks: this.peaks.map((p) => p.slice()), parts: [s.mix, ...s.parts].map(copy) }).catch(() => false);
    const kept = await list(); this.set({ kept, ...(ok || id !== this.key ? {} : { note: w("This browser has no room to keep the split song. Download the parts you need before you leave.") }) });
  }
  async back(id: string) {
    if (!this.able) return; this.close(); this.set({ stage: "reading", share: 0, wrong: "", name: this.s.kept.find((c) => c.id === id)?.name ?? "" }); void this.wire();
    const k = await reopen(id).catch(() => undefined);
    try {
      if (!k) throw new Error("gone"); const load = async (b: Blob) => { const out = new SharedArrayBuffer(k.frames * 4); new Uint8Array(out).set(new Uint8Array(await b.arrayBuffer())); return out; };
      const mix = await load(k.parts[0]); this.key = id; if (!this.hold(mix, k.frames, k.loud)) throw new Error("room");
      for (let i = 0; i < 5; i++) { new Uint8Array(this.buffers!.parts[i]).set(new Uint8Array(await k.parts[i + 1].arrayBuffer())); }
      this.peaks = k.peaks; this.tallest = Math.max(...k.peaks.map((p) => p.reduce((a, v) => Math.max(a, v), 0))); this.sound!.ready.fill(1); this.set({ name: k.name, artist: k.artist, done: this.s.of, fresh: false, cut: 0, drawn: this.s.drawn + 1 }); this.weigh();
    } catch { this.close(); this.set({ wrong: w("That song couldn't be opened again. Split it once more from its file.") }); void drop(id).then(list).then((kept) => this.set({ kept })); }
  }
  async forget(id: string) { await drop(id); this.set({ kept: await list() }); }
  private shutReader() { this.reader?.terminate(); this.reader = null; }
  close() {
    this.shutReader(); this.id++; this.maker?.postMessage({ do: "drop" } satisfies Job); this.node?.port.postMessage({ do: "song" }); void this.awake(false);
    this.sound = this.buffers = this.said = null; this.peaks = []; this.set({ ...EMPTY, kept: this.s.kept, gpu: this.s.gpu, net: this.s.net });
  }
  leave() { this.close(); this.maker?.terminate(); this.maker = null; this.node?.disconnect(); this.node = null; void this.ctx?.close().catch(() => {}); this.ctx = null; this.wiring = null; clearInterval(this.clock); }

  /* ---------- playing ---------- */
  private wiring: Promise<void> | null = null;
  private wire() {
    return (this.wiring ??= (async () => {
      const ctx = (this.ctx = new AudioContext({ sampleRate: RATE, latencyHint: "interactive" })); await ctx.audioWorklet.addModule(player);
      const node = (this.node = new AudioWorkletNode(ctx, "split", { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] })); node.connect(ctx.destination); node.port.onmessage = (e) => { if (e.data === "end") { this.set({ playing: false }); this.seek(0); } }; this.send();
    })().catch((e) => { this.wiring = null; console.warn("[split]", e); this.set({ wrong: w("The sound didn't start. Reload the page and try again.") }); }));
  }
  private send() { const b = this.buffers, s = this.sound; if (!this.node || !b || !s) return; this.node.port.postMessage({ do: "song", ...b, frames: s.frames, loud: s.loud, step: STEP }); this.mix(); }
  /** Where the player is, in seconds. */
  get at() { return this.said ? this.said[0] / RATE : 0; }
  async play(on = !this.s.playing) {
    if (this.s.stage !== "open") return; this.set({ playing: on }); await this.wire(); if (on) await this.ctx?.resume().catch(() => {});
    this.node?.port.postMessage({ do: "play", on }); clearInterval(this.clock);
    if (on) this.clock = window.setInterval(() => { const waits = !!this.said?.[2]; if (waits !== this.s.waits) this.set({ waits }); this.tell(); }, 200); else this.set({ waits: false });
  }
  private told = -1;
  private tell() { if (this.s.done >= this.s.of) return; const k = Math.floor((this.at * RATE) / STEP); if (k !== this.told) { this.told = k; this.maker?.postMessage({ do: "at", at: this.at * RATE } satisfies Job); } }
  seek(sec: number) { const s = this.sound; if (!s) return; const at = Math.max(0, Math.min(s.frames - 1, Math.round(sec * RATE))); if (this.said) this.said[0] = at; this.node?.port.postMessage({ do: "seek", at }); this.tell(); this.set({ drawn: this.s.drawn + 1 }); }
  /** What each part plays at now, with mute and solo counted in. */
  gains() { const { level, mute, solo } = this.s, any = solo.some(Boolean); return level.map((v, i) => ((any ? solo[i] : !mute[i]) ? v : 0)); }
  private mix() { this.node?.port.postMessage({ do: "gain", v: this.gains() }); this.tell(); }
  setLevel(i: number, v: number) { this.set({ level: this.s.level.map((x, n) => (n === i ? v : x)) }); this.mix(); }
  toggle(what: "mute" | "solo", i: number) { this.set({ [what]: this.s[what].map((x, n) => (n === i ? !x : x)) }); this.mix(); }
  pick(on: readonly number[]) { this.set({ mute: on.map((v) => !v), solo: Array(6).fill(false), level: [1, 1, 1, 1, 1, 1] }); this.mix(); }
  setLoop(l: State["loop"]) { this.set({ loop: l }); this.node?.port.postMessage({ do: "loop", on: !!l?.on, a: Math.round((l?.a ?? 0) * RATE), b: Math.round((l?.b ?? 0) * RATE) }); if (l?.on && (this.at < l.a || this.at > l.b)) this.seek(l.a); }

  /* ---------- taking it along ---------- */
  get whole() { return this.s.stage === "open" && this.s.done >= this.s.of; }
  file(i: number) { return wav(this.sound!, PARTS.map((_, n) => (n === i ? 1 : 0))).blob; }
  now() { return wav(this.sound!, this.gains()).blob; }
  /** Every part that plays becomes a track of a new project, all starting on the same beat. */
  async studio() {
    const s = this.sound!, { faint, name } = this.s, HUE = [0, 1, 3, 4, 5, 2]; this.set({ busy: 0 });
    try {
      const [{ study }, { putBack }, { BEAT, BPM, END, clamp, empty, layer, part }, { add, show }] = await Promise.all([import("@/sideb/engine/song"), import("@/sideb/files"), import("@/sideb/model"), import("@/sideb/library")]);
      const b = new AudioBuffer({ numberOfChannels: 2, length: s.frames, sampleRate: RATE }); for (const c of [0, 1]) { const x = b.getChannelData(c); for (let i = 0; i < s.frames; i++) x[i] = s.mix[i * 2 + c] / 32768; }
      const f = await study(b), found = f.bpm && f.bpm >= BPM[0] && f.bpm <= BPM[1] ? f.bpm : null, bpm = Math.round(found ?? 100), own = found && Math.abs(found / bpm - 1) < 0.0015 ? bpm : found, first = f.first / RATE, seconds = s.frames / RATE;
      const len = clamp(Math.floor(((seconds - first) * (own ?? bpm)) / 60), 1, END / BEAT) * BEAT, on = PARTS.map((_, i) => i).filter((i) => !faint[i]), layers = [], stamp = Date.now().toString(36);
      for (const [n, i] of on.entries()) {
        const file = `p${stamp}${i}${Math.floor(Math.random() * 1e6).toString(36)}`; if ((await putBack(file, this.file(i))) === undefined) throw new Error("room");
        layers.push(layer("song", "song", HUE[i], [{ ...part(0, 1), len, from: first }], { room: 0, vol: 0.7, song: { file, name: w(PARTS[i][1]), seconds, bpm: own, first, fit: !!own, voice: true } })); this.set({ busy: (n + 1) / on.length }); await new Promise((ok) => setTimeout(ok));
      }
      show(await add({ ...empty(), name: name.slice(0, 40), bpm, ...(f.key ? { root: f.key.root, minor: f.key.minor } : {}), layers })); location.href = "/studio";
    } catch (e) { console.warn("[split]", e); this.set({ busy: null, note: w("The parts didn't fit in this browser's storage. Download them and add them in the studio instead.") }); }
  }
  async all() { const s = this.sound!, name = this.s.name.replace(/[\\/:*?"<>|]/g, ""); this.set({ busy: 0 }); try { return await pack(PARTS.map(([, n], i) => ({ name: `${name} - ${w(n)}.wav`, make: () => wav(s, PARTS.map((_, q) => (q === i ? 1 : 0))).pieces })), (busy) => this.set({ busy })); } finally { this.set({ busy: null }); } }
}
export const desk = new Desk();
export const useDesk = () => useSyncExternalStore(desk.sub, () => desk.s, () => desk.s);
