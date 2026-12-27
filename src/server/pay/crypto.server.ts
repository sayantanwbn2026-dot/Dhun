/*
 * CRYPTO, through NOWPayments.
 *
 * Off until NOWPAYMENTS_API_KEY and NOWPAYMENTS_IPN_SECRET are in the environment and `cryptoProvider` in src/config.ts
 * says "live". Written from published clients of their API and not yet tried against the company itself: make one
 * small real payment with each coin before you open it to buyers.
 * Webhook address: SITE_URL/api/webhooks/crypto (sent along with every payment).
 */
import { createHmac } from "node:crypto";
import { coinOf, type CoinId } from "@/shop/pay/coins";
import { env, same, siteUrl } from "../env.server";
import type { PaymentServer, PaymentStatus, ProviderEvent } from "./types";

/** Their names for our coins. */
const CODES: Record<CoinId, string> = { usdc: "usdcbase", usdt: "usdttrc20", btc: "btc", eth: "eth", sol: "sol" };
const HOLDS = 20 * 60_000; // when they don't say how long the amount is good for
type Theirs = { payment_id: string | number; payment_status: string; pay_address?: string; pay_amount?: number; price_amount: number; price_currency: string; actually_paid?: number; pay_currency?: string; order_id?: string; expiration_estimate_date?: string; valid_until?: string; payin_extra_id?: string | null };

async function call(path: string, body?: unknown) {
  return fetch(`${env("NOWPAYMENTS_API_URL") ?? "https://api.nowpayments.io"}/v1${path}`, {
    method: body ? "POST" : "GET", headers: { "x-api-key": env("NOWPAYMENTS_API_KEY") ?? "", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(7500) });
}
const plain = (n: number, decimals: number) => n.toFixed(decimals).replace(/\.?0+$/, "");
const coinFrom = (code = "") => (Object.keys(CODES) as CoinId[]).find((c) => CODES[c] === code.toLowerCase());
const labelOf = (p: Theirs) => { const c = coinFrom(p.pay_currency); return c ? `crypto, ${coinOf(c).name}` : "crypto"; };

/** What of the price has been paid. "finished" should mean all of it; if less arrived, the order must not pass as paid in full. */
function paid(p: Theirs) {
  const full = Math.round(p.price_amount * 100), part = p.actually_paid !== undefined && p.pay_amount ? p.actually_paid / p.pay_amount : 1;
  return part < 0.99 ? Math.floor(full * part) : full;
}
const STATES: Record<string, PaymentStatus["state"]> = { waiting: "open", confirming: "processing", confirmed: "processing", sending: "processing", partially_paid: "short", finished: "succeeded", failed: "failed", expired: "failed", refunded: "refunded" };
const stateOf = (p: Theirs): PaymentStatus => {
  const state = STATES[p.payment_status];
  if (!state) throw new Error("The crypto company sent a status we don't know");
  const c = coinFrom(p.pay_currency);
  return { state, amount: paid(p), currency: p.price_currency.toUpperCase(), label: labelOf(p), reason: p.payment_status === "expired" ? "expired" : undefined, got: state === "short" ? plain(p.actually_paid ?? 0, coinOf(c ?? "usdc").decimals) : undefined };
};
const TYPES = { open: "noted", processing: "seen", short: "short", succeeded: "succeeded", failed: "failed", refunded: "refunded" } as const;

const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sorted(x)])) : v);
/** They sign the body with its names in order, at every level. */
export const ipnSign = (body: unknown, secret: string) => createHmac("sha512", secret).update(JSON.stringify(sorted(body))).digest("hex");

export const nowpayments: PaymentServer = {
  async createPayment(order, _key, { coin }) {
    const c = coinOf(coin!);
    const r = await call("/payment", { price_amount: order.amount / 100, price_currency: order.currency.toLowerCase(), pay_currency: CODES[c.id], order_id: order.publicId, order_description: `Order ${order.publicId}`, ipn_callback_url: `${siteUrl()}/api/webhooks/crypto`, is_fixed_rate: true, is_fee_paid_by_user: false });
    if (r.status === 400) return null; // mostly: too small an amount for this coin
    if (!r.ok) throw new Error(`The crypto company answered ${r.status}`);
    const p = (await r.json()) as Theirs, id = String(p.payment_id);
    // An address that isn't one of this network, or needs a note we don't show, must never reach a buyer.
    if (!/^\d+$/.test(id) || !p.pay_address || !c.address.test(p.pay_address) || !(p.pay_amount! > 0) || p.payin_extra_id || coinFrom(p.pay_currency) !== c.id) throw new Error("The crypto company's answer doesn't add up");
    const ends = Date.parse(p.valid_until ?? p.expiration_estimate_date ?? "");
    return { paymentId: `np_${id}`, clientToken: "", chain: { coin: c.id, amount: plain(p.pay_amount!, c.decimals), address: p.pay_address, until: ends > Date.now() ? ends : Date.now() + HOLDS } };
  },
  async verifyWebhook(request) {
    const secret = env("NOWPAYMENTS_IPN_SECRET"), sent = request.headers.get("x-nowpayments-sig") ?? "", text = await request.text();
    if (!secret || text.length > 20_000) throw new Error("bad signature");
    const p = JSON.parse(text) as Theirs;
    if (!same(sent.toLowerCase(), ipnSign(p, secret))) throw new Error("bad signature");
    const s = stateOf(p), id = String(p.payment_id);
    return { id: `np_${id}_${p.payment_status}_${p.actually_paid ?? 0}`, type: TYPES[s.state], paymentId: `np_${id}`, ref: p.order_id, amount: s.amount, currency: s.currency, reason: s.reason, label: s.label, got: s.got } satisfies ProviderEvent;
  },
  async getStatus(id) {
    const r = await call(`/payment/${encodeURIComponent(id.slice(3))}`);
    if (!r.ok) throw new Error(`The crypto company answered ${r.status}`);
    return stateOf((await r.json()) as Theirs);
  },
  /** An address can't be switched off. Money that still comes to it finds its order by the order's number (work() in orders.server.ts). */
  async cancel() {},
  /** Crypto goes back by hand, from the shop's own wallet. The dashboard says so before it's marked as sent. */
  async refund() {},
};
