import { SHOP } from "@/config";
import { q } from "../db.server";
import { APART, TEST, random, same, sign } from "../env.server";
import type { PaymentServer, PaymentStatus, ProviderEvent } from "./types";

/*
 * A pretend payment company. It keeps its own books in mock_payments, signs its
 * webhooks and can be told to misbehave. It only answers in test mode.
 */
export const mockOn = () => TEST && SHOP.provider === "mock";
const guard = () => { if (!mockOn()) throw new Error("The pretend provider is off"); };
const status = (r: Record<string, any>): PaymentStatus => ({ state: r.status, amount: r.amount, currency: r.currency, reason: r.reason ?? undefined, label: r.label ?? undefined });

export const mock: PaymentServer = {
  async createPayment(order, key, { challenge }) {
    guard();
    await q("insert into mock_payments (id, key, amount, currency, challenge) values ($1,$2,$3,$4,$5) on conflict (key) do nothing", [`pay_${random(12)}`, key, order.amount, order.currency, challenge]);
    const [p] = await q("select id from mock_payments where key = $1", [key]);
    return { paymentId: p.id, clientToken: `${p.id}.${sign("mock-client", p.id)}` };
  },
  async verifyWebhook(request) {
    guard();
    const body = await request.text(), [at, mac] = (request.headers.get("x-signature") ?? "").split(".");
    if (!at || !mac || !same(mac, sign("mock-webhook", `${at}.${body}`)) || Math.abs(Date.now() - Number(at)) > 300_000) throw new Error("bad signature");
    return JSON.parse(body) as ProviderEvent;
  },
  async getStatus(id) {
    guard();
    const [p] = await q("select * from mock_payments where id = $1", [id]);
    if (!p) throw new Error("no such payment");
    return status(p);
  },
  async cancel(id) { guard(); await q("update mock_payments set status = 'failed', reason = 'canceled' where id = $1 and status in ('open','failed')", [id]); },
  async refund(id) { guard(); await q("update mock_payments set status = 'refunded' where id = $1 and status = 'succeeded'", [id]); },
};

export function mockWebhook(event: ProviderEvent, url = "http://localhost/api/webhooks/payment") {
  const body = JSON.stringify(event), at = String(Date.now());
  return new Request(url, { method: "POST", body, headers: { "content-type": "application/json", "x-signature": `${at}.${sign("mock-webhook", `${at}.${body}`)}` } });
}

export type MockHow = "success" | "decline" | "funds" | "bank" | "slow" | "lost" | "late" | "twice";
export type MockConfirm = { token: string; how: MockHow; label: string; bank?: "ok" | "fail" | "closed" };

/** What the pretend company's own servers do when a browser confirms. */
export async function mockConfirm({ token, how, label, bank }: MockConfirm, deliver: (r: Request) => Promise<unknown>) {
  guard();
  const [id, mac] = token.split(".");
  if (!id || !mac || !same(mac, sign("mock-client", id))) return { status: 400, body: { error: "token" } };
  const [p] = await q("select * from mock_payments where id = $1", [id]);
  if (!p) return { status: 404, body: { error: "payment" } };
  if (p.status === "succeeded") return { status: 200, body: { status: "succeeded" } };
  if (p.status !== "open") return { status: 200, body: { status: "failed", reason: p.reason } };
  if (how === "slow") await new Promise((r) => setTimeout(r, 12_000));
  if ((how === "bank" || p.challenge) && !bank) return { status: 200, body: { status: "bank" } };

  const reason = how === "decline" ? "declined" : how === "funds" ? "funds" : bank === "fail" ? "bank_failed" : bank === "closed" ? "bank_closed" : null;
  const won = await q("update mock_payments set status = $2, reason = $3, label = $4 where id = $1 and status = 'open' returning *", [id, reason ? "failed" : "succeeded", reason, label]);
  if (!won.length) return { status: 200, body: { status: "succeeded" } };
  const event: ProviderEvent = { id: `evt_${random(12)}`, type: reason ? "failed" : "succeeded", paymentId: id, amount: p.amount, currency: p.currency, reason: reason ?? undefined, label };
  const send = () => deliver(mockWebhook(event)).then(() => {}, (e: Error) => console.error("[mock]", e.message));
  if (APART) { await send(); if (how === "twice") await send(); } // a copy on Vercel may be put to sleep once it has answered
  else {
    if (how === "late") setTimeout(send, 12_000); else if (how === "lost") setTimeout(send, 5_000); else void send();
    if (how === "twice") setTimeout(send, 400);
  }
  if (how === "lost") return { status: 504, body: null };
  return { status: 200, body: reason ? { status: "failed", reason } : { status: "succeeded" } };
}
