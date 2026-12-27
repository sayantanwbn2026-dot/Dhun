import { SHOP } from "@/config";
import { nowpayments } from "./crypto.server";
import { live } from "./live.server";
import { mock } from "./mock.server";
import type { PaymentServer, ProviderEvent } from "./types";

export type Way = "card" | "crypto";
const real: Record<Way, PaymentServer> = { card: SHOP.provider === "live" ? live : mock, crypto: SHOP.cryptoProvider === "live" ? nowpayments : mock };
/** Every crypto payment's number starts with np_ (real) or cx_ (pretend). */
const wayOf = (paymentId: string): Way => (/^(np|cx)_/.test(paymentId) ? "crypto" : "card");
const within = <T>(ms: number, work: Promise<T>) => new Promise<T>((yes, no) => { const t = setTimeout(() => no(new Error("The payment company took too long")), ms); work.then(yes, no).finally(() => clearTimeout(t)); });

/*
 * The failure switch, one for each company, so that trouble with one leaves the other open. Five failures in a minute turn payments off. After thirty
 * seconds one try is let through, and a success turns them back on.
 */
const trouble: Record<Way, { fails: number[]; offUntil: number }> = { card: { fails: [], offUntil: 0 }, crypto: { fails: [], offUntil: 0 } };
export const down = (way: Way = "card") => Date.now() < trouble[way].offUntil;
async function watched<T>(way: Way, work: () => Promise<T>) {
  const t = trouble[way];
  try { const out = await within(8000, work()); t.fails.length = 0; t.offUntil = 0; return out; } catch (e) {
    const now = Date.now();
    t.fails.push(now);
    while (t.fails.length && t.fails[0] < now - 60_000) t.fails.shift();
    if (t.fails.length >= 5) t.offUntil = now + 30_000;
    throw e;
  }
}
const on = <T>(id: string, work: (p: PaymentServer) => Promise<T>) => watched(wayOf(id), () => work(real[wayOf(id)]));
export const pay: Omit<PaymentServer, "verifyWebhook"> & { verifyWebhook(r: Request, way: Way): Promise<ProviderEvent> } = {
  createPayment: (order, key, opts) => { const way = opts.coin ? "crypto" : "card"; return watched(way, () => real[way].createPayment(order, key, opts)); },
  verifyWebhook: (r, way) => real[way].verifyWebhook(r),
  getStatus: (id) => on(id, (p) => p.getStatus(id)),
  cancel: (id) => on(id, (p) => p.cancel(id)),
  refund: (id, amount, key) => on(id, (p) => p.refund(id, amount, key)),
};
