import type { PlanId } from "@/config";
import { SHOP } from "@/config";
import { q, type Row } from "./db.server";
import { random, same, sign, unseal } from "./env.server";

/*
  A gift page: what a buyer passes on instead of their own order. Whoever has the link sees the names, the note and how to
  switch the plan on. Never the buyer's email, the price, or a way to ask for the money back.
*/
type Kept = { to: string; from: string; note: string; key: string };
const kept = (o: Row) => (o.gift ? (JSON.parse(o.gift) as Kept) : null);
const keyOf = (o: Row, g: Kept) => sign("gift", `${o.public_id}:${g.key}`);

/** For the buyer: what they wrote, and the key for the link. */
export function giftOf(o: Row) { const g = kept(o); return g && { to: g.to, from: g.from, note: g.note, key: keyOf(o, g) }; }
/** Changing the words keeps the link. */
export const setGift = (o: Row, g: { to: string; from: string; note: string }) => q("update orders set gift = $2 where id = $1", [o.id, JSON.stringify({ to: g.to, from: g.from, note: g.note, key: kept(o)?.key ?? random(9) } satisfies Kept)]);
/** The old link stops working for good: the next one has another key. */
export const dropGift = (o: Row) => q("update orders set gift = null where id = $1", [o.id]);

export async function openGift(id: string, key: string | null) {
  if (!key || !/^[2-9A-Z]{10}$/.test(id)) return null;
  const [o] = await q("select * from orders where public_id = $1", [id]), g = o && kept(o);
  return g && same(key, keyOf(o, g)) ? o : null;
}
export async function giftView(o: Row) {
  const g = kept(o)!, [d] = await q("select method, secret_encrypted from deliveries where order_id = $1", [o.id]), ready = o.status === "delivered";
  return {
    to: g.to, from: g.from, note: g.note, plan: o.plan_id as PlanId,
    is: ready ? "ready" as const : ["paid", "preparing"].includes(o.status) ? "soon" as const : "off" as const,
    needsAccount: SHOP.delivery.method === "manual" && o.status === "paid" && !o.account_email,
    by: ready ? (d?.method ?? null) as string | null : null, secret: ready && d?.secret_encrypted ? unseal(d.secret_encrypted) : null, endsAt: ready ? (o.ends_at as Date | null) : null,
  };
}
export type GiftView = Awaited<ReturnType<typeof giftView>>;
