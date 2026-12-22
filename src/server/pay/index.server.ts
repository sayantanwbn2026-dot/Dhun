import { SHOP } from "@/config";
import { live } from "./live.server";
import { mock } from "./mock.server";
import type { PaymentServer } from "./types";

const real: PaymentServer = SHOP.provider === "live" ? live : mock;
const within = <T>(ms: number, work: Promise<T>) => new Promise<T>((yes, no) => { const t = setTimeout(() => no(new Error("The payment company took too long")), ms); work.then(yes, no).finally(() => clearTimeout(t)); });

/*
 * The failure switch. Five failures in a minute turn payments off. After thirty
 * seconds one try is let through, and a success turns them back on.
 */
const fails: number[] = [];
let offUntil = 0;
export const down = () => Date.now() < offUntil;
async function watched<T>(work: () => Promise<T>) {
  try { const out = await within(8000, work()); fails.length = 0; offUntil = 0; return out; } catch (e) {
    const now = Date.now();
    fails.push(now);
    while (fails.length && fails[0] < now - 60_000) fails.shift();
    if (fails.length >= 5) offUntil = now + 30_000;
    throw e;
  }
}
export const pay: PaymentServer = {
  createPayment: (...a) => watched(() => real.createPayment(...a)),
  verifyWebhook: (r) => real.verifyWebhook(r),
  getStatus: (id) => watched(() => real.getStatus(id)),
  cancel: (id) => watched(() => real.cancel(id)),
  refund: (...a) => watched(() => real.refund(...a)),
};
