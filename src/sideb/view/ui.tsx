import { useEffect, useRef, type CSSProperties, type PointerEvent as Press } from "react";
import { barOf, isTake, noteName, type Layer, type Note, type Part } from "../model";
import { studio } from "../studio";
import { soundOf } from "../files";
import { toneOf } from "../sound/tones";
import { sargam } from "../raga";
import type { IconName } from "./parts";

/* Small shared pieces: colours, icons, buttons, the moving line, and one way to drag. */
export const HUES = ["#f2fb56", "#fca272", "#b9b4cc", "#9b7bff", "#f79b34", "#fcfcfc"];
export const hue = (l: Pick<Layer, "hue">) => ({ "--h": HUES[l.hue] }) as CSSProperties;

export * from "./parts";
/** The picture beside a layer says what kind of thing it is. */
export const iconOf = (l: Pick<Layer, "kind" | "sound" | "song">): IconName => (l.kind === "drums" ? "drums" : l.kind === "song" ? (isTake(l) ? "mic" : "song") : ({ Bass: "bass", Strings: "strings", Synths: "synth", "Winds and voices": "wind" } as Record<string, IconName>)[toneOf(l.sound).group] ?? "keys");
/* ---------- the moving line ---------- */
const frames = new Set<(tick: number) => void>();
let raf = 0;
const turn = () => { raf = requestAnimationFrame(turn); const t = studio.player.tick(); frames.forEach((f) => f(t)); };
/** Runs before every picture while something is on screen that moves with the music. */
export function useFrame(f: (tick: number) => void) {
  const now = useRef(f); now.current = f;
  useEffect(() => {
    const g = (t: number) => now.current(t);
    frames.add(g); if (frames.size === 1) raf = requestAnimationFrame(turn);
    return () => { frames.delete(g); if (!frames.size) cancelAnimationFrame(raf); };
  }, []);
}

/** What a note is called: C, D, E, or Sa, Re, Ga. */
export const named = (p: number) => (studio.s.sargam ? sargam(p, studio.s.piece.root) : noteName(p));

/* ---------- dragging ---------- */
/** How wide the names are that stay put while the bars scroll. */
export const sideOf = (box: HTMLElement) => box.querySelector<HTMLElement>("[data-side]")?.offsetWidth ?? 0;
/** Follows a finger or a mouse in the space of a scrolling box, and rolls the box along at its edges. */
export function follow(e: Press, box: HTMLElement, move: (x: number, y: number) => void, end?: (moved: boolean) => void) {
  const el = e.currentTarget as HTMLElement, id = e.pointerId, x0 = e.clientX, y0 = e.clientY, left = sideOf(box);
  let x = x0, y = y0, moved = false, timer = 0;
  try { el.setPointerCapture(id); } catch { /* it has gone */ }
  const tell = () => { const r = box.getBoundingClientRect(); move(x - r.left + box.scrollLeft, y - r.top + box.scrollTop); };
  const roll = () => { const r = box.getBoundingClientRect(), dx = x > r.right - 28 ? 12 : x < r.left + left + 12 ? -12 : 0; if (dx && moved) { const was = box.scrollLeft; box.scrollLeft += dx; if (box.scrollLeft !== was) tell(); } };
  const go = (m: PointerEvent) => { if (m.pointerId !== id) return; x = m.clientX; y = m.clientY; if (!moved && Math.hypot(x - x0, y - y0) < 4) return; if (!moved) { moved = true; timer = window.setInterval(roll, 30); } tell(); };
  const stop = (m: PointerEvent) => { if (m.pointerId !== id) return; clearInterval(timer); removeEventListener("pointermove", go, true); removeEventListener("pointerup", stop, true); removeEventListener("pointercancel", stop, true); end?.(moved); };
  // On the window: a clip that changes tracks is drawn anew, and the hand must not lose it.
  addEventListener("pointermove", go, true); addEventListener("pointerup", stop, true); addEventListener("pointercancel", stop, true);
}

/* ---------- what a block sounds like, at a glance ---------- */
export function shapeOf(notes: Note[], loop: number, len: number, drums: boolean) {
  if (!notes.length) return "";
  const ps = notes.map((n) => n.p), low = Math.min(...ps), high = Math.max(...ps), rows = drums ? Math.max(10, high + 1) : Math.max(8, high - low + 1), mid = drums ? 0 : low - (rows - (high - low + 1)) / 2, h = 100 / rows;
  let d = "";
  for (let k = 0; k * loop < len; k++) for (const n of notes) { const t = k * loop + n.t; if (t >= len) continue; const w = Math.min(drums ? 15 : Math.max(10, n.d - 4), len - t), y = (drums ? n.p : rows - 1 - (n.p - mid)) * h; d += `M${t} ${y.toFixed(1)}h${w}v${(h * (drums ? 0.72 : 0.86)).toFixed(1)}h${-w}z`; }
  return d;
}
export const Shape = ({ notes, loop, len = loop, drums }: { notes: Note[]; loop: number; len?: number; drums: boolean }) =>
  <svg className="shape" viewBox={`0 0 ${len} 100`} preserveAspectRatio="none" aria-hidden="true"><path d={shapeOf(notes, loop, len, drums)} /></svg>;
/** A stretch of sound, drawn from what will be played. */
export function drawSound(c: HTMLCanvasElement, b: AudioBuffer, from: number, seconds: number, gain: number, color: string, clear = true) {
  const dpr = Math.min(2, devicePixelRatio), w = Math.min(4000, Math.round(c.clientWidth * dpr)), h = Math.round(c.clientHeight * dpr); if (!w || !h) return;
  if (clear) { c.width = w; c.height = h; }
  const x = c.getContext("2d")!, a = b.getChannelData(0), i0 = from * b.sampleRate, span = (seconds * b.sampleRate) / w; x.fillStyle = color;
  for (let i = 0; i < w; i += 2) { let p = 0; const to = i0 + (i + 2) * span, hop = Math.max(1, Math.floor((2 * span) / 40)); for (let j = Math.max(0, Math.floor(i0 + i * span)); j < to; j += hop) { const v = Math.abs(a[j] ?? 0); if (v > p) p = v; } const y = Math.max(dpr, Math.min(1, p * gain) * h); x.fillRect(i, (h - y) / 2, 1.4, y); }
}
/** The song under a block. */
export function drawWave(c: HTMLCanvasElement, l: Layer, from: number, seconds: number, color: string) {
  const s = l.song && soundOf(l.song, studio.s.piece.bpm);
  if (s) drawSound(c, s.buffer, from / s.speed, seconds / s.speed, s.gain * 0.9, color); else { c.width = 1; c.height = 1; }
}
export const secondsOf = (l: Layer, ticks: number) => { const { bpm } = studio.s.piece; return (ticks / 96) * (60 / bpm) * (l.song?.fit && l.song.bpm ? bpm / l.song.bpm : 1); };
export const barAt = (x: Pick<Part, "at">) => Math.floor(x.at / barOf(studio.s.piece)) + 1;

