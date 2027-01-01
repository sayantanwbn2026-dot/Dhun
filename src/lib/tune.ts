import { useSyncExternalStore } from "react";

/*
  The record in the shop plays. Silent until someone presses it. From then on it
  goes along from page to page, and it behaves like a record: it winds up, it
  winds down, and a hand on it slows it or spins it on.
*/
type Is = "off" | "wait" | "on";
let is: Is = "off", ctx: AudioContext | null = null, level: GainNode | null = null, ear: AnalyserNode | null = null, heard: Uint8Array<ArrayBuffer> | null = null;
let song: AudioBuffer | null = null, disc: AudioBufferSourceNode | null = null, from = 0, since = 0, paused = false, hand = false;
const subs = new Set<() => void>(), tell = (next: Is) => { is = next; subs.forEach((f) => f()); };
export const useTune = () => useSyncExternalStore((f) => { subs.add(f); return () => void subs.delete(f); }, () => is, () => "off" as Is);

const LOUD = 0.5;
function spin() {
  if (!ctx || !song || !level) return;
  const t = ctx.currentTime, d = ctx.createBufferSource();
  d.buffer = song; d.loop = true; d.playbackRate.setValueAtTime(0.25, t); d.playbackRate.exponentialRampToValueAtTime(1, t + 0.5);
  d.connect(level); d.start(t, from); disc = d; since = t;
  level.gain.cancelScheduledValues(t); level.gain.setValueAtTime(0, t); level.gain.linearRampToValueAtTime(LOUD, t + 0.25);
}
function wind() {
  if (!ctx || !disc || !level) return;
  const t = ctx.currentTime, d = disc; disc = null;
  from = song ? (from + t - since) % song.duration : 0;
  d.playbackRate.cancelScheduledValues(t); d.playbackRate.setValueAtTime(1, t); d.playbackRate.exponentialRampToValueAtTime(0.05, t + 0.55);
  level.gain.cancelScheduledValues(t); level.gain.setValueAtTime(level.gain.value, t); level.gain.linearRampToValueAtTime(0, t + 0.55); d.stop(t + 0.6);
}

/** Has to be called from a press: browsers keep sound back until then, and so do we. */
export async function toggleTune() {
  if (is !== "off") return stopTune();
  tell("wait"); paused = false;
  try {
    if (!ctx) { ctx = new AudioContext(); level = ctx.createGain(); level.gain.value = 0; ear = ctx.createAnalyser(); ear.fftSize = 256; ear.smoothingTimeConstant = 0.6; heard = new Uint8Array(ear.frequencyBinCount); level.connect(ear).connect(ctx.destination); }
    await ctx.resume();
    song ??= await (await import("./tuneSong")).play();
    if ((is as Is) !== "wait") return; // pressed again meanwhile
    if (!paused) spin();
    tell("on");
  } catch { tell("off"); }
}
export function stopTune() { if (is === "off") return; wind(); tell("off"); setTimeout(() => { if (is === "off") void ctx?.suspend(); }, 700); }
/** The checkout is quiet. Closing it brings the music back where it was. */
export function hushTune(quiet: boolean) { if (quiet === paused) return; paused = quiet; if (is !== "on") return; if (quiet) wind(); else spin(); }
/** A hand on the record. 1 is its own speed; null lets go. */
export function scratchTune(speed: number | null) {
  if (!ctx || !disc || (speed === null && !hand)) return;
  hand = speed !== null;
  const r = disc.playbackRate, t = ctx.currentTime;
  if (hand) { r.cancelScheduledValues(t); r.setTargetAtTime(Math.min(3, Math.max(0.01, Math.abs(speed!))), t, 0.02); } else { r.cancelScheduledValues(t); r.setTargetAtTime(1, t, 0.12); }
}
/** How hard the kick drum hits right now, 0 to 1, for whatever wants to move with it. */
export function beatTune() {
  if (is !== "on" || !ear || !heard || paused) return 0;
  ear.getByteFrequencyData(heard);
  return Math.max(0, Math.min(1, ((heard[1] + heard[2]) / 510 - 0.45) * 2.2));
}
