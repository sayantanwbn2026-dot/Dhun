import { useEffect, useRef, type PointerEvent } from "react";
import { w } from "@/content/say";
import { STEP } from "../engine/blocks";
import { desk, useDesk } from "../desk";

/** The drawing of one part: tall where it is loud, a thin line where it still has to be made. */
export function Wave({ i, on }: { i: number; on: boolean }) {
  const s = useDesk(), box = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = box.current!, draw = () => {
      const g = c.getContext("2d")!, dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr); if (!W || !H) return; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const p = desk.peaks[i], snd = desk.sound; g.clearRect(0, 0, W, H); if (!p || !snd) return; const color = getComputedStyle(c).color, bar = 2 * dpr, gap = dpr, n = Math.floor(W / (bar + gap)), mid = H / 2, full = Math.max(24, desk.tallest);
      g.fillStyle = color;
      for (let x = 0; x < n; x++) { const a = Math.floor((x / n) * p.length), z = Math.max(a + 1, Math.floor(((x + 1) / n) * p.length)), k = Math.min(snd.ready.length - 1, Math.floor((a * 2048) / STEP)); if (!snd.ready[k]) { g.globalAlpha = 0.28; g.fillRect(x * (bar + gap), mid - dpr / 2, bar, dpr); continue; } g.globalAlpha = 1; let top = 0; for (let q = a; q < z; q++) if (p[q] > top) top = p[q]; const h = Math.max(dpr, Math.min(1, (top / full) ** 0.8) * (H - 8 * dpr)); g.fillRect(x * (bar + gap), mid - h / 2, bar, h); }
      g.globalAlpha = 1;
    };
    draw(); const o = new ResizeObserver(draw); o.observe(c); return () => o.disconnect();
  }, [i, on, s.drawn, s.done]);
  return <canvas ref={box} aria-hidden="true" />;
}

/** Lies over the drawings: shows where the song is, and moves it when pressed or dragged. */
export function Head() {
  const s = useDesk(), line = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => { let raf = 0; const f = () => { raf = requestAnimationFrame(f); const W = box.current?.clientWidth ?? 0; if (line.current && s.seconds) line.current.style.transform = `translateX(${(Math.min(1, desk.at / s.seconds) * W).toFixed(1)}px)`; }; f(); return () => cancelAnimationFrame(raf); }, [s.seconds]);
  const press = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button) return; const el = e.currentTarget, r = el.getBoundingClientRect(), id = e.pointerId, to = (x: number) => (Math.max(0, Math.min(1, (x - r.left) / r.width)) * s.seconds), y0 = e.clientY, x0 = e.clientX; let moved = false;
    if (e.pointerType === "mouse") { desk.seek(to(e.clientX)); try { el.setPointerCapture(id); } catch { /* gone */ } }
    const go = (m: globalThis.PointerEvent) => { if (m.pointerId !== id) return; if (Math.abs(m.clientX - x0) > 4) moved = true; if (e.pointerType === "mouse" || moved) desk.seek(to(m.clientX)); };
    // A finger that slides up or down is scrolling the page. Only a tap or a slide sideways moves the song.
    const end = (m: globalThis.PointerEvent) => { if (m.pointerId !== id) return; el.removeEventListener("pointermove", go); el.removeEventListener("pointerup", end); el.removeEventListener("pointercancel", end); if (m.type === "pointerup" && e.pointerType !== "mouse" && Math.abs(m.clientY - y0) < 8) desk.seek(to(m.clientX)); };
    el.addEventListener("pointermove", go); el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
  };
  const l = s.loop;
  return (
    <div className="sp-over" ref={box} onPointerDown={press}>
      {l && <span className="sp-loop" data-on={l.on || undefined} style={{ left: `${(l.a / s.seconds) * 100}%`, width: `${((l.b - l.a) / s.seconds) * 100}%` }} />}
      <div className="sp-line" ref={line} />
    </div>
  );
}

const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
export { mmss };
/** The song from start to end, for the keyboard and for people who can't see the drawings. */
export function Place() {
  const s = useDesk(), now = useRef<HTMLSpanElement>(null), bar = useRef<HTMLInputElement>(null);
  useEffect(() => { const f = () => { const t = desk.at; if (now.current) now.current.textContent = mmss(t); if (bar.current && document.activeElement !== bar.current) { bar.current.value = String(t); bar.current.style.setProperty("--p", String(s.seconds ? t / s.seconds : 0)); } }; f(); const t = setInterval(f, 100); return () => clearInterval(t); }, [s.seconds, s.drawn]);
  return <div className="sp-place"><span ref={now} className="sp-now">0:00</span><input ref={bar} type="range" min={0} max={s.seconds} step={0.1} defaultValue={0} aria-label={w("Place in the song")} onChange={(e) => { e.currentTarget.style.setProperty("--p", String(+e.currentTarget.value / s.seconds)); desk.seek(+e.currentTarget.value); }} onPointerUp={(e) => e.currentTarget.blur()} /><span>{mmss(s.seconds)}</span></div>;
}
