import { useEffect, useRef, type RefObject } from "react";

/** Phones and visitors who asked for less movement get every scene in its finished state. */
const STILL = "(prefers-reduced-motion: reduce)";
export const between = (p: number, from: number, to: number) => Math.max(0, Math.min(1, (p - from) / (to - from)));

/**
 * How far a scene has been scrolled, 0 to 1, written on the element itself as
 * --p, so the styles do the moving and React never draws again. The page
 * scrolls as it always does: nothing is held back or taken over.
 *
 * "pin": a tall section whose stage stays put. 0 when it fills the screen, 1 when it lets go.
 * "hold": a part marked data-hold sticks inside a longer section. 0 when it starts to stick, 1 when it lets go.
 * "last": for the foot of a page. 0 as it comes in at the bottom of the screen, 1 exactly where the page ends.
 * "enter": 0 when its top reaches `from` of the way down the screen, 1 when its bottom, or its middle on a low screen, reaches `to`.
 */
export function useProgress<T extends HTMLElement>(ref: RefObject<T | null>, { mode = "pin", from = 0.9, to = 0.85, draw, own = false }: { mode?: "pin" | "hold" | "last" | "enter"; from?: number; to?: number; draw?: (p: number) => void; /** draw() moves everything itself, so --p isn't written and the many parts inside don't all have to look at it. */ own?: boolean } = {}) {
  const paint = useRef(draw), now = useRef(0);
  paint.current = draw;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const still = matchMedia(STILL);
    let raf = 0, near = false, last = -1;
    const set = (p: number) => {
      if (p === last) return;
      last = now.current = p;
      if (!own) el.style.setProperty("--p", p.toFixed(4));
      paint.current?.(p);
    };
    const read = () => {
      raf = 0;
      if (still.matches) return set(1);
      const box = el.getBoundingClientRect(), h = innerHeight;
      if (mode === "pin") return set(box.height > h + 1 ? between(-box.top, 0, box.height - h) : 1);
      if (mode === "last") {
        const whole = document.documentElement.scrollHeight - (scrollY + box.top);
        return set(between(h - box.top, whole * 0.12, whole - 1));
      }
      if (mode === "hold") {
        const part = el.querySelector("[data-hold]")!.getBoundingClientRect(), top = box.top + parseFloat(getComputedStyle(el).paddingTop);
        return set(between(part.top - top, 0, Math.max(1, box.bottom - top - part.height)));
      }
      const start = h * from - box.top, whole = Math.min(box.height, h * 0.9) + h * (from - to);
      set(between(start, 0, whole));
    };
    const ask = () => { if (near && !raf) raf = requestAnimationFrame(read); };
    // Far away it only needs to know which side of the screen it is on. A quick scroll can bring several entries at once: the last is the one that counts.
    const io = new IntersectionObserver((all) => { near = all[all.length - 1].isIntersecting; read(); }, { rootMargin: "25% 0px" });
    const size = new ResizeObserver(() => { last = -1; read(); });
    io.observe(el); size.observe(el);
    addEventListener("scroll", ask, { passive: true });
    addEventListener("resize", ask);
    still.addEventListener("change", read);
    return () => {
      cancelAnimationFrame(raf); io.disconnect(); size.disconnect();
      removeEventListener("scroll", ask); removeEventListener("resize", ask); still.removeEventListener("change", read);
    };
  }, [ref, mode, from, to, own]);
  /** Draws the scene again where it stands, after something in it changed. */
  return () => { if (ref.current) paint.current?.(now.current); };
}
