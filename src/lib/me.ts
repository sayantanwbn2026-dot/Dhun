import { useEffect, useSyncExternalStore } from "react";
import type { MeView } from "@/routes/api/me/index";
import type { MyOrder } from "@/server/orders.server";
export type { MeView, MyOrder };

type State = { status: "asking" | "out" | "in" | "down"; me: MeView | null; orders: MyOrder[] | null };
let state: State = { status: "asking", me: null, orders: null };
const START = state, subs = new Set<() => void>();
export const setMe = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
/** A cookie with no information in it. Visitors who never signed in cost no request. */
const signedIn = () => /(?:^|;\s*)dhun_in=1/.test(document.cookie);

let asking: Promise<void> | null = null;
export function loadMe(orders = false) {
  if (!signedIn()) { setMe({ status: "out", me: null, orders: null }); return Promise.resolve(); }
  return (asking ??= (async () => {
    try {
      const r = await fetch(`/api/me${orders ? "?orders=1" : ""}`, { signal: AbortSignal.timeout(12_000) });
      if (r.status === 401) return setMe({ status: "out", me: null, orders: null });
      if (!r.ok) return setMe({ status: "down" });
      const b = (await r.json()) as { me: MeView; orders?: MyOrder[] };
      setMe({ status: "in", me: b.me, ...(b.orders ? { orders: b.orders } : {}) });
    } catch { setMe({ status: "down" }); } finally { asking = null; }
  })());
}
export function useMe(ask = true) {
  const s = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => START);
  useEffect(() => { if (ask && state.status === "asking") void loadMe(); }, [ask]);
  return s;
}
