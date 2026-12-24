import { useEffect, useRef, useState } from "react";

/** Below this width the pinned stage covers the top of the screen. */
const STACKED = "(max-width: 539px), (max-width: 639px) and (orientation: portrait)";
const STACKED_LINE = 70;

/**
 * Index of the [data-step] child crossing a line `line`% down the screen.
 * When the layout stacks, the line drops to the middle of the text that is
 * still visible under the stage.
 */
export function useActiveStep<T extends HTMLElement>(line = 50) {
  const ref = useRef<T>(null);
  const [active, setActive] = useState(0);
  useEffect(() => {
    const steps = [...(ref.current?.querySelectorAll<HTMLElement>("[data-step]") ?? [])];
    const stacked = matchMedia(STACKED);
    let io: IntersectionObserver | undefined;
    const watch = () => {
      io?.disconnect();
      const at = stacked.matches ? STACKED_LINE : line;
      // Everything above the line counts, however far, so a jump straight past the list still lands on the right step.
      const past = steps.map(() => false);
      io = new IntersectionObserver(
        (entries) => { entries.forEach((e) => { past[steps.indexOf(e.target as HTMLElement)] = e.isIntersecting; }); setActive(Math.max(0, past.lastIndexOf(true))); },
        { rootMargin: `100000px 0px -${100 - at}% 0px` },
      );
      steps.forEach((s) => io!.observe(s));
    };
    watch();
    stacked.addEventListener("change", watch);
    return () => {
      io?.disconnect();
      stacked.removeEventListener("change", watch);
    };
  }, [line]);
  return [ref, active] as const;
}
