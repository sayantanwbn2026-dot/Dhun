import { SHOP, type CurrencyCode, type PlanId } from "@/config";
import { fill, planOf, price } from "@/shop/money";
import { unusedPart } from "@/shop/unused";
import { known as pricesKnown } from "./content.server";
import { q, tx, type Q, type Row } from "./db.server";
import { COINS, coinOf, type Chain, type CoinId } from "@/shop/pay/coins";
import { APART, hash, open, plainly, random, same, seal, sign, unseal, ways } from "./env.server";
import { giftOf } from "./gift.server";
import { enqueue } from "./outbox.server";
import { canReview, reviewOf } from "./reviews.server";
import { down, pay } from "./pay/index.server";
import type { PaymentStatus, ProviderEvent } from "./pay/types";

export type Status = "pending" | "paid" | "failed" | "expired" | "preparing" | "delivered" | "refunded" | "disputed";
const NEXT: Record<Status, Status[]> = {
  pending: ["paid", "failed", "expired"],
  failed: ["pending"],
  expired: ["paid"], // crypto only: it can still arrive after the time was up
  paid: ["preparing", "refunded", "disputed"],
  preparing: ["delivered", "refunded", "disputed"],
  delivered: ["refunded", "disputed"],
  refunded: [],
  disputed: ["refunded"],
};
const PAID: Status[] = ["paid", "preparing", "delivered", "refunded", "disputed"];
/** For the browser: how long the amount still holds, so that a wrong clock there does no harm. */
const held = (c: Chain | null) => c && { ...c, left: (c.until ?? 0) - Date.now() };
/** How a crypto order is being paid. Null for a card or a phone wallet. */
const chainOf = (o: Row) => (o.crypto ? (JSON.parse(o.crypto) as Chain) : null);
const isPaid = (s: Status) => PAID.includes(s);

/** The only place an order's status changes. Anything off the paths above is refused. */
async function move(q: Q, id: number, to: Status, set: Row = {}) {
  const [o] = await q("select * from orders where id = $1 for update", [id]);
  if (!o || !NEXT[o.status as Status].includes(to)) throw new Error(`Order ${o?.public_id ?? id} cannot go from ${o?.status} to ${to}`);
  const keys = Object.keys(set);
  const [next] = await q(`update orders set status = $2${keys.map((k, i) => `, ${k} = $${i + 3}`).join("")} where id = $1 returning *`, [id, to, ...keys.map((k) => set[k])]);
  return next;
}

/**
 * The key to an order, made from its number and the server's secret. Only its hash is stored.
 * Correcting the email address makes another one: the first link may have gone to a stranger.
 */
export const tokenOf = (o: Row) => sign("order", o.email_fixed ? `${o.public_id}:fixed` : o.public_id);
/** Behind the #, so the key never reaches a server or its logs as part of an address. */
export const linkTo = (o: Row) => `/order/${o.public_id}#t=${tokenOf(o)}`;
const newId = () => { const abc = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; return [...Buffer.from(random(10), "base64url")].map((b) => abc[b & 31]).join(""); };

const hits = new Map<string, { n: number; until: number }>();
/** Counts a hit. True while under the limit. Addresses are kept only as hashes, and briefly. */
export async function under(key: string, max: number, minutes: number) {
  if (APART) { // every copy counts for itself there anyway, so nobody waits for a database to start
    const now = Date.now(), id = hash(key), old = hits.get(id), n = old && old.until > now ? old.n + 1 : 1;
    if (hits.size > 5000) hits.forEach((h, k) => { if (h.until < now) hits.delete(k); });
    hits.set(id, { n, until: n > 1 ? old!.until : now + minutes * 60_000 });
    return n <= max;
  }
  const [r] = await q(
    `insert into limits (key, hits, until) values ($1, 1, now() + $2 * interval '1 minute')
     on conflict (key) do update set hits = case when limits.until < now() then 1 else limits.hits + 1 end,
       until = case when limits.until < now() then excluded.until else limits.until end returning hits`, [hash(key), minutes]);
  return r.hits <= max;
}

export type CheckoutIn = { plan: PlanId; currency: CurrencyCode; email: string; key: string; coin?: CoinId };
export type CheckoutOut =
  | { ok: true; id: string; token: string; clientToken: string; amount: number; currency: string; chain?: Chain }
  | { ok: false; error: "closed" | "down" | "busy" | "restart" | "price" | "coin" }
  | { ok: false; error: "paid" | "checking"; id: string; token: string };

/** One session key makes one order, however many times it is sent. */
export async function checkout(input: CheckoutIn, ctx: { ip: string; country: string | null; limited: boolean; userId?: string | null }): Promise<CheckoutOut> {
  if (!open()) return { ok: false, error: "closed" };
  const way = input.coin ? "crypto" : "card";
  if (!ways()[way]) return { ok: false, error: "closed" };
  if (down(way) || !pricesKnown()) return { ok: false, error: "down" };
  const plan = planOf(input.plan), amount = plan.price[input.currency];
  if (!amount) return { ok: false, error: "price" };
  if (ctx.limited && !((await under(`ip:${ctx.ip}`, 10, 10)) && (await under(`email:${input.email}`, 5, 10)))) return { ok: false, error: "busy" };

  const session = hash(input.key), publicId = newId();
  await q(
    `insert into orders (public_id, token_hash, plan_id, months, currency, amount, email, country, session_key, provider, user_id)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) on conflict (session_key) do nothing`,
    [publicId, hash(tokenOf({ public_id: publicId, email_fixed: false })), plan.id, plan.months, input.currency, amount, input.email, ctx.country, session, SHOP.provider, ctx.userId ?? null]);

  const [seen] = await q("select * from orders where session_key = $1", [session]);
  const known = { id: seen.public_id as string, token: tokenOf(seen) };
  if (isPaid(seen.status)) return { ok: false, error: "paid", ...known };
  if (seen.status === "expired") return { ok: false, error: "restart" };

  // An unfinished payment for something else has to be closed before a new one is made.
  // A crypto amount that has run out counts as something else too.
  const had = chainOf(seen), changed = seen.plan_id !== plan.id || seen.currency !== input.currency || seen.amount !== amount || (had?.coin ?? null) !== (input.coin ?? null) || (!!had?.until && had.until < Date.now());
  if (seen.status === "pending" && changed && seen.provider_payment_id) {
    try {
      const { state } = await pay.getStatus(seen.provider_payment_id);
      if (state !== "open" && state !== "failed" && state !== "refunded") return { ok: false, error: "checking", ...known };
      await pay.cancel(seen.provider_payment_id);
    } catch { return { ok: false, error: "down" }; }
  }

  const order = await tx(async (q) => {
    let [o] = await q("select * from orders where id = $1 for update", [seen.id]);
    const again = o.status === "failed" || (changed && o.status === "pending" && o.attempt === seen.attempt);
    if (o.status === "failed") o = await move(q, o.id, "pending");
    if (o.status !== "pending") return o;
    [o] = await q(
      `update orders set email = $2, plan_id = $3, months = $4, currency = $5, amount = $6, tried_at = now()
       ${again ? ", attempt = attempt + 1, provider_payment_id = null, fail_reason = null, crypto = $7" : ", crypto = coalesce(crypto, $7)"} where id = $1 returning *`,
      [o.id, input.email, plan.id, plan.months, input.currency, amount, input.coin ? JSON.stringify({ coin: input.coin }) : null]);
    return o;
  });
  if (order.status !== "pending") return { ok: false, error: isPaid(order.status) ? "paid" : "restart", ...known } as CheckoutOut;

  // The same address for every repeat, so nobody is shown two.
  const same = order.provider_payment_id ? chainOf(order) : null;
  if (same?.amount) return { ok: true, ...known, clientToken: "", amount: order.amount, currency: order.currency, chain: held(same)! };
  try {
    // The key is the same for every repeat of this attempt, so repeats return the same payment.
    const p = await pay.createPayment({ publicId: order.public_id, amount: order.amount, currency: order.currency, email: order.email }, `${order.public_id}-${order.attempt}`, { challenge: order.declines >= 3, coin: input.coin });
    if (!p) return { ok: false, error: "coin" };
    if (p.chain) {
      const [mine] = await q("update orders set provider_payment_id = $2, crypto = $4 where id = $1 and attempt = $3 and provider_payment_id is null returning id", [order.id, p.paymentId, order.attempt, JSON.stringify(p.chain)]);
      // Pressed twice at once: the first one's address counts for both.
      const chain = mine ? p.chain : chainOf((await q("select crypto from orders where id = $1", [order.id]))[0]);
      if (!chain?.amount) return { ok: false, error: "restart" };
      return { ok: true, ...known, clientToken: "", amount: order.amount, currency: order.currency, chain: held(chain)! };
    }
    await q("update orders set provider_payment_id = $2 where id = $1 and attempt = $3", [order.id, p.paymentId, order.attempt]);
    return { ok: true, ...known, clientToken: p.clientToken, amount: order.amount, currency: order.currency };
  } catch (e) {
    console.error("[pay] could not start a payment:", plainly(e));
    return { ok: false, error: "down" };
  }
}

/* ---------- what the payment company tells us ---------- */

async function gotPaid(q: Q, o: Row, p: { amount: number; currency: string; label?: string }) {
  if (isPaid(o.status)) return;
  if (o.status === "expired" && !o.crypto) { await q("update orders set hold_reason = 'Paid after it expired. Refund it with the payment company.' where id = $1", [o.id]); return; }
  if (o.status === "failed") await move(q, o.id, "pending");
  const right = p.amount === o.amount && p.currency.toUpperCase() === o.currency;
  const hours = SHOP.delivery.promiseHours;
  const paid = await move(q, o.id, "paid", {
    paid_at: new Date(), pay_label: p.label ?? null, fail_reason: null,
    promise_at: hours ? new Date(Date.now() + hours * 3_600_000) : null,
    hold_reason: right ? null : `Paid ${p.amount} ${p.currency}, but the order is ${o.amount} ${o.currency}`,
  });
  await enqueue(q, "receipt", o.id, {}, `receipt:${o.id}`);
  if (right) await prepare(q, paid);
}
/** What a code or link is known by once it's locked away. */
export const print = (text: string) => sign("stock", text);
/** Hands over what was bought. `sealed` is the code or link, already locked away. */
async function hand(q: Q, o: Row, method: string, sealed: string | null, who: string, mark: string | null = null) {
  const ends = new Date(); ends.setMonth(ends.getMonth() + o.months);
  await q("insert into deliveries (order_id, method, secret_encrypted, delivered_by, fingerprint) values ($1,$2,$3,$4,$5)", [o.id, method, sealed, who, mark]);
  await move(q, o.id, "delivered", { delivered_at: new Date(), ends_at: ends });
  await enqueue(q, "delivered", o.id, {}, `delivered:${o.id}`);
  await log(q, who, "Delivered", o.id);
}
/** What can wait on the shelf to go out by itself. Null when a person switches each plan on. */
export const shelf = () => (SHOP.delivery.method === "manual" ? null : SHOP.delivery.method ?? "code");
export const AUTO = "Automatic delivery";
/**
 * Sends waiting codes to paid orders, the oldest first. It runs after a payment is written down and never as part of it,
 * so nothing that goes wrong here can lose a payment. Held orders and open refund requests wait for a person.
 */
export async function serve() {
  const method = shelf();
  if (!method) return 0;
  const ready = await q(
    `select o.id from orders o where o.status = 'preparing' and o.hold_reason is null and exists (select 1 from stock s where s.plan_id = o.plan_id and s.method = $1 and s.used_at is null)
     and not exists (select 1 from refunds r where r.order_id = o.id and r.status = 'requested') order by o.paid_at limit 200`, [method]);
  let sent = 0;
  for (const { id } of ready) await tx(async (q) => {
    const [o] = await q("select * from orders where id = $1 and status = 'preparing' and hold_reason is null for update skip locked", [id]);
    const [c] = o ? await q("select id, secret_encrypted from stock where plan_id = $1 and method = $2 and used_at is null order by id limit 1 for update skip locked", [o.plan_id, method]) : [];
    if (!c) return;
    await hand(q, o, method, c.secret_encrypted, AUTO);
    await q("update stock set used_at = now(), order_id = $2, secret_encrypted = null where id = $1", [c.id, o.id]);
    sent++;
  }).catch((e) => console.error("[serve]", plainly(e)));
  return sent;
}
/** Work can start once we know everything we need. */
async function prepare(q: Q, o: Row) {
  if (o.status !== "paid" || o.hold_reason || (SHOP.delivery.method === "manual" && !o.account_email)) return;
  await move(q, o.id, "preparing", { preparing_at: new Date() });
}
/** Crypto on its way, or too little of it. Too little waits for a person, who is told once. */
async function gotSome(q: Q, o: Row, state: "seen" | "short", got?: string) {
  const c = chainOf(o);
  if (!c || isPaid(o.status) || (c.state === state && c.got === got)) return;
  await q("update orders set crypto = $2, hold_reason = $3 where id = $1", [o.id, JSON.stringify({ ...c, state, got }), state === "short" ? `Only ${got} of ${c.amount} ${coinOf(c.coin).code} arrived. Write to the buyer: send it back, or ask for the rest.` : null]);
}
async function gotFailed(q: Q, o: Row, reason = "declined") {
  if (o.status !== "pending") return;
  await move(q, o.id, "failed", { fail_reason: reason });
  await q("update orders set declines = declines + 1 where id = $1", [o.id]);
}

/** Stores an event once. The second copy of it changes nothing. */
export async function receive(e: ProviderEvent) {
  await q("insert into events (provider_event_id, type, payment_id, payload) values ($1,$2,$3,$4) on conflict (provider_event_id) do nothing", [e.id, e.type, e.paymentId, JSON.stringify(e)]);
}
/** Works through stored events for a payment. One that came too early stays until what it depends on arrives. */
export async function work(paymentId?: string) {
  const waiting = await q(`select id from events where processed_at is null ${paymentId ? "and payment_id = $1" : "and received_at > now() - interval '3 days'"} order by case type when 'succeeded' then 0 when 'failed' then 1 else 2 end, id limit 200`, paymentId ? [paymentId] : []);
  for (const { id } of waiting) await tx(async (q) => {
    const [row] = await q("select * from events where id = $1 and processed_at is null for update skip locked", [id]);
    if (!row) return;
    const e = (typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload) as ProviderEvent;
    const later = (why: string) => q("update events set error = $2 where id = $1", [id, why]);
    let [o] = await q("select * from orders where provider_payment_id = $1 for update", [e.paymentId]);
    // Sent to an address from before the buyer changed their mind. It is still their money, and their order.
    if (!o && e.ref && (e.type === "succeeded" || e.type === "short")) {
      [o] = await q("select * from orders where public_id = $1 for update", [e.ref]);
      if (o && (isPaid(o.status) || e.type === "short")) { await q("update orders set hold_reason = $2 where id = $1", [o.id, `Crypto also arrived at an earlier address (payment ${e.paymentId.slice(3)}). Send it back.`]); await q("update events set processed_at = now(), order_id = $2, error = null where id = $1", [id, o.id]); return; }
      if (o) [o] = await q("update orders set provider_payment_id = $2, crypto = $3 where id = $1 returning *", [o.id, e.paymentId, JSON.stringify({ coin: COINS.find((c) => e.label?.endsWith(c.name))?.id ?? "usdc" })]);
    }
    if (!o) return void (await later("No order has this payment"));
    if (e.type === "succeeded") await gotPaid(q, o, e);
    else if (e.type === "failed") await gotFailed(q, o, e.reason);
    else if (e.type === "seen" || e.type === "short") await gotSome(q, o, e.type, e.got);
    else if (e.type === "noted") { /* nothing has moved yet */ }
    else {
      if (!isPaid(o.status)) return void (await later("Waiting for the payment itself"));
      if (e.type === "refunded") await gotRefund(q, o, e.amount > 0 && e.amount < o.amount ? e.amount : o.amount);
      else if (o.status !== "refunded" && o.status !== "disputed") await move(q, o.id, "disputed", { hold_reason: "The buyer disputed this with their bank" });
    }
    await q("update events set processed_at = now(), order_id = $2, error = null where id = $1", [id, o.id]);
  }).catch((e) => console.error("[events]", plainly(e)));
  if (waiting.length) await serve();
}
/** `amount` is what went back: all of it, or the part for the time that wasn't used. */
async function gotRefund(q: Q, o: Row, amount: number = o.amount) {
  if (o.status === "refunded") return;
  await move(q, o.id, "refunded", { refunded_at: new Date(), hold_reason: null });
  const open = await q("update refunds set status = 'sent', amount = $2 where order_id = $1 and status = 'requested' returning id", [o.id, amount]);
  if (!open.length) await q("insert into refunds (order_id, amount, reason, status) values ($1,$2,'Sent by us','sent')", [o.id, amount]);
  await enqueue(q, "refunded", o.id, {}, `refunded:${o.id}`);
}

/** Asks the payment company directly. Used when a webhook is late or never comes. */
export async function settle(o: Row, giveUp = false) {
  if (o.status !== "pending") return;
  // Someone may be typing the address into a wallet right now, so crypto gets an hour more than its amount holds.
  const c = chainOf(o);
  if (c?.until && c.until + 3_600_000 > Date.now()) giveUp = false;
  if (!o.provider_payment_id) { if (giveUp) await tx((q) => move(q, o.id, "expired")); return; }
  let s: PaymentStatus = await pay.getStatus(o.provider_payment_id);
  if ((s.state === "open" || s.state === "short") && giveUp) { await pay.cancel(o.provider_payment_id); s = await pay.getStatus(o.provider_payment_id); if (s.state !== "succeeded") return void (await tx((q) => move(q, o.id, "expired"))); }
  await tx(async (q) => {
    const [now] = await q("select * from orders where id = $1 for update", [o.id]);
    if (now.provider_payment_id !== o.provider_payment_id) return;
    if (s.state === "succeeded") await gotPaid(q, now, s); else if (s.state === "failed") await gotFailed(q, now, s.reason);
    else if (s.state === "processing" || s.state === "short") await gotSome(q, now, s.state === "short" ? "short" : "seen", s.got);
  });
  if (s.state === "succeeded") await serve();
}

/* ---------- the buyer's own view ---------- */

export async function find(publicId: string, token: string | null) {
  if (!token || !/^[2-9A-Z]{10}$/.test(publicId)) return null;
  const [o] = await q("select * from orders where public_id = $1", [publicId]);
  return o && same(hash(token), o.token_hash) ? o : null;
}
const asked = new Map<number, number>();
/** While nothing has arrived, a waiting buyer makes us ask the payment company, at most every two seconds. A network is slower, so fifteen. */
export async function fresh(o: Row) {
  if (o.status !== "pending" || Date.now() - new Date(o.tried_at).getTime() < 2500 || Date.now() - (asked.get(o.id) ?? 0) < (o.crypto ? 15_000 : 2000)) return o;
  asked.set(o.id, Date.now());
  if (asked.size > 5000) asked.clear();
  await settle(o).catch((e) => console.error("[settle]", plainly(e)));
  return (await q("select * from orders where id = $1", [o.id]))[0];
}
/** Four digits only the buyer knows. "Apple Pay" is too easy to guess, so then a person sorts it out. The page is never told what the answer is. */
const canFix = (o: Row) => isPaid(o.status) && !o.email_fixed && !o.delivered_at && /^card \d{4}$/.test(o.pay_label ?? "");
export async function view(o: Row) {
  const [d] = await q("select * from deliveries where order_id = $1", [o.id]), [r] = await q("select status, reason, amount from refunds where order_id = $1 order by id desc limit 1", [o.id]);
  return {
    chain: o.status === "pending" ? held(chainOf(o)) : null, coin: chainOf(o)?.coin ?? null,
    id: o.public_id as string, status: o.status as Status, plan: o.plan_id as PlanId, months: o.months as number,
    total: price(o.amount, o.currency), email: o.email as string, reason: o.fail_reason as string | null,
    paidAt: o.paid_at as Date | null, preparingAt: o.preparing_at as Date | null, deliveredAt: o.delivered_at as Date | null, promiseAt: o.promise_at as Date | null, endsAt: o.ends_at as Date | null,
    held: !!o.hold_reason, statement: fill(SHOP.legalName, "business name"), method: SHOP.delivery.method,
    needsAccount: SHOP.delivery.method === "manual" && isPaid(o.status) && !o.account_email && o.status !== "refunded",
    canFixEmail: canFix(o), wrongEmail: isPaid(o.status) && !o.delivered_at && !canFix(o),
    secret: o.status === "delivered" && d?.secret_encrypted ? unseal(d.secret_encrypted) : null, deliveredBy: d?.method ?? null,
    refund: (r?.status ?? null) as "requested" | "sent" | "declined" | null, back: r?.status === "sent" ? price(r.amount, o.currency) : null, reminders: o.reminders as boolean,
    // Never the digits: they prove who paid when the email address is corrected.
    paidWith: (o.pay_label as string | null)?.replace(/^card\b.*/, "card") ?? null, gift: giftOf(o), canReview: canReview(o), review: await reviewOf(o),
  };
}
export type OrderView = Awaited<ReturnType<typeof view>>;

export async function setAccount(o: Row, email: string) {
  await tx(async (q) => { const [n] = await q("update orders set account_email = $2 where id = $1 and delivered_at is null returning *", [o.id, email]); if (n) await prepare(q, n); });
  await serve();
}
/** Once, and only for someone who knows how the order was paid. */
export async function fixEmail(o: Row, email: string, proof: string): Promise<"ok" | "proof" | "used" | "busy"> {
  if (!canFix(o)) return "used";
  if (!(await under(`fix:${o.public_id}`, 5, 24 * 60))) return "busy";
  if (!same(proof.trim(), String(o.pay_label).slice(5))) return "proof";
  await tx(async (q) => { await q("update orders set email = $2, email_fixed = true, token_hash = $3 where id = $1", [o.id, email, hash(tokenOf({ ...o, email_fixed: true }))]); await enqueue(q, "receipt", o.id, {}, `receipt:${o.id}:fixed`); });
  return "ok";
}
/** Crypto can only go back to an address the buyer gives us. Exchanges often send from one that isn't theirs. */
export const needsAddress = (o: Row, to: string) => { const c = chainOf(o); return !!c && !coinOf(c.coin).address.test(to); };
export async function askRefund(o: Row, reason: string, note: string, to = "") {
  if (!isPaid(o.status) || o.status === "refunded") return false;
  const c = chainOf(o);
  if (c) note = `Send ${coinOf(c.coin).name} on ${coinOf(c.coin).net} to ${to}${note ? `\n${note}` : ""}`;
  await tx(async (q) => {
    const made = await q("insert into refunds (order_id, amount, reason, note) values ($1,$2,$3,$4) on conflict do nothing returning id", [o.id, o.amount, reason, note || null]);
    if (made.length) await enqueue(q, "refund_asked", o.id, {}, `refund_asked:${made[0].id}`);
  });
  return true;
}
export const setReminders = (o: Row, on: boolean) => q("update orders set reminders = $2 where id = $1", [o.id, on]);

/* ---------- a signed-in buyer ---------- */

/** Bought while signed in, or with the address Google confirmed is theirs. */
export async function ordersOf(userId: string, email: string) {
  const rows = await q("select * from orders where (user_id = $1 or lower(email) = lower($2)) and paid_at is not null order by id desc limit 50", [userId, email]);
  return rows.map((o) => ({ id: o.public_id as string, status: o.status as Status, plan: o.plan_id as PlanId, total: price(o.amount, o.currency), paidAt: o.paid_at as Date, startsAt: o.delivered_at as Date | null, endsAt: o.ends_at as Date | null, reminders: o.reminders as boolean, href: linkTo(o) }));
}
export type MyOrder = Awaited<ReturnType<typeof ordersOf>>[number];
/** What stayed with the shop from an order called `o`: what was paid, less what went back. */
export const KEPT = "(o.amount - coalesce((select sum(r.amount) from refunds r where r.order_id = o.id and r.status = 'sent'), 0))";
/** For the main account: everyone who has bought, with or without an account. The best customers first, or the latest. */
export async function buyers(find: string, by: "spent" | "last" = "last") {
  const rows = await q(
    `with known as (select distinct on (lower(email)) lower(email) as e, user_id as id from orders where user_id is not null and paid_at is not null order by lower(email), id desc)
     select (array_agg(coalesce(o.user_id, k.id) order by o.id desc))[1] as person, (array_agg(o.email order by o.id desc))[1] as email, count(*)::int as n, max(o.paid_at) as last,
       (array_agg(o.country order by o.id desc) filter (where o.country is not null))[1] as country, o.currency, sum(${KEPT})::float8 as spent, bool_or(o.status = 'delivered' and o.ends_at > now()) as running
     from orders o left join known k on k.e = lower(o.email) where o.paid_at is not null and ($1 = '' or strpos(lower(o.email), lower($1)) > 0) group by coalesce(o.user_id::text, k.id::text, lower(o.email)), o.currency order by ${by === "spent" ? "spent" : "last"} desc limit 200`, [find.trim()]);
  return rows.map(({ spent, currency, ...r }) => ({ ...r, spent: price(spent, currency) })) as { person: string | null; email: string; n: number; last: string; country: string | null; spent: string; running: boolean }[];
}
/** How much these people have bought, for the list of customers. By account, or by the address they gave. */
export async function bought(people: { id: string; email: string }[]) {
  const out = new Map<string, { n: number; spent: string }>();
  if (!people.length) return out;
  const rows = await q(
    `select p.id, o.currency, count(*)::int as n, sum(${KEPT})::float8 as spent from unnest($1::uuid[], $2::text[]) as p(id, email)
     join orders o on (o.user_id = p.id or lower(o.email) = p.email) and o.paid_at is not null group by 1, 2 order by 3 desc`, [people.map((p) => p.id), people.map((p) => p.email.toLowerCase())]);
  for (const r of rows) { const had = out.get(r.id); out.set(r.id, { n: (had?.n ?? 0) + r.n, spent: [had?.spent, price(r.spent, r.currency)].filter(Boolean).join(" + ") }); }
  return out;
}
/** Emails someone the links to their paid orders. Nobody on the page learns whether there were any. */
export async function sendLinks(email: string) {
  const rows = await q("select public_id, email_fixed from orders where lower(email) = lower($1) and paid_at is not null order by id desc limit 10", [email]);
  if (rows.length) await enqueue(q, "links", null, { to: email, orders: rows.map((o) => ({ public_id: o.public_id, email_fixed: o.email_fixed })) });
}
/** The shop keeps its record of the sale, without saying whose account it was. */
export const unlink = (userId: string) => q("update orders set user_id = null where user_id = $1", [userId]);

/* ---------- the desk ---------- */

const unused = (o: Row) => (o.status === "delivered" && o.delivered_at && o.ends_at ? unusedPart(o.amount, +new Date(o.delivered_at), +new Date(o.ends_at), Date.now()) : null);

export const log = (q: Q, who: string, action: string, id: number | null) => q("insert into desk_log (who, action, order_id) values ($1,$2,$3)", [who, action, id]);
export const deskLog = (who: string, action: string) => log(q, who, action, null);

/** Orders a person has to do something about: not delivered yet, held, or with a refund request. A dispute is settled with the bank, so it isn't one of them. */
export const WAITS = "(o.status in ('paid', 'preparing') or exists (select 1 from refunds r where r.order_id = o.id and r.status = 'requested') or (o.hold_reason is not null and o.status in ('pending', 'failed', 'expired', 'delivered')))";
export async function deskList(find: string) {
  const term = find.trim();
  return shown(term
    ? await q("select * from orders where public_id = upper($1) or lower(email) = lower($1) order by id desc limit 50", [term])
    : await q(`select o.* from orders o where ${WAITS} order by o.promise_at nulls last, o.paid_at limit 200`));
}
export type DeskOrder = Awaited<ReturnType<typeof shown>>[number];
/** Orders the way the people who handle them see them. */
export async function shown(rows: Row[]) {
  const ids = rows.map((r) => r.id);
  const asks = ids.length ? await q("select order_id, reason, note from refunds where status = 'requested' and order_id = any($1)", [ids]) : [];
  const logs = ids.length ? await q("select order_id, who, action, at from desk_log where order_id = any($1) order by id desc", [ids]) : [];
  return rows.map((o) => ({
    id: o.public_id as string, status: o.status as Status, plan: o.plan_id as PlanId, total: price(o.amount, o.currency), email: o.email as string, account: o.account_email as string | null, country: o.country as string | null,
    paidAt: o.paid_at as Date | null, promiseAt: o.promise_at as Date | null, hold: o.hold_reason as string | null, coin: o.crypto ? coinOf(chainOf(o)!.coin).name : null,
    part: ((n) => (n === null ? null : price(n, o.currency)))(unused(o)),
    refund: asks.find((a) => a.order_id === o.id) as { reason: string; note: string | null } | undefined,
    log: logs.filter((l) => l.order_id === o.id).slice(0, 6).map((l) => ({ who: l.who as string, action: l.action as string, at: l.at as Date })),
  }));
}
export async function deskAct(who: string, publicId: string, act: "deliver" | "refund" | "part" | "decline" | "resend" | "release", text: string): Promise<string | null> {
  const [o] = await q("select * from orders where public_id = $1", [publicId]);
  if (!o) return "No order has this number.";
  if (act === "deliver") {
    const method = SHOP.delivery.method ?? "code";
    const stopped = (o: Row) => (o.hold_reason ? "This order is on hold. Release it first." : o.status !== "preparing" ? `An order that is ${o.status} can't be delivered.` : null), no = stopped(o);
    if (no) return no;
    if (method !== "manual" && !text) return "Paste the code or link first.";
    if (method === "link" && !/^https:\/\//.test(text)) return "The link has to start with https://";
    const mark = text ? print(text) : null;
    return tx(async (q) => {
      // Someone else may have delivered or refunded it a moment ago.
      const late = stopped((await q("select * from orders where id = $1 for update", [o.id]))[0]);
      if (late) return late;
      // A code works once, so it never goes to two buyers: not after someone else had it, and not again from the shelf.
      if (method === "code" && (await q("select 1 from stock where fingerprint = $1 and used_at is not null union all select 1 from deliveries where fingerprint = $1", [mark])).length) return "This code has already gone to another order.";
      if (mark) await q("update stock set used_at = now(), order_id = $2, secret_encrypted = null where fingerprint = $1 and used_at is null", [mark, o.id]);
      await hand(q, o, method, text ? seal(text) : null, who, method === "code" ? mark : null);
      return null;
    }).catch((e) => { if (e?.code === "23505" && /fingerprint/.test(e.constraint ?? e.message)) return "This code has already gone to another order."; throw e; });
  } else if (act === "refund" || act === "part") {
    if (!isPaid(o.status) || o.status === "refunded" || !o.provider_payment_id) return `An order that is ${o.status} can't be refunded here.`;
    const amount = act === "part" ? unused(o) : (o.amount as number);
    if (amount === null) return "This order has no unused time to refund.";
    try { await pay.refund(o.provider_payment_id, amount, `refund-${o.public_id}`); } catch { return "The payment company didn't confirm the refund. Pressing again is safe."; }
    await tx(async (q) => { const [n] = await q("select * from orders where id = $1 for update", [o.id]); await gotRefund(q, n, amount); await log(q, who, `Refunded ${price(amount, o.currency)}`, o.id); });
  } else if (act === "decline") {
    if (!text) return "Say why first. The buyer gets your words by email.";
    const done = await tx(async (q) => {
      const [r] = await q("update refunds set status = 'declined' where order_id = $1 and status = 'requested' returning id", [o.id]);
      if (!r) return false;
      await enqueue(q, "refund_no", o.id, { text }, `refund_no:${r.id}`); await log(q, who, "Said no to a refund", o.id);
      return true;
    });
    if (!done) return "Nobody is asking for a refund on this order.";
    await serve(); // it waited for this answer
  } else if (act === "resend") {
    const kind = o.status === "delivered" ? "delivered" : o.status === "refunded" ? "refunded" : isPaid(o.status) ? "receipt" : null;
    if (!kind) return "There is no email to send yet.";
    await tx(async (q) => { await enqueue(q, kind, o.id, {}); await log(q, who, `Sent the ${kind} email again`, o.id); });
  } else {
    if (!o.hold_reason || o.status === "disputed" || o.status === "refunded") return "This order can't be released.";
    await tx(async (q) => { const [n] = await q("update orders set hold_reason = null where id = $1 returning *", [o.id]); await prepare(q, n); await log(q, who, "Released from hold", o.id); });
    await serve();
  }
  return null;
}
