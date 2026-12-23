import { useSyncExternalStore } from "react";
import { w } from "@/content/say";
import { letter, listen } from "@/rig/tuner";
import { store } from "@/sideb/store";
import { TOOLS } from "./tunings";

/*
  THE TUNER
  Listens to a microphone or a sound card, finds the string that is played and
  says how far off it is. The sound is only measured. It is never kept or sent.
*/
export type Now = { /** The note to reach, 69 is A4. */ note: number; string: number; cents: number; good: boolean };
type State = { on: "off" | "asking" | "on"; wrong: string; list: { id: string; name: string }[]; id: string; tool: number; set: number; a4: number; now: Now | null; done: boolean[]; plays: number | null };
const plain = (n: string) => n.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)/gi, "").trim();
const GOOD = 4;

class Ear {
  s: State = { on: "off", wrong: "", list: [], id: "", tool: 0, set: 0, a4: 440, now: null, done: [], plays: null };
  /** How far the needle stands from the middle, for the page to draw without waiting. */
  needle = 0; /** A new string starts where it is. The needle doesn't travel there from the last one. */ jump = true; level = 0; private heard = new Set<() => void>(); private ctx: AudioContext | null = null; private stream: MediaStream | null = null; private ears: AnalyserNode[] = []; private src: AudioNode | null = null; private clock = 0; private turn = 0;
  private last: number[] = []; private quiet = 0; private held = 0; private deaf = 0; private tone: { stop: () => void } | null = null;
  sub = (f: () => void) => { this.heard.add(f); return () => { this.heard.delete(f); }; };
  set(p: Partial<State>) { this.s = { ...this.s, ...p }; this.heard.forEach((f) => f()); }
  get notes() { return TOOLS[this.s.tool].tunings[this.s.set][1]; }
  private keep() { const { tool, set, a4, id } = this.s; store.set("tuner", JSON.stringify({ tool: TOOLS[tool].id, set, a4, id })); }

  arrive() {
    try { const k = JSON.parse(store.get("tuner") ?? "{}") as { tool?: string; set?: number; a4?: number; id?: string }, tool = Math.max(0, TOOLS.findIndex((t) => t.id === k.tool)); this.set({ tool, set: TOOLS[tool].tunings[k.set!] ? k.set! : 0, a4: k.a4! >= 415 && k.a4! <= 466 ? Math.round(k.a4!) : 440, id: typeof k.id === "string" ? k.id : "" }); } catch { /* as it comes */ }
    // Someone who allowed it before doesn't have to press anything.
    void navigator.permissions?.query({ name: "microphone" as PermissionName }).then((p) => { if (p.state === "granted") void this.open(); }).catch(() => { /* asks when pressed */ });
    return () => this.leave();
  }
  pick(tool: number, set = 0) { this.last = []; this.set({ tool, set, done: [], now: null }); this.keep(); }
  pitch(a4: number) { this.last = []; this.set({ a4: Math.max(415, Math.min(466, a4)), done: [] }); this.keep(); }
  private wake() { return (this.ctx ??= new AudioContext({ latencyHint: "interactive" })); }

  async open(id = this.s.id) {
    const md = navigator.mediaDevices; if (!md?.getUserMedia) return this.set({ wrong: w("This browser can't listen. Try a current version of Chrome, Edge, Safari or Firefox.") });
    this.close(); const me = ++this.turn, raw = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 } }; this.set({ on: "asking", wrong: "" });
    try {
      let stream: MediaStream; try { stream = await md.getUserMedia({ audio: { ...raw, ...(id && { deviceId: { exact: id } }) } }); } catch (e) { if (!id || !/^(Overconstrained|NotFound)/.test((e as Error).name)) throw e; id = ""; stream = await md.getUserMedia({ audio: raw }); }
      if (me !== this.turn) { stream.getTracks().forEach((t) => t.stop()); return; }
      const ctx = this.wake(), track = stream.getAudioTracks()[0]; void ctx.resume(); this.stream = stream; this.src = ctx.createMediaStreamSource(stream);
      // A guitar in the second socket of a sound card is as good as one in the first.
      const split = ctx.createChannelSplitter(2); this.src.connect(split); this.ears = [0, 1].map((c) => { const a = ctx.createAnalyser(); a.fftSize = 16384; split.connect(a, c); return a; });
      track.onended = () => { this.close(); this.set({ wrong: w("The input stopped. Is it still plugged in?") }); };
      const all = (await md.enumerateDevices().catch(() => [] as MediaDeviceInfo[])).filter((d) => d.kind === "audioinput" && d.deviceId && !/^(default|communications)$/.test(d.deviceId)); if (me !== this.turn) return;
      // The computer's own choice is one of the others under another name.
      const now = track.getSettings(); id = [now.deviceId, all.find((d) => d.groupId && d.groupId === now.groupId)?.deviceId, all.find((d) => d.label && track.label.endsWith(d.label))?.deviceId].find((v) => v && all.some((d) => d.deviceId === v)) ?? all[0]?.deviceId ?? "";
      this.set({ on: "on", list: all.map((d, i) => ({ id: d.deviceId, name: plain(d.label) || w("Input {n}", { n: i + 1 }) })), id }); this.keep();
      this.clock = window.setInterval(() => this.hear(), 60);
    } catch (e) {
      if (me !== this.turn) return; this.close(); const n = (e as Error).name;
      this.set({ wrong: n === "NotAllowedError" ? w("The browser didn't let this page listen. Press the icon beside the address, allow the microphone, then try again. Sound cards count as microphones too.") : n === "NotFoundError" ? w("There's no microphone or sound card connected. Plug one in, then try again.") : n === "NotReadableError" ? w("Another app is using this input. Close it there, then try again.") : w("The input didn't open. Unplug it, plug it in again, then try once more.") });
    }
  }
  private hear() {
    const ctx = this.ctx; if (!ctx || performance.now() < this.deaf) return; const notes = this.notes, a4 = this.s.a4, hz = (m: number) => a4 * 2 ** ((m - 69) / 12);
    let x: Float32Array<ArrayBuffer> | null = null, top = 0; for (const a of this.ears) { const v = new Float32Array(a.fftSize); a.getFloatTimeDomainData(v); let sum = 0; for (let i = v.length - 2048; i < v.length; i++) sum += v[i] * v[i]; const r = Math.sqrt(sum / 2048); if (r > top || !x) { top = r; x = v; } }
    this.level = top; const h = x && listen(x, ctx.sampleRate, notes.length ? hz(Math.min(...notes) - 5) : 40, notes.length ? hz(Math.max(...notes) + 6) : 1500, a4);
    if (!h) { this.held = 0; if (++this.quiet > 22 && this.s.now) { this.last = []; this.set({ now: null }); } return; }
    this.quiet = 0; const p = 69 + 12 * Math.log2(h.f / a4); if (this.last.length && Math.abs(p - this.last[this.last.length - 1]) > 0.6) this.last = [];
    this.last.push(p); if (this.last.length > 5) this.last.shift(); if (this.last.length < 2) return;
    // The middle one of the last few, so one odd reading never moves the needle.
    const mid = [...this.last].sort((a, b) => a - b)[this.last.length >> 1]; let string = -1, note = Math.round(mid);
    if (notes.length) { notes.forEach((n, i) => { if (string < 0 || Math.abs(n - mid) < Math.abs(notes[string] - mid)) string = i; }); note = notes[string]; }
    const cents = (mid - note) * 100, good = Math.abs(cents) <= GOOD; if (this.s.now?.note !== note) this.jump = true; this.needle = Math.max(-50, Math.min(50, cents)); this.held = good ? this.held + 1 : 0;
    const done = string >= 0 && this.held > 7 && !this.s.done[string] ? notes.map((_, i) => i === string || !!this.s.done[i]) : this.s.done, c = Math.round(cents), was = this.s.now;
    if (!was || was.note !== note || was.cents !== c || was.string !== string || done !== this.s.done) this.set({ now: { note, string, cents: c, good }, done });
  }
  /** A plucked string to tune to by ear. The tuner doesn't listen while it sounds. */
  async play(note: number) {
    const ctx = this.wake(); await ctx.resume().catch(() => {}); this.tone?.stop(); const f = this.s.a4 * 2 ** ((note - 69) / 12), t = ctx.currentTime, out = ctx.createGain(), all: OscillatorNode[] = [];
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(0.32, t + 0.008); out.gain.exponentialRampToValueAtTime(0.0008, t + 2.6); out.connect(ctx.destination);
    // Small speakers can't play the lowest strings, so the higher parts of the note carry them.
    const low = Math.min(1, f / 200); [low, 0.6, 0.42, 0.26, 0.16, 0.1, 0.06].forEach((v, i) => { if (f * (i + 1) > 12000) return; const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f * (i + 1); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(v * 0.02, t + 2.6 / (1 + i * 0.5)); o.connect(g).connect(out); o.start(t); o.stop(t + 2.7); all.push(o); });
    const stop = () => { out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(0, ctx.currentTime, 0.015); all.forEach((o) => { try { o.stop(ctx.currentTime + 0.1); } catch { /* over already */ } }); }, me = (this.tone = { stop });
    this.deaf = performance.now() + 2500; this.last = []; this.set({ plays: note, now: null }); setTimeout(() => { if (this.tone === me) { this.tone = null; this.set({ plays: null }); } }, 2500);
  }
  close() { this.turn++; clearInterval(this.clock); this.stream?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); this.src?.disconnect(); this.stream = null; this.src = null; this.ears = []; this.last = []; this.level = 0; if (this.s.on !== "off") this.set({ on: "off", now: null }); }
  leave() { this.close(); this.tone?.stop(); this.tone = null; void this.ctx?.close().catch(() => {}); this.ctx = null; this.set({ wrong: "", plays: null, done: [] }); }
}
export const ear = new Ear();
export const useEar = () => useSyncExternalStore(ear.sub, () => ear.s, () => ear.s);
export { letter };
