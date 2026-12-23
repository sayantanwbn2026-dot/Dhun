import { w } from "@/content/say";
import engine from "./engine/rig.js?url&no-inline";
import { riff } from "./riff";
import type { Kind } from "./kit";

/*
  IN AND OUT
  The guitar comes in untouched, goes through the engine and straight out. The
  engine lives on the audio clock. This file only opens the doors and passes
  notes to it. Nothing that is played leaves the computer.
*/
export type Device = { id: string; name: string };
export type ForEngine = { order: Kind[]; on: Partial<Record<Kind, boolean>>; knobs: Partial<Record<Kind, number[]>>; level: number };
export type Note = Partial<{ load: ForEngine; turn: [Kind, number[]]; press: [Kind, boolean]; level: number; pedal: number; master: number; gain: number; quiet: boolean; pick: number; riff: Float32Array | null; cab: Float32Array | null; end: true }>;
type Said = { in: [number, number]; out: number; open: boolean; held: number };
export type Doors = { list: Device[]; outs: Device[]; id: string; many: number; name: string };
type Host = { doors: (d: Doors) => void; lost: () => void; back: () => void; howl: () => void; pick: () => number };
/** auto: whichever of the first two is played. both: the two together. */
export const AUTO = -2, BOTH = -1;

const plain = (name: string) => name.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)/gi, "").trim();
/** A laptop's own microphone, and not a socket on a sound card. */
export const isMic = (name: string) => /built-?in|internal|array|macbook|webcam|camera|headset|airpods|iphone|ipad|\bphone\b/i.test(name);
/** Only this page and Side B may listen, and a browser settles that when a page loads. */
const strayed = () => { try { return location.pathname === "/guitar" && !/^\/guitar\/?$/.test(new URL(performance.getEntriesByType("navigation")[0].name).pathname); } catch { return false; } };
export class Trouble extends Error {}

export class Sound {
  ctx: AudioContext | null = null; private node: AudioWorkletNode | null = null; private stream: MediaStream | null = null; private src: MediaStreamAudioSourceNode | null = null; private cut: ChannelSplitterNode | null = null; private ear: AnalyserNode | null = null;
  private turn = 0; private lag = 0; private many = 1; private loud = 0; private mic = false; private id = ""; private seen = [0, 0]; private box = new Float32Array(8192);
  /** What the meters show. It falls slowly. */
  level = { in: 0, out: 0, open: false, held: 0, hot: 0 };
  /** The socket that is heard now. */
  at = 0;
  constructor(private host: Host) {}
  get on() { return !!this.node; }
  /** From the string to the ear, in milliseconds, as far as the browser knows. */
  get late() { const c = this.ctx; return c ? Math.round(((c.baseLatency || 0) + (c.outputLatency || 0) + this.lag) * 1000) : 0; }

  /** quick: 0, 1 or 2, from the shortest delay to the safest. With `play`, the test riff is heard and no input is opened. */
  async open({ id, out, quick, play }: { id: string; out: string; quick: number; play: boolean }, first: Note): Promise<void> {
    if (!play && strayed()) { try { sessionStorage.setItem("rig.on", "1"); } catch { /* it opens on the next press */ } location.reload(); return new Promise(() => {}); }
    this.close(); const me = ++this.turn, md = navigator.mediaDevices, C = window.AudioContext;
    if (!C || !("audioWorklet" in C.prototype) || (!play && !md?.getUserMedia)) throw new Trouble(w("This browser can't do this. Try a current version of Chrome or Edge."));
    const ctx = new C({ latencyHint: [0, 0.02, 0.06][quick] ?? 0 }); this.ctx = ctx; let stream: MediaStream | null = null; const gone = () => { stream?.getTracks().forEach((t) => t.stop()); void ctx.close().catch(() => {}); };
    try {
      const loaded = ctx.audioWorklet.addModule(engine); void loaded.catch(() => {});
      if (!play) {
        const want = { channelCount: { ideal: 8 }, sampleRate: { ideal: ctx.sampleRate }, latency: { ideal: 0 }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } as MediaTrackConstraints;
        try { stream = await md.getUserMedia({ audio: { ...want, ...(id && { deviceId: { exact: id } }) } }); } catch (e) { if (!id || !/^(Overconstrained|NotFound)/.test((e as Error).name)) throw e; id = ""; stream = await md.getUserMedia({ audio: want }); }
      }
      await loaded; if (me !== this.turn) { gone(); return; }
      const node = new AudioWorkletNode(ctx, "rig", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCountMode: "max" }); node.port.onmessage = (e: MessageEvent<Said>) => this.hear(e.data); node.connect(ctx.destination); this.node = node; this.post(first);
      if (stream) {
        const track = stream.getAudioTracks()[0], now = track.getSettings(), lag = (now as { latency?: number }).latency; this.stream = stream; this.lag = lag && lag < 0.5 ? lag : 128 / ctx.sampleRate; this.many = Math.max(1, now.channelCount ?? 1);
        this.src = ctx.createMediaStreamSource(stream); this.src.channelInterpretation = "discrete"; this.src.connect(node); this.cut = ctx.createChannelSplitter(Math.max(2, this.many)); this.src.connect(this.cut); this.ear = ctx.createAnalyser(); this.ear.fftSize = 8192; this.ear.channelCount = 1; this.at = 0; this.wire();
        track.onended = () => { if (this.stream !== stream) return; this.close(); this.host.lost(); }; await this.look(now.deviceId ?? id, plain(track.label));
      } else { this.lag = 0; this.post({ riff: riff(ctx.sampleRate) }); }
      if (me !== this.turn) return; if (out) await this.route(out).catch(() => {}); if (ctx.state !== "running") await Promise.race([ctx.resume(), new Promise((ok) => setTimeout(ok, 1500))]);
      ctx.onstatechange = () => { if (this.ctx === ctx && this.node && ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {}); };
    } catch (e) {
      if (me === this.turn) this.close(); gone(); if (me !== this.turn - 1 && me !== this.turn) return; const n = (e as Error).name;
      throw new Trouble(n === "NotAllowedError" ? w("The browser didn't let this page listen. Press the icon beside the address, allow the microphone, then try again. Sound cards count as microphones too.")
        : n === "NotFoundError" ? w("There's nothing plugged in to play through. Connect your sound card, then try again.")
        : n === "NotReadableError" ? w("Another app is using this input. Close it there, then try again.")
        : n === "NotSupportedError" ? w("Your sound card runs at another speed than this page. Set it to 48 kHz in its own settings, then try again.") : w("The input didn't open. Unplug it, plug it in again, then try once more."));
    }
  }
  close() {
    this.turn++; this.stream?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); const { ctx, node } = this; if (node) { node.port.onmessage = null; this.post({ end: true }); node.disconnect(); } this.src?.disconnect(); this.cut?.disconnect();
    this.stream = this.src = this.cut = this.ear = this.node = this.ctx = null; this.level = { in: 0, out: 0, open: false, held: 0, hot: 0 }; this.loud = 0; this.seen = [0, 0]; if (ctx && ctx.state !== "closed") { ctx.onstatechange = null; void ctx.close().catch(() => {}); }
  }
  post(m: Note) { this.node?.port.postMessage(m); }
  async route(out: string) { const c = this.ctx as (AudioContext & { setSinkId?: (id: string) => Promise<void> }) | null; if (c?.setSinkId) await c.setSinkId(out); }
  get canRoute() { return typeof AudioContext !== "undefined" && "setSinkId" in AudioContext.prototype; }

  /** Which socket the engine and the tuner listen to. */
  wire() {
    const p = this.host.pick(), at = p === AUTO ? this.at : p === BOTH ? 0 : Math.min(p, this.many - 1); if (p !== AUTO) this.at = Math.max(0, at); this.post({ pick: p === BOTH ? -1 : at });
    const { cut, ear } = this; if (cut && ear) { cut.disconnect(); cut.connect(ear, Math.max(0, at)); }
  }
  private hear(m: Said) {
    const l = this.level, a = Math.max(...m.in), now = performance.now(); l.in = Math.max(m.in[this.at] ?? a, l.in * 0.9); l.out = Math.max(m.out, l.out * 0.9); l.open = m.open; l.held = m.held; if (a > 0.985) l.hot = now;
    // Two sockets and one guitar: the one that is played wins.
    if (this.many > 1 && this.host.pick() === AUTO) { this.seen = this.seen.map((v, i) => Math.max(m.in[i], v * 0.995)); const o = 1 - this.at; if (this.at < 2 && this.seen[o] > 0.02 && this.seen[o] > this.seen[this.at] * 6) { this.at = o; this.wire(); } }
    // A laptop's microphone and its speakers only get louder together. A guitar in a socket never does this, so it is left alone.
    if (this.mic) { this.loud = m.out > 0.6 && a > 0.25 ? this.loud + 1 : Math.max(0, this.loud - 2); if (this.loud > 45) { this.loud = 0; this.host.howl(); } }
  }
  /** The last sixth of a second, for the tuner. */
  heard(): Float32Array | null { if (!this.ear) return null; this.ear.getFloatTimeDomainData(this.box as Float32Array<ArrayBuffer>); return this.box; }

  /** Everything that is plugged in, by the name it gives itself. */
  async look(id = this.id, name = "") {
    const all = await navigator.mediaDevices.enumerateDevices().catch(() => [] as MediaDeviceInfo[]);
    const of = (kind: MediaDeviceKind) => { const every = all.filter((d) => d.kind === kind && d.deviceId), real = every.filter((d) => d.deviceId !== "default" && d.deviceId !== "communications"); return (real.length ? real : every).map((d, i) => ({ id: d.deviceId, name: plain(d.label) || w("Input {n}", { n: i + 1 }) })); };
    const list = of("audioinput"), outs = of("audiooutput"); if (!list.some((d) => d.id === id)) { const g = all.find((d) => d.kind === "audioinput" && d.deviceId === id)?.groupId; id = all.find((d) => d.kind === "audioinput" && d.groupId === g && list.some((x) => x.id === d.deviceId))?.deviceId ?? list.find((d) => d.name === name)?.id ?? list[0]?.id ?? id; }
    this.id = id; name = list.find((d) => d.id === id)?.name ?? name; this.mic = isMic(name); this.host.doors({ list: list.length ? list : [{ id, name: name || w("Input {n}", { n: 1 }) }], outs, id, many: this.many, name });
  }
  /** Tells when something is plugged in or pulled out. */
  watch() { const f = () => { if (this.stream) void this.look(); else this.host.back(); }; navigator.mediaDevices?.addEventListener?.("devicechange", f); return () => navigator.mediaDevices?.removeEventListener?.("devicechange", f); }
}
