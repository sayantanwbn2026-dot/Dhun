import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { COMPACT } from "./media";
import { sb } from "./engine/engine";

export { useCalm, useCompact } from "./media";
/** One design unit in pixels. The same formula as --u in the stylesheet. */
export const unit = () => matchMedia(COMPACT).matches ? Math.min(innerWidth / 390, innerHeight / 844) : Math.min(innerWidth / 1664, innerHeight / 923);

export type Scene = { ctx: CanvasRenderingContext2D; w: number; h: number; u: number };

/** A canvas that is drawn once per frame, on the audio clock. */
export function Canvas({ draw, className, canvasRef }: { draw: (s: Scene, heard: number, dt: number) => void; className?: string; canvasRef?: RefObject<HTMLCanvasElement | null> }) {
  const own = useRef<HTMLCanvasElement>(null), ref = canvasRef ?? own;
  const latest = useRef(draw);
  useLayoutEffect(() => { latest.current = draw; });
  useEffect(() => {
    const c = ref.current!, ctx = c.getContext("2d")!;
    const s: Scene = { ctx, w: 0, h: 0, u: 1 };
    let dpr = 1;
    const size = () => {
      dpr = Math.min(devicePixelRatio || 1, matchMedia(COMPACT).matches ? 1.5 : 2);
      s.w = c.clientWidth; s.h = c.clientHeight; s.u = unit();
      c.width = Math.max(1, Math.round(s.w * dpr)); c.height = Math.max(1, Math.round(s.h * dpr));
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(c);
    const off = sb.onFrame((heard, dt) => {
      if (!s.w) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, s.w, s.h);
      latest.current(s, heard, dt);
    });
    return () => { off(); ro.disconnect(); };
  }, [ref]);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}

/** Separate segments, never a smooth bar. Set the value through `set`. */
export function Meter({ n, className = "", value, read }: { n: number; className?: string; value?: number; read?: (heard: number) => number }) {
  const ref = useRef<HTMLElement>(null), latest = useRef(read);
  useLayoutEffect(() => { latest.current = read; });
  useEffect(() => {
    if (!latest.current) return;
    let last = -1;
    return sb.onFrame((t) => {
      const v = Math.round(Math.max(0, Math.min(1, latest.current!(t))) * n);
      if (v !== last) { last = v; ref.current?.style.setProperty("--v", String(v / n)); }
    });
  }, [n]);
  return <span className={`seg ${className}`} style={{ "--n": n } as React.CSSProperties} aria-hidden="true"><i ref={ref} style={value === undefined ? undefined : { "--v": Math.round(value * n) / n } as React.CSSProperties} /></span>;
}

/* ---------- control rows ---------- */
export const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className="sb-row"><span className="sb-row-label">{label}</span><span className="sb-row-value">{children}</span></div>;

export function Choice<T extends string | number>({ label, value, options, onPick }: { label: string; value: T; options: readonly (readonly [T, string])[]; onPick: (v: T) => void }) {
  return (
    <div className="sb-row" role="group" aria-label={label}>
      <span className="sb-row-label">{label}</span>
      <span className="sb-row-value">
        {options.map(([v, text]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onPick(v)}>{text}</button>)}
      </span>
    </div>
  );
}
const ONOFF = [["on", "On"], ["off", "Off"]] as const;
export const Toggle = ({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) =>
  <Choice label={label} value={on ? "on" : "off"} options={ONOFF} onPick={(v) => onChange(v === "on")} />;

export const Action = ({ label, children, onClick, disabled, expanded }: { label: string; children: ReactNode; onClick: () => void; disabled?: boolean; expanded?: boolean }) =>
  <Row label={label}><button type="button" className="sb-act" disabled={disabled} aria-expanded={expanded} onClick={onClick}>{children}<span className="sr-only">, {label}</span></button></Row>;

/** Acts for as long as it is held, by pointer or by key. */
export function Hold({ label, on, onHold, children }: { label: string; on: boolean; onHold: (v: boolean) => void; children: ReactNode }) {
  return (
    <Row label={label}>
      <button type="button" className="sb-act sb-hold" aria-pressed={on} aria-label={`${label}, hold`}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); onHold(true); }}
        onPointerUp={() => onHold(false)} onPointerCancel={() => onHold(false)} onLostPointerCapture={() => onHold(false)} onBlur={() => onHold(false)}
        onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); onHold(true); } }}
        onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") onHold(false); }}>{children}</button>
    </Row>
  );
}
export function Slide({ label, value, min, max, step, text, onChange, reset, stop }: { label: string; value: number; min: number; max: number; step: number; text: string; onChange: (v: number) => void; reset?: number; stop?: number }) {
  return (
    <label className="sb-row sb-slide">
      <span className="sb-row-label">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} style={{ "--v": (value - min) / (max - min) } as React.CSSProperties}
        onChange={(e) => { let v = +e.target.value; if (stop !== undefined && Math.abs(v - stop) < (max - min) * 0.03) v = stop; onChange(v); }}
        onDoubleClick={() => reset !== undefined && onChange(reset)} />
      <span className="sb-row-num">{text}</span>
    </label>
  );
}

/** Something under the pointer that can be played, in stage pixels. */
export type Aim = { x: number; y: number; w: number; h: number } | null;
export const aim: { at: ((x: number, y: number) => Aim) | null } = { at: null };

export const store = {
  get(k: string) { try { return localStorage.getItem(`sideb.${k}`); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(`sideb.${k}`, v); } catch { /* this visit only */ } },
};
/** The station fills the screen and nobody is typing. */
export const focusFree = () => !(document.activeElement instanceof HTMLInputElement && document.activeElement.type !== "range") && !(document.activeElement instanceof HTMLSelectElement) && !(document.activeElement instanceof HTMLTextAreaElement);
export function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}
