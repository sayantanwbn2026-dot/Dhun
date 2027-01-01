import { useSyncExternalStore } from "react";

/** Whether the search over the whole site is open. Its code loads the first time it is. */
let open = false; const subs = new Set<() => void>();
const set = (v: boolean) => { if (v === open) return; open = v; subs.forEach((f) => f()); };
export const openSearch = () => set(true), closeSearch = () => set(false);
export const useSearchOpen = () => useSyncExternalStore((f) => { subs.add(f); return () => void subs.delete(f); }, () => open, () => false);
