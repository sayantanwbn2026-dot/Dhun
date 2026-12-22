import { useSyncExternalStore } from "react";

export const COMPACT = "(max-width: 1023px), (orientation: portrait) and (max-width: 1366px)";
const watch = (q: string) => (f: () => void) => { const m = matchMedia(q); m.addEventListener("change", f); return () => m.removeEventListener("change", f); };
const onCompact = watch(COMPACT), CALM = "(prefers-reduced-motion: reduce)", onCalm = watch(CALM), no = () => false;
export const useCompact = () => useSyncExternalStore(onCompact, () => matchMedia(COMPACT).matches, no);
export const useCalm = () => useSyncExternalStore(onCalm, () => matchMedia(CALM).matches, no);
