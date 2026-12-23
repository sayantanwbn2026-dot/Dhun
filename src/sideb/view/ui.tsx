import { useEffect, useRef, useSyncExternalStore, type ButtonHTMLAttributes, type CSSProperties, type PointerEvent as Press, type ReactNode } from "react";
import { BAR, type Layer, type Note, type Part } from "../model";
import { studio } from "../studio";
import { soundOf } from "../files";

/* Small shared pieces: colours, icons, buttons, the moving line, and one way to drag. */
export const HUES = ["#f2fb56", "#fca272", "#b9b4cc", "#9b7bff", "#f79b34", "#fcfcfc"];
export const hue = (l: Pick<Layer, "hue">) => ({ "--h": HUES[l.hue] }) as CSSProperties;

export const PHONE = "(max-width: 767px), (max-height: 540px)";
const watch = (f: () => void) => { const m = matchMedia(PHONE); m.addEventListener("change", f); return () => m.removeEventListener("change", f); };
export const usePhone = () => useSyncExternalStore(watch, () => matchMedia(PHONE).matches, () => false);

const PATHS = {
  start: "M5 4v12M16 4.5 7.5 10l8.5 5.5z", play: "M6 3.5 17 10 6 16.5z", stop: "M5 5h10v10H5z", rec: "M10 4.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11z",
  loop: "M4 9V7.5A2.5 2.5 0 0 1 6.5 5H15m-3-3 3 3-3 3M16 11v1.5a2.5 2.5 0 0 1-2.5 2.5H5m3 3-3-3 3-3", click: "M7 3.5h6l3 13H4zM10 13l5-8", undo: "M7 4 3.5 7.5 7 11M4 7.5h7.5a4 4 0 0 1 0 8H8", redo: "m13 4 3.5 3.5L13 11m3-3.5H8.5a4 4 0 0 0 0 8H12",
  add: "M10 4v12M4 10h12", less: "M4 10h12", copy: "M7.5 7.5h8.5v8.5H7.5zM12.5 7V4H4v8.5h3", bin: "M4 6h12M8 6V4h4v2M5.5 6l.8 10h7.4l.8-10", close: "m5 5 10 10M15 5 5 15", down: "m5 8 5 5 5-5", back: "m12 5-5 5 5 5",
  loud: "M4 16v-4M8 16V7M12 16v-6M16 16V4", chord: "M4 5h12M4 10h12M4 15h12", keyed: "M8 14.5V4.5L15.5 3v10M8 14.5a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0zM15.5 13a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0z", tidy: "M4.5 3.5v6.5a5.5 5.5 0 0 0 11 0V3.5H12V10a2 2 0 0 1-4 0V3.5zM4.5 6.5H8M12 6.5h3.5", split: "M10 3v14M7 7l-4 3 4 3M13 7l4 3-4 3", out: "M10 3v9m-3.5-3.5L10 12l3.5-3.5M4 16h12", up: "m5 12 5-5 5 5",
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ name }: { name: IconName }) => <svg className="ic" data-solid={/^(play|stop|rec|start)$/.test(name) || undefined} viewBox="0 0 20 20" aria-hidden="true"><path d={PATHS[name]} /></svg>;

type B = { icon: IconName; label: string; /** Show the words next to the picture. */ words?: ReactNode; on?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>;
export const Btn = ({ icon, label, words, on, className = "", ...rest }: B) =>
  <button type="button" className={`tb ${className}`} title={words ? undefined : label} aria-label={label} aria-pressed={on} {...rest}><Icon name={icon} />{words && <span>{words}</span>}</button>;

export function Pick<T extends string | number>({ label, value, options, onPick, className = "" }: { label: string; value: T; options: readonly (readonly [T, string])[]; onPick: (v: T) => void; className?: string }) {
  return (
    <label className={`sel ${className}`}><span>{label}</span>
      <select value={value} onChange={(e) => { const o = options.find((x) => String(x[0]) === e.target.value); if (o) onPick(o[0]); }}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
      <Icon name="down" />
    </label>
  );
}
export function Slider({ label, value, min = 0, max = 1, step = 0.01, text, rest, onChange }: { label: string; value: number; min?: number; max?: number; step?: number; text: string; /** A double press goes back here. */ rest?: number; onChange: (v: number) => void }) {
  const from = min < 0 ? (0 - min) / (max - min) : 0, to = (value - min) / (max - min);
  return (
    <label className="sl"><span>{label}</span><output>{text}</output>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} style={{ "--a": Math.min(from, to), "--b": Math.max(from, to), "--p": to } as CSSProperties} onChange={(e) => onChange(+e.target.value)} onDoubleClick={() => { if (rest !== undefined) onChange(rest); }} />
    </label>
  );
}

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

/* ---------- dragging ---------- */
/** How wide the names are that stay put while the bars scroll. */
export const sideOf = (box: HTMLElement) => box.querySelector<HTMLElement>("[data-side]")?.offsetWidth ?? 0;
let gestures = 0;
/** One name for every change in one drag, so they are undone together. */
export const gesture = () => `drag${++gestures}`;
/** Follows a finger or a mouse in the space of a scrolling box, and rolls the box along at its edges. */
export function follow(e: Press, box: HTMLElement, move: (x: number, y: number) => void, end?: (moved: boolean) => void) {
  const el = e.currentTarget as HTMLElement, id = e.pointerId, x0 = e.clientX, y0 = e.clientY, left = sideOf(box);
  let x = x0, y = y0, moved = false, timer = 0;
  try { el.setPointerCapture(id); } catch { /* it has gone */ }
  const tell = () => { const r = box.getBoundingClientRect(); move(x - r.left + box.scrollLeft, y - r.top + box.scrollTop); };
  const roll = () => { const r = box.getBoundingClientRect(), dx = x > r.right - 28 ? 12 : x < r.left + left + 12 ? -12 : 0; if (dx && moved) { const was = box.scrollLeft; box.scrollLeft += dx; if (box.scrollLeft !== was) tell(); } };
  const go = (m: PointerEvent) => { if (m.pointerId !== id) return; x = m.clientX; y = m.clientY; if (!moved && Math.hypot(x - x0, y - y0) < 4) return; if (!moved) { moved = true; timer = window.setInterval(roll, 30); } tell(); };
  const stop = (m: PointerEvent) => { if (m.pointerId !== id) return; clearInterval(timer); el.removeEventListener("pointermove", go); el.removeEventListener("pointerup", stop); el.removeEventListener("pointercancel", stop); end?.(moved); };
  el.addEventListener("pointermove", go); el.addEventListener("pointerup", stop); el.addEventListener("pointercancel", stop);
}

/* ---------- what a block sounds like, at a glance ---------- */
export function shapeOf(notes: Note[], loop: number, len: number, drums: boolean) {
  if (!notes.length) return "";
  const ps = notes.map((n) => n.p), low = Math.min(...ps), high = Math.max(...ps), rows = drums ? 10 : Math.max(8, high - low + 1), mid = drums ? 0 : low - (rows - (high - low + 1)) / 2, h = 100 / rows;
  let d = "";
  for (let k = 0; k * loop < len; k++) for (const n of notes) { const t = k * loop + n.t; if (t >= len) continue; const w = Math.min(drums ? 15 : Math.max(10, n.d - 4), len - t), y = (drums ? n.p : rows - 1 - (n.p - mid)) * h; d += `M${t} ${y.toFixed(1)}h${w}v${(h * (drums ? 0.72 : 0.86)).toFixed(1)}h${-w}z`; }
  return d;
}
export const Shape = ({ notes, loop, len = loop, drums }: { notes: Note[]; loop: number; len?: number; drums: boolean }) =>
  <svg className="shape" viewBox={`0 0 ${len} 100`} preserveAspectRatio="none" aria-hidden="true"><path d={shapeOf(notes, loop, len, drums)} /></svg>;
/** The song under a block, drawn from what will be played. */
export function drawWave(c: HTMLCanvasElement, l: Layer, from: number, seconds: number, color: string) {
  const s = l.song && soundOf(l.song, studio.s.piece.bpm), dpr = Math.min(2, devicePixelRatio), w = Math.min(4000, Math.round(c.clientWidth * dpr)), h = Math.round(c.clientHeight * dpr);
  if (!w || !h) return;
  c.width = w; c.height = h;
  const x = c.getContext("2d")!; x.fillStyle = color;
  if (!s) return;
  const a = s.buffer.getChannelData(0), sr = s.buffer.sampleRate, k = 1 / s.speed, i0 = from * k * sr, span = (seconds * k * sr) / w, gain = s.gain * 0.9;
  for (let i = 0; i < w; i += 2) { let p = 0; const from = Math.floor(i0 + i * span), to = i0 + (i + 2) * span, hop = Math.max(1, Math.floor((to - from) / 40)); for (let j = from; j < to; j += hop) { const v = Math.abs(a[j] ?? 0); if (v > p) p = v; } const y = Math.max(dpr, Math.min(1, p * gain) * h); x.fillRect(i, (h - y) / 2, 1.4, y); }
}
export const secondsOf = (l: Layer, ticks: number) => { const { bpm } = studio.s.piece; return (ticks / 96) * (60 / bpm) * (l.song?.fit && l.song.bpm ? bpm / l.song.bpm : 1); };
export const barAt = (x: Pick<Part, "at">) => Math.floor(x.at / BAR) + 1;

/** Typing in a box is not playing the keyboard. */
export const typing = () => { const a = document.activeElement; return (a instanceof HTMLInputElement && a.type !== "range") || a instanceof HTMLSelectElement || a instanceof HTMLTextAreaElement; };
export function saveFile(blob: Blob, name: string) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
