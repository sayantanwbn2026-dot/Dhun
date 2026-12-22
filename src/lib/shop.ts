import { useCallback, useMemo, useSyncExternalStore } from "react";
import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { PLAN_IDS, type PlanId } from "@/config";
import { DEFAULT_REGION, REGIONS, guessRegion, quote, regionByCode } from "./pricing";

export type ShopSearch = { plan?: PlanId; from?: string };

export function validateShopSearch(search: Record<string, unknown>): ShopSearch {
  const out: ShopSearch = {};
  if (PLAN_IDS.includes(search.plan as PlanId)) out.plan = search.plan as PlanId;
  if (REGIONS.some((r) => r.code === search.from)) out.from = search.from as string;
  return out;
}

const route = getRouteApi("__root__");
const never = () => () => {};

/** Plan and country live in the URL, so a quote can be shared as a link. */
export function useShop() {
  // The router keeps values that fail validation, so a mistyped link (?plan=foo)
  // arrives here as is. Clean it again rather than crash on it.
  const search = validateShopSearch(route.useSearch());
  const navigate = useNavigate();
  const guessed = useSyncExternalStore(never, guessRegion, () => DEFAULT_REGION);

  const plan: PlanId = search.plan ?? "yearly";
  const region = regionByCode(search.from ?? guessed);

  const set = useCallback(
    (next: ShopSearch) =>
      navigate({ to: ".", search: (prev) => ({ ...prev, ...next }), replace: true, resetScroll: false, state: (s) => s }),
    [navigate],
  );
  const q = useMemo(() => quote(plan, region), [plan, region]);
  return {
    plan,
    region,
    quote: q,
    setPlan: useCallback((p: PlanId) => set({ plan: p }), [set]),
    setRegion: useCallback((code: string) => set({ from: code }), [set]),
  };
}
