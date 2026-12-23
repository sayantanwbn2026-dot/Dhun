import { useEffect, useSyncExternalStore } from "react";
import type { MeView } from "@/routes/api/me/index";
import type { MyOrder } from "@/server/orders.server";
import { ask, send } from "@/shop/api";
export type { MeView, MyOrder };

/** `likely`: this browser has signed in before, so pages can hold the place for the profile button. */
type State = { status: "asking" | "out" | "in" | "down"; likely: boolean; me: MeView | null; orders: MyOrder[] | null | "down" };
let state: State = { status: "asking", likely: false, me: null, orders: null };
const OUT: State = { status: "out", likely: false, me: null, orders: null };
const START = state, subs = new Set<() => void>();
export const setMe = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
export const changeOrder = (id: string, p: Partial<MyOrder>) => { if (Array.isArray(state.orders)) setMe({ orders: state.orders.map((o) => (o.id === id ? { ...o, ...p } : o)) }); };
/** A cookie with no information in it. Visitors who never signed in cost no request. */
const signedIn = () => /(?:^|;\s*)dhun_in=1/.test(document.cookie);

let asking: Promise<void> | null = null, withOrders = false;
export function loadMe(orders = false): Promise<void> {
  if (!signedIn()) { setMe(OUT); return Promise.resolve(); }
  if (asking && orders && !withOrders) return asking.then(() => loadMe(true));
  if (asking) return asking;
  withOrders = orders;
  if (!state.likely) setMe({ likely: true });
  return (asking = (async () => {
    try {
      const r = await ask(`/api/me${orders ? "?orders=1" : ""}`, { signal: AbortSignal.timeout(12_000) });
      if (r.status === 401) return setMe(OUT);
      if (!r.ok) return setMe({ status: "down" });
      const b = (await r.json()) as { me: MeView; orders?: MyOrder[] | null };
      setMe({ status: "in", me: b.me, ...(b.orders === undefined ? {} : { orders: b.orders ?? "down" }) });
    } catch { setMe({ status: "down" }); } finally { asking = null; }
  })());
}
export function useMe(ask = true) {
  const s = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => START);
  useEffect(() => { if (ask && state.status === "asking") void loadMe(); }, [ask]);
  return s;
}
/** True once the server has ended the session. The page is then left behind, with everything it showed. */
export async function signOut() {
  const r = await send("/api/auth/out", {}).catch(() => null);
  if (r?.status !== 200) return false;
  setMe(OUT); location.assign("/");
  return true;
}
