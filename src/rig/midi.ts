import { k } from "@/content/say";
import { KINDS, pedalOf, type Kind } from "./kit";

/*
  FOOT PEDALS
  What a message on the cable means. A pedal is taught by stepping on it once.
  Boards send a number for a patch by themselves, so that works untaught.
*/
export type Job = "next" | "prev" | "up" | "down" | "a" | "b" | "c" | "d" | "tap" | "tuner" | "mute" | "volume" | `on:${Kind}` | `${Kind}:${number}`;
/** cc: a pedal that sends control changes. note: one that sends notes. */
export type Tie = { job: Job; type: "cc" | "note"; ch: number; n: number; /** Stays down after a press, and comes up with the next. */ stays?: boolean };
export type Said = { type: "pc" | "cc" | "note"; ch: number; n: number; v: number } | { type: "clock" } | { type: "start" } | { type: "stop" };
export const JOBS: readonly (readonly [Job, string])[] = [["next", k("Next patch")], ["prev", k("Previous patch")], ["a", k("Patch A of the bank")], ["b", k("Patch B of the bank")], ["c", k("Patch C of the bank")], ["d", k("Patch D of the bank")], ["up", k("Next bank")], ["down", k("Previous bank")], ["tap", k("Tap the tempo")], ["tuner", k("Tuner")], ["mute", k("Mute")], ["volume", k("Volume pedal")]];
/** Those that follow the pedal the whole way, and don't only go on and off. */
export const slides = (job: Job) => job === "volume" || /^[a-z0-9]+:\d+$/.test(job);
export const isJob = (x: unknown): x is Job => typeof x === "string" && (JOBS.some(([j]) => j === x) || (x.startsWith("on:") && KINDS.includes(x.slice(3) as Kind)) || (() => { const [a, b] = x.split(":"); return KINDS.includes(a as Kind) && /^\d$/.test(b ?? "") && !!pedalOf(a as Kind).dials[+b] && !pedalOf(a as Kind).dials[+b].pick; })());

export function read(d: ArrayLike<number>): Said | null {
  const a = d[0], ch = (a & 0x0f) + 1, kind = a & 0xf0;
  if (a === 0xf8) return { type: "clock" }; if (a === 0xfa || a === 0xfb) return { type: "start" }; if (a === 0xfc) return { type: "stop" };
  if (kind === 0xc0) return { type: "pc", ch, n: d[1] & 127, v: 0 }; if (kind === 0xb0) return { type: "cc", ch, n: d[1] & 127, v: d[2] & 127 };
  if (kind === 0x90) return { type: "note", ch, n: d[1] & 127, v: d[2] & 127 }; if (kind === 0x80) return { type: "note", ch, n: d[1] & 127, v: 0 }; return null;
}
/** What to do about one message. A switch answers when it is pressed, not when it comes up again, unless it is one that stays. */
export function meant(m: Said, ties: readonly Tie[], ch: number, held: Map<string, boolean>): { job: Job; v: number }[] {
  if (m.type !== "cc" && m.type !== "note") return []; if (ch && m.ch !== ch) return []; const key = `${m.type}${m.ch}:${m.n}`, was = held.get(key) ?? false, down = m.type === "note" ? m.v > 0 : m.v >= 64; held.set(key, down);
  return ties.filter((t) => t.type === m.type && t.n === m.n && t.ch === m.ch).flatMap((t) => (slides(t.job) ? [{ job: t.job, v: m.v / 127 }] : (down && !was) || (t.stays && !down && was) ? [{ job: t.job, v: 1 }] : []));
}
export const tieName = (t: Tie) => `${t.type === "cc" ? "CC" : k("Note")} ${t.n}`;
export function cleanTies(x: unknown): Tie[] { if (!Array.isArray(x)) return []; const whole = (v: unknown, a: number, b: number) => Number.isInteger(v) && (v as number) >= a && (v as number) <= b; return x.filter((t): t is Tie => !!t && isJob(t.job) && (t.type === "cc" || t.type === "note") && whole(t.ch, 1, 16) && whole(t.n, 0, 127)).slice(0, 64).map(({ job, type, ch, n, stays }) => ({ job, type, ch, n, ...(stays === true && { stays }) })); }

/** The tempo of a band's clock: 24 ticks to a beat. Waits until it is steady. */
export class Clock {
  private t: number[] = []; bpm = 0;
  tick(at: number): number | null { const { t } = this; if (t.length && at - t[t.length - 1] > 250) t.length = 0; t.push(at); if (t.length > 49) t.shift(); if (t.length < 25) return null; const now = 60000 / (((at - t[0]) / (t.length - 1)) * 24); if (now < 30 || now > 300) return null; if (Math.abs(now - this.bpm) < 0.6) return null; this.bpm = now; return Math.round(now); }
}
/** The tempo of someone's foot. */
export class Taps { private t: number[] = []; tap(at: number): number | null { const { t } = this; if (t.length && at - t[t.length - 1] > 2200) t.length = 0; t.push(at); if (t.length > 5) t.shift(); if (t.length < 2) return null; return Math.max(30, Math.min(300, Math.round(60000 / ((at - t[0]) / (t.length - 1))))); } }
