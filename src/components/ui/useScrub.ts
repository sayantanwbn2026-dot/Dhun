import { useRef, type PointerEvent } from "react";

/**
 * Press or drag anywhere on a strip and get the position as 0 to 1.
 * The strip's <input type="range"> stays in charge of keyboard and screen
 * readers; this makes the pointer land exactly on what is drawn, and lets
 * iOS start a drag from anywhere rather than only from the thumb.
 */
export function useScrub(onMove: (fraction: number) => void) {
  const down = useRef(false);
  const send = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onMove(Math.max(0, Math.min(0.9999, (e.clientX - r.left) / r.width)));
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      down.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      send(e);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (down.current) send(e);
    },
    onPointerUp: () => { down.current = false; },
    onPointerCancel: () => { down.current = false; },
  };
}
