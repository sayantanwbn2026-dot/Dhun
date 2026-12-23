import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { board } from "../board";
import type { Kind } from "../kit";

/* Small pieces of the guitar page: the pedals' pictures, the meters, and one way to put things in another order. */
const PICTURES: Record<Kind | "power" | "stage" | "tuner" | "foot" | "guitar" | "full" | "riff", string> = {
  gate: "M4 4v12M16 4v12M7 10h1.500M11.500 10H13M9.200 7.500v5M10.800 7.500v5", comp: "M3.500 16 9 9.500l7.500-3M3.500 16h13M3.500 16V4", wah: "M4 15.500h12M5 13l10-6.500M5 13v2.500M15 6.500V9", pitch: "M6 16V5m-2.500 2.500L6 5l2.500 2.500M14 4v11m-2.500-2.500L14 15l2.500-2.500",
  drive: "M2.500 12.500c1.500-7 3-7 4 0s2.500 3 3.500-2.500 2.500-5 3.500 0 2.500 5 4-2.500", drive2: "M2.500 13.500V7H7v6.500h6V7h4.500v6.500", amp: "M3.500 4.500h13v11h-13zM3.500 8h13M6 6.200h.200M8.500 6.200h.200M11 6.200h.200", cab: "M4 3.500h12v13H4zM10 6.500a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7zM10 9.500v1",
  eq: "M4.500 16V11M4.500 8V4M10 16V8M10 5V4M15.500 16v-3M15.500 10V4M3 9.500h3M8.500 6.500h3M14 11.500h3", mod: "M2.500 10c2-6 4-6 7.500 0s5.500 6 7.500 0M2.500 10c2-3 4-3 7.500 0s5.500 3 7.500 0", delay: "M4 4v12M8 6.500v7M12 8v4M16 9.200v1.600", reverb: "M3.500 16.500v-13h13v13zM7 13V7h6v6zM3.500 3.500 7 7M16.500 3.500 13 7M3.500 16.500 7 13M16.500 16.500 13 13",
  power: "M10 3v6.500M6.300 5.500a6 6 0 1 0 7.400 0", stage: "M3.500 4h13v8h-13zM6 15.500h8M10 12v3.500", tuner: "M10 15.500V10.500L14 5M3.500 13.500a6.500 6.500 0 0 1 13 0", foot: "M3.500 15.500h13M4.500 12.500 14 6.500l2 2.500-8 5M4.500 12.500v3", full: "M4 8V4h4M12 4h4v4M16 12v4h-4M8 16H4v-4",
  guitar: "M12.500 7.500 17 3M15.500 3l1.500 1.500M12.300 7.700c-1.600-1.600-3.300-.800-4 .500-.500 1-1.200 1.100-2.200 1.200-3.300.400-3.600 4.200-1.700 6.100s5.700 1.600 6.100-1.700c.100-1 .200-1.700 1.200-2.200 1.300-.700 2.200-2.300.600-3.900zM8.500 11.500", riff: "M4 15.500a2 2 0 1 0 4 0V5l8-1.500v10a2 2 0 1 1-4 0",
};
export const Pic = ({ name }: { name: keyof typeof PICTURES }) => <svg className="ic" viewBox="0 0 20 20" aria-hidden="true"><path d={PICTURES[name]} /></svg>;
type B = { pic: keyof typeof PICTURES; label: string; words?: ReactNode; on?: boolean; keys?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>;
export const Tool = ({ pic, label, words, on, keys, className = "", ...rest }: B) => <button type="button" className={`tb ${className}`} data-tip={words === label ? undefined : label} data-keys={keys} aria-label={label} aria-pressed={on} {...rest}><Pic name={pic} />{words && <span>{words}</span>}</button>;

/** How loud it is, from −60 to 0 dB. */
export function Meter({ of }: { of: "in" | "out" }) {
  const bar = useRef<HTMLElement>(null), box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let raf = 0, last = -1; const f = () => { raf = requestAnimationFrame(f); const l = board.sound.level, v = board.sound.on ? Math.max(0, Math.min(1, 1 + Math.log10(Math.max(1e-4, l[of])) / 3)) : 0; if (Math.abs(v - last) > 0.004) { last = v; bar.current!.style.setProperty("--v", v.toFixed(3)); } const hot = of === "in" && performance.now() - l.hot < 1500 ? "1" : ""; if (box.current!.dataset.hot !== hot) box.current!.dataset.hot = hot; };
    raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf);
  }, [of]);
  return <span ref={box} className="rg-meter" aria-hidden="true"><i ref={bar} /></span>;
}

/** Drag one of a row or a list to another place. A finger scrolls as always, so on a phone the menu moves things. */
export function useSort(axis: "x" | "y", drop: (from: number, to: number) => void) {
  const [d, setD] = useState<{ from: number; to: number; by: number; size: number } | null>(null), moved = useRef(false), put = useRef(drop); put.current = drop;
  const start = (from: number) => (e: React.PointerEvent<HTMLElement>) => {
    if (e.button || e.pointerType === "touch" || (e.target as Element).closest("[data-still]")) return; const el = e.currentTarget, all = [...el.parentElement!.children].filter((c) => c.hasAttribute("data-sort")) as HTMLElement[], mid = all.map((c) => { const r = c.getBoundingClientRect(); return axis === "x" ? r.left + r.width / 2 : r.top + r.height / 2; }), at = axis === "x" ? e.clientX : e.clientY, size = all.length > 1 ? Math.abs(mid[1] - mid[0]) : 0; let to = from, on = false; moved.current = false;
    const go = (m: PointerEvent) => { const by = (axis === "x" ? m.clientX : m.clientY) - at; if (!on && Math.abs(by) < 6) return; on = moved.current = true; const c = mid[from] + by; to = from; mid.forEach((q, i) => { if (i < from && c < q) to = Math.min(to, i); if (i > from && c > q) to = Math.max(to, i); }); setD({ from, to, by, size }); };
    const end = (m: PointerEvent) => { removeEventListener("pointermove", go); removeEventListener("pointerup", end); removeEventListener("pointercancel", end); setD(null); if (on && m.type === "pointerup" && to !== from) put.current(from, to); setTimeout(() => { moved.current = false; }, 0); };
    addEventListener("pointermove", go); addEventListener("pointerup", end); addEventListener("pointercancel", end);
  };
  const style = (i: number): CSSProperties | undefined => { if (!d) return; const by = i === d.from ? d.by : d.from < i && i <= d.to ? -d.size : d.to <= i && i < d.from ? d.size : 0; return { translate: axis === "x" ? `${by}px 0` : `0 ${by}px`, ...(i === d.from && { zIndex: 3 }) }; };
  return { start, style, dragging: d?.from ?? -1, /** A drag isn't a press. */ click: (e: React.MouseEvent) => { if (moved.current) { e.preventDefault(); e.stopPropagation(); } } };
}
