import { useSyncExternalStore } from "react";
import type { PlanId } from "@/config";

/** What the rest of the page needs to know about the checkout, without loading it. */
const state = { ready: false, locked: false, placed: false };
const subs = new Set<() => void>();
export const shopUi = {
  get ready() { return state.ready; },
  /** While a payment is being confirmed, the checkout can't be closed. */
  get locked() { return state.locked; },
  set(p: Partial<typeof state>) { Object.assign(state, p); subs.forEach((f) => f()); },
};
export const usePlaced = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state.placed, () => false);

let opened = 0;
export const startClock = () => { opened = performance.now(); };
/** No cookies, no identifiers. */
export function measure(name: string, extra: { plan?: PlanId; method?: "card" | "wallet"; reason?: string } = {}) {
  const device = matchMedia("(max-width: 1099px)").matches ? "phone" : "desktop";
  void fetch("/api/measure", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ name, device, seconds: Math.round((performance.now() - opened) / 1000), ...extra }) }).catch(() => {});
}
declare module "@tanstack/react-router" { interface HistoryState { checkout?: boolean } }
