import { useSyncExternalStore } from "react";
import { w } from "@/content/say";
import tape from "./engine/tape.js?url&no-inline";
import { agree, chirp, lateness, splice, type Gap, type Reel } from "./engine/take";
import { store } from "./store";

/*
  THE INPUT
  Whatever is plugged in: a sound card, a microphone, a mixer. It is only open
  while its panel is, nothing is changed on the way in, and nothing leaves this
  page.
*/
/** auto: what the first two sockets hold. m2: only the third. s2: the third and fourth, left and right. */
export type Socket = "auto" | `m${number}` | `s${number}`;
export type Device = { id: string; name: string };
type InputState = {
  on: "off" | "asking" | "on"; wrong: string; list: Device[]; outs: Device[]; id: string; out: string;
  /** How many sockets it has. */ many: number; socket: Socket; /** Is it heard while it plays? */ hear: boolean; /** The browser's own filters for speaking into a laptop. */ clean: boolean;
  /** How late a recording comes in, in milliseconds, once that has been measured. */ late: number | null; measuring: boolean;
};
type Host = { wake: () => AudioContext | null; /** Lets it be heard with the rest. */ listen: (n: AudioNode) => void; mode: (recording: boolean) => void; /** It was unplugged. */ lost: () => void };
type Beat = { from: number; top: number[]; x: Float32Array[] | null };
type Kept = { id?: string; out?: string; socket?: Socket; clean?: boolean; late?: Record<string, number> };
const TRACE = 320;
const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
/** Names come with codes nobody needs, such as (1235:8211). */
const plain = (name: string) => name.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)/gi, "").trim();

/** Only the studio may listen, and a browser settles that when a page loads. Someone who came here from another page without a load can't yet. */
const strayed = () => { try { return location.pathname === "/studio" && !/^\/studio\/?$/.test(new URL(performance.getEntriesByType("navigation")[0].name).pathname); } catch { return false; } };

export class Input {
  s: InputState = { on: "off", wrong: "", list: [], outs: [], id: "", out: "", many: 1, socket: "auto", hear: false, clean: false, late: null, measuring: false };
  /** The last few seconds, for the picture, and the loudest moment of each side just now. */
  readonly trace = new Float32Array(TRACE); spot = 0; top = [0, 0]; private peak = { v: 0, at: 0 };
  private subs = new Set<() => void>(); private ctx: AudioContext | null = null; private loaded: Promise<void> | null = null; private turn = 0;
  private stream: MediaStream | null = null; private src: MediaStreamAudioSourceNode | null = null; private wires: AudioNode[] = []; private node: AudioWorkletNode | null = null; private ear: GainNode | null = null; private reel: Reel = []; private last = 0; private rolling = false; private howl = 0; private lag = 0.01; private known = false;
  constructor(private host: Host) {}
  sub = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  private set(p: Partial<InputState>) { this.s = { ...this.s, ...p }; this.subs.forEach((f) => f()); }

  /* ---------- what it remembers ---------- */
  private kept(): Kept { try { const k = JSON.parse(store.get("input") ?? "{}") as unknown; return k && typeof k === "object" ? k as Kept : {}; } catch { return {}; } }
  private keep(p: Partial<Kept>) { store.set("input", JSON.stringify({ ...this.kept(), ...p })); }
  private get pair() { return `${this.s.id}|${this.s.out}`; }
  private recall() { const v = this.kept().late?.[this.pair]; this.set({ late: typeof v === "number" && v >= 0 && v < 600 ? v : null }); }

  /* ---------- on and off ---------- */
  /** May it open without a question? Then the panel is ready at once. */
  async ready() { try { return (await navigator.permissions.query({ name: "microphone" as PermissionName })).state === "granted" && !strayed(); } catch { return false; } }
  async open(id?: string): Promise<boolean> {
    const ctx = this.host.wake(), md = navigator.mediaDevices, old = this.kept();
    if (!this.known) { this.known = true; this.s = { ...this.s, id: typeof old.id === "string" ? old.id : "", out: typeof old.out === "string" ? old.out : "", socket: /^(auto|[ms]\d{1,2})$/.test(old.socket ?? "") ? old.socket! : "auto", clean: old.clean === true }; }
    id ??= this.s.id;
    if (!ctx || !md?.getUserMedia || !ctx.audioWorklet) { this.set({ wrong: w("This browser can't record. Try a current version of Chrome, Edge, Safari or Firefox.") }); return false; }
    // So it loads afresh. The piece is kept.
    if (strayed()) { store.set("mic", "1"); location.reload(); return false; }
    this.close(); const me = ++this.turn; this.set({ on: "asking", wrong: "" });
    let stream: MediaStream | null = null;
    try {
      this.host.mode(true);
      const { clean } = this.s;
      try { stream = await md.getUserMedia({ audio: { ...(id && { deviceId: { exact: id } }), channelCount: { ideal: clean ? 1 : 8 }, sampleRate: { ideal: ctx.sampleRate }, echoCancellation: clean, noiseSuppression: clean, autoGainControl: clean } }); }
      // The one from last time isn't plugged in today.
      catch (e) { if (!id || !/^(Overconstrained|NotFound)/.test((e as Error).name)) throw e; id = ""; stream = await md.getUserMedia({ audio: { channelCount: { ideal: clean ? 1 : 8 }, echoCancellation: clean, noiseSuppression: clean, autoGainControl: clean } }); }
      await (this.loaded ??= ctx.audioWorklet.addModule(tape).catch((e) => { this.loaded = null; throw e; }));
      if (me !== this.turn) { stream.getTracks().forEach((t) => t.stop()); return false; }
      const track = stream.getAudioTracks()[0], now = track.getSettings(), lag = (now as { latency?: number }).latency;
      this.ctx = ctx; this.stream = stream; this.lag = lag && lag < 0.3 ? lag : 0.01; this.src = ctx.createMediaStreamSource(stream);
      this.node = new AudioWorkletNode(ctx, "tape", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] }); this.node.port.onmessage = (e: MessageEvent<Beat>) => this.beat(e.data); this.node.connect(ctx.destination);
      this.ear = ctx.createGain(); this.ear.gain.value = 0; this.host.listen(this.ear);
      track.onended = () => { if (stream !== this.stream) return; this.set({ wrong: w("The input stopped. Is it still plugged in?") }); this.host.lost(); };
      await this.look(now.deviceId ?? id, now.groupId); if (me !== this.turn) return false;
      if (!this.s.list.length) this.set({ list: [{ id: this.s.id, name: plain(track.label) || w("Input {n}", { n: 1 }) }] });
      const many = Math.max(1, now.channelCount ?? 1), at = +this.s.socket.slice(1), fits = this.s.socket === "auto" || (this.s.socket[0] === "m" ? at < many && many > 1 : at + 1 < many);
      this.set({ on: "on", many, hear: false, ...(!fits && { socket: "auto" as const }) }); this.wire(); this.recall(); void this.route(this.s.out, false);
      md.addEventListener("devicechange", this.changed); return true;
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop()); if (me !== this.turn) return false; this.close();
      const n = (e as Error).name;
      this.set({ wrong: n === "NotAllowedError" ? w("The browser didn't let this page listen. Press the icon beside the address, allow the microphone, then try again. Sound cards count as microphones too.")
        : n === "NotFoundError" ? w("There's nothing plugged in to record from. Connect your sound card or microphone, then try again.")
        : n === "NotReadableError" ? w("Another app is using this input. Close it there, then try again.")
        : n === "NotSupportedError" && stream ? w("Your sound card runs at another speed than this page. Set it to 48 kHz in its own settings, then try again.") : w("The input didn't open. Unplug it, plug it in again, then try once more.") });
      return false;
    }
  }
  close() {
    this.turn++; navigator.mediaDevices?.removeEventListener?.("devicechange", this.changed);
    this.stream?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); for (const n of [this.src, ...this.wires, this.node, this.ear]) n?.disconnect(); if (this.node) this.node.port.onmessage = null;
    this.stream = this.src = this.node = this.ear = null; this.wires = []; this.reel = []; this.rolling = false; this.trace.fill(0); this.top = [0, 0]; this.peak = { v: 0, at: 0 };
    if (this.s.on !== "off") { this.set({ on: "off", hear: false, measuring: false }); this.host.mode(false); }
  }
  /** The panel is gone, and what it said with it. */
  leave() { this.close(); this.set({ wrong: "" }); }
  private changed = () => { void this.look(this.s.id); };
  /** Everything that is plugged in, by the name it gives itself. */
  private async look(id: string, group?: string) {
    const all = await navigator.mediaDevices.enumerateDevices().catch(() => [] as MediaDeviceInfo[]);
    const of = (kind: MediaDeviceKind) => { const every = all.filter((d) => d.kind === kind && d.deviceId), real = every.filter((d) => d.deviceId !== "default" && d.deviceId !== "communications"); return (real.length ? real : every).map((d, i) => ({ id: d.deviceId, name: plain(d.label) || w("Input {n}", { n: i + 1 }) })); }, list = of("audioinput"), outs = of("audiooutput");
    // The computer's own choice is one of the others under another name.
    if (!list.some((d) => d.id === id)) { const g = group ?? all.find((d) => d.kind === "audioinput" && d.deviceId === id)?.groupId; id = all.find((d) => d.kind === "audioinput" && d.groupId === g && list.some((x) => x.id === d.deviceId))?.deviceId ?? list[0]?.id ?? ""; }
    this.set({ list, outs, id });
  }

  /* ---------- how it is set ---------- */
  pick(id: string) { this.keep({ id }); this.set({ id, socket: "auto" }); this.keep({ socket: "auto" }); void this.open(id); }
  setSocket(socket: Socket) { this.keep({ socket }); this.set({ socket }); this.wire(); }
  setHear(hear: boolean) { this.howl = 0; this.set({ hear }); this.listen(); }
  setClean(clean: boolean) { this.keep({ clean }); this.set({ clean }); void this.open(); }
  /** Which speakers or headphones everything comes out of. */
  get canRoute() { return !!this.ctx && "setSinkId" in this.ctx && this.s.outs.length > 1; }
  async route(out: string, keep = true) {
    const c = this.ctx as (AudioContext & { setSinkId?: (id: string) => Promise<void> }) | null; if (!c?.setSinkId || (!keep && !out)) return;
    try { await c.setSinkId(out); this.set({ out }); if (keep) this.keep({ out }); } catch { this.set({ out: "" }); if (keep) this.set({ wrong: w("That output didn't open. Pick another one.") }); }
    this.recall();
  }
  private listen() { if (this.ear && this.ctx) this.ear.gain.setTargetAtTime(this.s.hear && !this.s.measuring ? 1 : 0, this.ctx.currentTime, 0.01); }
  /** Only the sockets someone picked go on to the tape, and to the ear. */
  private wire() {
    const c = this.ctx, src = this.src, node = this.node, ear = this.ear; if (!c || !src || !node || !ear) return;
    src.disconnect(); for (const n of this.wires) n.disconnect(); this.wires = [];
    const { socket, many } = this.s, out = c.createGain(), i = +socket.slice(1), split = () => { const x = c.createChannelSplitter(Math.max(2, many)); src.connect(x); this.wires.push(x); return x; };
    this.wires.push(out);
    if (socket[0] === "m") split().connect(out, i);
    else if (socket[0] === "s" || many > 2) { const x = split(), j = c.createChannelMerger(2), a = socket === "auto" ? 0 : i; x.connect(j, a, 0); x.connect(j, a + 1, 1); j.connect(out); this.wires.push(j); }
    else src.connect(out);
    out.connect(node);
    // Until it is known what is in both sockets, they are heard in the middle.
    if (socket === "auto") { const mid = c.createGain(); mid.channelCount = 1; mid.channelCountMode = "explicit"; out.connect(mid).connect(ear); this.wires.push(mid); } else out.connect(ear);
  }
  private beat(m: Beat) {
    this.last = m.from + 1024; if (m.x && this.rolling) this.reel.push({ from: m.from, x: m.x });
    const v = Math.max(...m.top), now = performance.now(); this.top = m.top; this.trace[this.spot] = v; this.spot = (this.spot + 1) % TRACE;
    if (v >= this.peak.v || now - this.peak.at > 2500) this.peak = { v, at: now };
    // Sound that goes round between speaker and microphone only gets louder. Better to end it than to let it hurt.
    if (this.s.hear) { this.howl = v > 0.9 ? this.howl + 1 : Math.max(0, this.howl - 2); if (this.howl > 36) { this.setHear(false); this.set({ wrong: w("That was the speakers going back into the microphone. Put on headphones, then turn this on again.") }); } }
  }
  /** How the level is, for someone who has never set one. */
  get level(): "none" | "low" | "good" | "high" { const { v } = this.peak; return v < 0.004 ? "none" : v < 0.05 ? "low" : v < 0.97 ? "good" : "high"; }

  /* ---------- recording ---------- */
  roll() { this.reel = []; this.rolling = true; this.set({ wrong: "" }); this.node?.port.postMessage(true); }
  drop() { this.rolling = false; this.reel = []; this.node?.port.postMessage(false); }
  /** What came in between two moments of the audio clock. It waits for the last of it. */
  async cut(from: number, long: number, gaps: readonly { at: number; by: number }[] = []) {
    const sr = this.ctx?.sampleRate; if (!sr) return null;
    const f = (s: number) => Math.round(s * sr), all: Gap[] = gaps.map((g) => ({ at: f(g.at), by: f(g.by) })), end = f(from) + f(long) + all.reduce((n, g) => n + g.by, 0);
    const until = performance.now() + Math.max(0, end / sr - this.ctx!.currentTime) * 1000 + 2000;
    while (this.last < end && performance.now() < until && this.s.on === "on" && this.ctx?.state === "running" && this.stream?.active) await wait(25);
    const reel = this.reel; this.drop(); return reel.length ? { x: splice(reel, f(from), f(long), all), sr } : null;
  }
  /** The whole way round: out of this page, through the air or a cable, and back in. Measured if someone did, worked out from what the browser says if not. */
  get delay() { const c = this.ctx; return this.s.late !== null ? this.s.late / 1000 : c ? Math.min(0.3, (c.outputLatency || c.baseLatency || 0) + this.lag) : 0; }
  /** Plays six short sweeps, listens for them, and remembers how late they came. */
  async measure() {
    const c = this.ctx, sr = c?.sampleRate; if (!c || !sr || this.s.measuring || this.rolling || this.s.on !== "on") return;
    this.set({ measuring: true, wrong: "" }); this.listen(); this.roll();
    const y = chirp(sr), b = new AudioBuffer({ length: y.length, numberOfChannels: 1, sampleRate: sr }), g = c.createGain(), t0 = c.currentTime + 0.35, GAP = 0.55, N = 6; b.copyToChannel(y, 0); g.gain.value = 0.6; g.connect(c.destination);
    for (let i = 0; i < N; i++) { const s = c.createBufferSource(); s.buffer = b; s.connect(g); s.start(t0 + i * GAP); }
    const got = await this.cut(t0, N * GAP + 0.1); g.disconnect(); if (this.s.on !== "on") return;
    let late: number | null = null;
    if (got) { const [l, r = l] = got.x, mid = l.map((v, i) => (v + r[i]) / 2), all: { at: number; sure: number }[] = []; for (let i = 0; i < N; i++) { all.push(lateness(mid, y, Math.round(i * GAP * sr), Math.round(sr * 0.5))); await wait(0); } const v = agree(all, sr * 0.002); late = v === null ? null : Math.round((v / sr) * 10000) / 10; }
    this.set({ measuring: false }); this.listen();
    if (late === null) { this.set({ wrong: w("The clicks didn't come back in. Turn the sound up, hold your headphones against the microphone, and measure again.") }); return; }
    const old = Object.entries(this.kept().late ?? {}).filter(([k]) => k !== this.pair).slice(-7); this.keep({ late: Object.fromEntries([...old, [this.pair, late]]) }); this.set({ late });
  }
  /** Back to what the browser says. */
  forget() { const { [this.pair]: _, ...rest } = this.kept().late ?? {}; this.keep({ late: rest }); this.set({ late: null }); }
}
export const useInput = (x: Input) => useSyncExternalStore(x.sub, () => x.s, () => x.s);
