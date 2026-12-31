import { PLAN_IDS, type CurrencyCode, type PlanId } from "@/config";
import { planOf, price } from "@/shop/money";
import { claims } from "./auth.server";
import { why, type Editor } from "./cms.server";
import { q, tx, type Row } from "./db.server";
import { APART, seal, unseal } from "./env.server";
import { email, json, z } from "./http.server";
import { nudge } from "./jobs.server";
import { flush } from "./measure.server";
import { KEPT, WAITS, buyers, deskList, deskLog, log, print, serve, shelf, shown, type Status } from "./orders.server";
import { enqueue } from "./outbox.server";
import { REASONS, allReviews, hide } from "./reviews.server";
import { named } from "./staff.server";
import { supa } from "./supa.server";

/*
  The dashboard: how the shop is doing, and the work that waits. The orders are in the shop's own database, which can't
  tell who is asking, so every question first goes to the accounts database, which knows the main account and refuses
  everyone else. A practice shop on Vercel has no orders of its own, and its answers say so instead of guessing.
*/

/* ---------- which days ---------- */
export const RANGES = ["today", "yesterday", "7", "30", "90", "year"] as const;
export type Range = (typeof RANGES)[number];
type Step = "hour" | "day" | "month";
const DAY = "date_trunc('day', n)";
/** Where a range starts and ends on the owner's own clock, how far back the one before it lies, and how finely it is drawn. */
const SPAN: Record<Range, { from: string; to: string; back: string; step: Step; last?: string }> = {
  today: { from: DAY, to: "n", back: "1 day", step: "hour", last: `${DAY} + interval '23 hours'` },
  yesterday: { from: `${DAY} - interval '1 day'`, to: DAY, back: "1 day", step: "hour", last: `${DAY} - interval '1 hour'` },
  7: { from: `${DAY} - interval '6 days'`, to: "n", back: "7 days", step: "day" },
  30: { from: `${DAY} - interval '29 days'`, to: "n", back: "30 days", step: "day" },
  90: { from: `${DAY} - interval '89 days'`, to: "n", back: "90 days", step: "day" },
  year: { from: "date_trunc('month', n) - interval '11 months'", to: "n", back: "12 months", step: "month" },
};
const KEY = `'YYYY-MM-DD"T"HH24:MI'`;
type Span = { tz: string; from: Date; to: Date; was: Date; until: Date; keys: string[]; before: string[]; step: Step };
async function span(range: Range, tz: string): Promise<Span> {
  const s = SPAN[range];
  const ask = (zone: string) => q(
    `with c as (select now() at time zone $1 as n), x as (select ${s.from} as a, ${s.to} as b, date_trunc('${s.step}', ${s.last ?? "n"}) as z from c)
     select a at time zone $1 as f, least(b at time zone $1, now()) as t, (a - interval '${s.back}') at time zone $1 as pf, (b - interval '${s.back}') at time zone $1 as pt,
       (select array_agg(to_char(g, ${KEY}) order by g) from generate_series(a, z, interval '1 ${s.step}') g) as keys,
       (select array_agg(to_char(g - interval '${s.back}', ${KEY}) order by g) from generate_series(a, z, interval '1 ${s.step}') g) as before from x`, [zone]);
  // A clock the database doesn't know: it counts in UTC then.
  const [r] = await ask(tz).catch(() => { tz = "UTC"; return ask(tz); });
  return { tz, from: r.f, to: r.t, was: r.pf, until: r.pt, keys: r.keys, before: r.before, step: s.step };
}

/* ---------- how the shop is doing ---------- */
export type Sum = { n: number; money: number; back: number; fought: number };
export type Part = Sum & { key: string };
export type Point = { at: string; n: number | null; money: number | null; was: string; wasN: number; wasMoney: number };
export type Look = { practice: boolean; currency: CurrencyCode | null; currencies: CurrencyCode[]; countries: string[]; now: Sum; before: Sum; step: Step; points: Point[]; plans: Part[]; places: Part[]; ways: Part[] };
const NONE: Sum = { n: 0, money: 0, back: 0, fought: 0 };
const FOUGHT = "(o.status = 'disputed' or exists (select 1 from events e where e.order_id = o.id and e.type = 'disputed'))";
/** Money is what was paid. How many of those orders went back or were disputed since is counted beside it. */
const SUMS = `count(*)::int as n, coalesce(sum(o.amount), 0)::float8 as money, count(*) filter (where o.refunded_at is not null)::int as back, count(*) filter (where ${FOUGHT})::int as fought`;
const sums = (r?: Row): Sum => (r ? { n: r.n, money: r.money, back: r.back, fought: r.fought } : NONE);

/** Money in different currencies is never added up. Left open, it is the one most orders were paid in. */
async function currencyOf(want: string | undefined) {
  const rows = await q("select currency, count(*)::int as n from orders where paid_at is not null group by 1 order by 2 desc, 1");
  const all = rows.map((r) => r.currency as CurrencyCode);
  return { all, one: all.find((c) => c === want) ?? all[0] ?? null };
}
async function look(a: { range: Range; tz: string; plan: PlanId | null; country: string | null; currency?: string }): Promise<Look> {
  const s = await span(a.range, a.tz);
  const empty = s.keys.map((at, i): Point => ({ at, n: 0, money: 0, was: s.before[i], wasN: 0, wasMoney: 0 }));
  const { all, one } = await currencyOf(a.currency);
  if (!one) return { practice: false, currency: null, currencies: [], countries: [], now: NONE, before: NONE, step: s.step, points: empty, plans: [], places: [], ways: [] };
  const only = "o.currency = $1 and ($2::text is null or o.plan_id = $2) and ($3::text is null or o.country = $3)", base = [one, a.plan, a.country];
  const inside = `${only} and o.paid_at >= $4 and o.paid_at < $5`, here = [...base, s.from, s.to];
  const part = async (what: string) => (await q(`select ${what} as key, ${SUMS} from orders o where ${inside} group by 1 order by 3 desc, 2 desc, 1 limit 60`, here)).map((r): Part => ({ key: r.key, ...sums(r) }));
  const [drawn, [now], [before], places, plans, ways, lands] = await Promise.all([
    q(`select to_char(date_trunc('${s.step}', o.paid_at at time zone $4), ${KEY}) as k, count(*)::int as n, sum(o.amount)::float8 as money from orders o where ${only} and o.paid_at >= $5 and o.paid_at < $6 group by 1`, [...base, s.tz, s.was, s.to]),
    q(`select ${SUMS} from orders o where ${inside}`, here),
    q(`select ${SUMS} from orders o where ${inside}`, [...base, s.was, s.until]),
    part("coalesce(o.country, '')"), part("o.plan_id"), part("coalesce(btrim(regexp_replace(o.pay_label, '[0-9 ]+$', '')), '')"),
    q("select country, count(*)::int as n from orders where paid_at is not null and country is not null group by 1 order by 2 desc, 1 limit 200"),
  ]);
  const at = new Map(drawn.map((r) => [r.k as string, r]));
  // Hours and days that haven't come yet are left open, not drawn as nothing sold.
  const [clock] = await q(`select to_char(now() at time zone $1, ${KEY}) as k`, [s.tz]);
  return {
    practice: false, currency: one, currencies: all, countries: lands.map((r) => r.country), now: sums(now), before: sums(before), step: s.step, plans, places, ways,
    points: s.keys.map((k, i) => { const x = at.get(k), p = at.get(s.before[i]), ahead = k > clock.k; return { at: k, n: ahead ? null : x?.n ?? 0, money: ahead ? null : x?.money ?? 0, was: s.before[i], wasN: p?.n ?? 0, wasMoney: p?.money ?? 0 }; }),
  };
}

/* ---------- what waits for a person ---------- */
export type Todo = { practice: boolean; /** The main account's own email. */ who: string; unread: number; /** Every order in the waiting list. */ waiting: number; deliver: number; late: number; account: number; held: number; refunds: number; disputes: number; ending: number; unsent: number; low: { plan: PlanId; left: number }[] };
const SAME = "(n.user_id = o.user_id or lower(n.email) = lower(o.email))";
/** They have bought another plan since. */
const AGAIN = `exists (select 1 from orders n where n.id > o.id and n.paid_at is not null and n.status <> 'refunded' and ${SAME})`;
async function todo(who: string, unread: number): Promise<Todo> {
  const [r] = await q(`select count(*) filter (where ${WAITS})::int as waiting, count(*) filter (where o.status = 'preparing' and o.hold_reason is null)::int as deliver, count(*) filter (where o.status in ('paid', 'preparing') and o.hold_reason is null and o.promise_at < now())::int as late,
      count(*) filter (where o.status = 'paid' and o.hold_reason is null)::int as account, count(*) filter (where o.hold_reason is not null and o.status not in ('disputed', 'refunded'))::int as held,
      count(*) filter (where o.status = 'disputed' and exists (select 1 from events e where e.order_id = o.id and e.type = 'disputed' and e.received_at > now() - interval '90 days'))::int as disputes from orders o where o.status in ('paid', 'preparing', 'disputed') or ${WAITS}`);
  const [f] = await q("select count(*)::int as n from refunds where status = 'requested'"), [u] = await q("select count(*)::int as n from outbox where sent_at is null and next_try_at is null");
  const [e] = await q(`select count(*)::int as n from orders o where o.status = 'delivered' and o.ends_at > now() and o.ends_at < now() + interval '7 days' and not ${AGAIN}`);
  const low = shelf() ? await q("select plan_id as plan, count(*) filter (where used_at is null)::int as left from stock where method = $1 group by 1 having count(*) filter (where used_at is null) <= 3 order by 2", [shelf()]) : [];
  return { practice: false, who, unread, ...(r as Pick<Todo, "waiting" | "deliver" | "late" | "account" | "held" | "disputes">), refunds: f.n, unsent: u.n, ending: e.n, low: low as Todo["low"] };
}

/* ---------- orders ---------- */
export const SHOWS = ["waiting", "all", "delivered", "refunded", "disputed", "unpaid"] as const;
export type Show = (typeof SHOWS)[number];
export type OrderRow = { id: string; email: string; plan: PlanId; total: string; amount: number; currency: string; country: string | null; status: Status; at: string; paidAt: string | null; deliveredAt: string | null; endsAt: string | null; why: string | null };
const WHICH: Record<Exclude<Show, "waiting">, string> = { all: "o.paid_at is not null", delivered: "o.status = 'delivered'", refunded: "o.status = 'refunded'", disputed: FOUGHT, unpaid: "o.paid_at is null" };
async function orders(a: { show: Show; find: string; exact: boolean; skip: number; take: number }) {
  if (a.show === "waiting") return { waiting: await deskList(""), orders: [], total: 0 };
  const term = a.find.trim(), where = `${WHICH[a.show]} and ${a.exact ? "lower(o.email) = lower($1)" : `($1 = '' or strpos(lower(o.email), lower($1)) > 0 or strpos(lower(coalesce(o.account_email, '')), lower($1)) > 0 or strpos(o.public_id, upper($1)) > 0)`}`;
  const [[c], rows] = await Promise.all([q(`select count(*)::int as n from orders o where ${where}`, [term]), q(`select o.* from orders o where ${where} order by coalesce(o.paid_at, o.created_at) desc, o.id desc offset $2 limit $3`, [term, a.skip, a.take])]);
  return { waiting: [], total: c.n as number, orders: rows.map(row) };
}
const row = (o: Row): OrderRow => ({ id: o.public_id, email: o.email, plan: o.plan_id, total: price(o.amount, o.currency), amount: o.amount, currency: o.currency, country: o.country, status: o.status, at: o.paid_at ?? o.created_at, paidAt: o.paid_at, deliveredAt: o.delivered_at, endsAt: o.ends_at, why: o.fail_reason });
export type OneOrder = NonNullable<Awaited<ReturnType<typeof one>>>;
/** Everything about one order that helps to answer a question about it. Never the code itself, nor the buyer's own link. */
async function one(id: string) {
  const [o] = await q("select * from orders where public_id = $1", [id]);
  if (!o) return null;
  const [[card], mails, money, others] = await Promise.all([
    shown([o]),
    q("select kind, sent_at, next_try_at, created_at from outbox where order_id = $1 order by id", [o.id]),
    q("select amount, reason, note, status, created_at from refunds where order_id = $1 order by id", [o.id]),
    q("select * from orders n where n.id <> $1 and n.paid_at is not null and (n.user_id = $2 or lower(n.email) = lower($3)) order by n.id desc limit 20", [o.id, o.user_id, o.email]),
  ]);
  return {
    card, person: o.user_id as string | null, pay: o.pay_label as string | null, declines: o.declines as number, fail: o.fail_reason as string | null,
    times: { ordered: o.created_at, paid: o.paid_at, preparing: o.preparing_at, delivered: o.delivered_at, refunded: o.refunded_at, ends: o.ends_at } as Record<"ordered" | "paid" | "preparing" | "delivered" | "refunded" | "ends", string | null>,
    mails: mails.map((m) => ({ kind: m.kind as string, at: (m.sent_at ?? m.created_at) as string, state: (m.sent_at ? "sent" : m.next_try_at ? "going" : "failed") as "sent" | "going" | "failed" })),
    money: money.map((r) => ({ total: price(r.amount, o.currency), reason: r.reason as string, note: r.note as string | null, status: r.status as "requested" | "sent" | "declined", at: r.created_at as string })),
    others: others.map(row),
  };
}

/* ---------- plans that end ---------- */
export type Ending = { id: string; person: string | null; email: string; plan: PlanId; total: string; endsAt: string; reminders: boolean; reminded: "" | "sent" | "going" | "failed"; remindedAt: string | null };
async function renewals(show: "soon" | "ended") {
  const when = show === "soon" ? "o.ends_at > now() and o.ends_at < now() + interval '30 days'" : "o.ends_at <= now() and o.ends_at > now() - interval '60 days'";
  const [rows, [r]] = await Promise.all([
    q(`select o.*, m.sent_at as m_sent, m.next_try_at as m_next, m.id as m_id from orders o left join lateral (select x.id, x.sent_at, x.next_try_at from outbox x where x.order_id = o.id and x.kind = 'reminder' order by x.id desc limit 1) m on true
       where o.status = 'delivered' and ${when} and not ${AGAIN} order by o.ends_at ${show === "soon" ? "" : "desc"} limit 300`),
    q(`select count(*)::int as ended, count(*) filter (where ${AGAIN})::int as again from orders o where o.status = 'delivered' and o.ends_at <= now() and o.ends_at > now() - interval '90 days'`),
  ]);
  return {
    ended: r.ended as number, again: r.again as number,
    list: rows.map((o): Ending => ({ id: o.public_id, person: o.user_id, email: o.email, plan: o.plan_id, total: price(o.amount, o.currency), endsAt: o.ends_at, reminders: o.reminders, reminded: o.m_id ? (o.m_sent ? "sent" : o.m_next ? "going" : "failed") : "", remindedAt: o.m_sent })),
  };
}
/** One reminder a plan, whoever sends it first: the owner here, or the shop by itself a week before. */
async function remind(who: string, id: string): Promise<string | null> {
  return tx(async (q) => {
    const [o] = await q("select * from orders where public_id = $1 and status = 'delivered' and ends_at > now() and ends_at < now() + interval '30 days' for update", [id]);
    if (!o) return "This plan doesn't end in the next 30 days.";
    if (!o.reminders) return "They asked not to be reminded.";
    const once = `reminder:${o.id}`;
    if ((await q("select 1 from outbox where once = $1", [once])).length) return "They already have a reminder for this plan.";
    await enqueue(q, "reminder", o.id, {}, once); await log(q, who, "Sent a reminder", o.id);
    return null;
  });
}

/* ---------- where buyers stop ---------- */
export type Flow = { opened: number; pressed: number; paid: number; seconds: number | null; wallet: number; crypto: number; declines: { reason: string; n: number }[]; left: { field: string; n: number }[]; parts: Record<"plan" | "device" | "country", { key: string; opened: number; paid: number }[]> };
async function flow(days: number, plan: PlanId | null): Promise<Flow> {
  await flush();
  const inside = "at > now() - $1 * interval '1 day' and ($2::text is null or plan = $2)", v = [days, plan];
  const part = async (what: string) => (await q(`select coalesce(${what}, '') as key, count(*) filter (where name = 'plan_opened')::int as opened, count(*) filter (where name = 'paid')::int as paid from measures where ${inside} group by 1 having count(*) filter (where name = 'plan_opened') > 0 order by 2 desc, 1 limit 12`, v)) as { key: string; opened: number; paid: number }[];
  const [[r], declines, left, byPlan, device, country] = await Promise.all([
    q(`select count(*) filter (where name = 'plan_opened')::int as opened, count(*) filter (where name = 'pay_pressed')::int as pressed, count(*) filter (where name = 'paid')::int as paid, count(*) filter (where name = 'paid' and method = 'wallet')::int as wallet, count(*) filter (where name = 'paid' and method = 'crypto')::int as crypto,
        (percentile_cont(0.5) within group (order by seconds) filter (where name = 'paid'))::int as seconds from measures where ${inside}`, v),
    q(`select coalesce(reason, 'other') as reason, count(*)::int as n from measures where name = 'declined' and ${inside} group by 1 order by 2 desc, 1 limit 8`, v),
    q(`select coalesce(reason, 'nothing') as field, count(*)::int as n from measures where name = 'closed' and ${inside} group by 1 order by 2 desc, 1 limit 8`, v),
    part("plan"), part("device"), part("country"),
  ]);
  return { ...(r as Pick<Flow, "opened" | "pressed" | "paid" | "wallet" | "crypto" | "seconds">), declines: declines as Flow["declines"], left: left as Flow["left"], parts: { plan: byPlan, device, country } };
}

/* ---------- what is left over ---------- */
export type Sold = { plan: PlanId; n: number; money: number; back: number; delivered: number };
/** Per plan: how many were paid for, what came in, what went back, and how many the shop had to pay for itself. */
async function sold(range: Range, tz: string, want?: string) {
  const s = await span(range, tz), { all, one: currency } = await currencyOf(want);
  const rows = currency ? await q(`select o.plan_id as plan, count(*)::int as n, sum(o.amount)::float8 as money, sum(o.amount - ${KEPT})::float8 as back, count(*) filter (where o.delivered_at is not null)::int as delivered from orders o where o.currency = $1 and o.paid_at >= $2 and o.paid_at < $3 group by 1`, [currency, s.from, s.to]) : [];
  return { currency, currencies: all, sold: rows as Sold[] };
}

/* ---------- codes that go out by themselves ---------- */
export type Shelf = { method: "code" | "link" | null; plans: { plan: PlanId; left: number; sent: number; waiting: number }[] };
async function shelves(): Promise<Shelf> {
  const method = shelf();
  if (!method) return { method, plans: [] };
  const rows = await q("select plan_id, count(*) filter (where used_at is null)::int as left, count(*) filter (where used_at > now() - interval '30 days')::int as sent from stock where method = $1 group by 1", [method]);
  const due = await q("select plan_id, count(*)::int as n from orders where status = 'preparing' and hold_reason is null group by 1");
  return { method, plans: PLAN_IDS.map((plan) => { const r = rows.find((x) => x.plan_id === plan); return { plan, left: r?.left ?? 0, sent: r?.sent ?? 0, waiting: due.find((x) => x.plan_id === plan)?.n ?? 0 }; }) };
}
async function stockUp(who: string, plan: PlanId, text: string): Promise<{ error: string } | { added: number; known: number; sent: number }> {
  const method = shelf(), lines = [...new Set(text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))];
  if (!method) return { error: "You switch each plan on by hand, so there is nothing to send by itself." };
  if (!lines.length) return { error: `Paste at least one ${method}.` };
  if (lines.length > 1000) return { error: "Add at most 1,000 at a time." };
  if (lines.some((l) => l.length > 500)) return { error: "One of the lines is too long. Put each one on its own line." };
  if (method === "link" && lines.some((l) => !/^https:\/\/\S+$/.test(l))) return { error: "Every link has to start with https:// and be on its own line." };
  const added = await tx(async (q) => {
    const rows = await q("insert into stock (plan_id, method, fingerprint, secret_encrypted) select $1, $2, f, s from unnest($3::text[], $4::text[]) with ordinality as x(f, s, i) where not exists (select 1 from deliveries d where d.fingerprint = f) order by i on conflict (fingerprint) do nothing returning id", [plan, method, lines.map(print), lines.map(seal)]);
    if (rows.length) await log(q, who, `Added ${rows.length} ${rows.length === 1 ? method : `${method}s`} for ${planOf(plan).label}`, null);
    return rows.length;
  });
  return { added, known: lines.length - added, sent: added ? await serve() : 0 };
}
/** Takes back what hasn't gone out, and hands it to the owner so nothing is lost. */
async function takeBack(who: string, plan: PlanId) {
  return tx(async (q) => {
    const rows = await q("delete from stock where plan_id = $1 and used_at is null returning id, secret_encrypted", [plan]);
    if (rows.length) await log(q, who, `Took back ${rows.length} unused for ${planOf(plan).label}`, null);
    return rows.sort((a, b) => a.id - b.id).map((r) => unseal(r.secret_encrypted));
  });
}

/* ---------- helpers, and who did what ---------- */
export type Helper = { email: string; fixed: boolean; last: string | null; done: number };
async function team(): Promise<Helper[]> {
  const own = named(), rows = await q("select email from staff order by added_at"), all = [...new Set([...own, ...rows.map((r) => r.email as string)])];
  const did = await q("select who, max(at) as last, count(*) filter (where order_id is not null and at > now() - interval '30 days')::int as n from desk_log where who = any($1) group by 1", [all]);
  return all.map((e) => { const d = did.find((x) => x.who === e); return { email: e, fixed: own.includes(e), last: d?.last ?? null, done: d?.n ?? 0 }; });
}
export type Did = { id: number; who: string; action: string; order: string | null; at: string };
const did = async (before: number) => (await q("select l.id, l.who, l.action, o.public_id as \"order\", l.at from desk_log l left join orders o on o.id = l.order_id where ($1 = 0 or l.id < $1) order by l.id desc limit 100", [before])) as Did[];

/* ---------- what the main account keeps ---------- */
export type Reply = { name: string; text: string };
/** Per currency, in the smallest unit: what each plan costs, and what the payment company takes. */
export type Cost = Record<PlanId, number | null> & { percent: number; fixed: number };
export type Kept = { replies?: Reply[]; costs?: Partial<Record<CurrencyCode, Cost>> };
const minor = z.number().int().min(0).max(10_000_000);
const Replies = z.array(z.object({ name: z.string().trim().min(1).max(60), text: z.string().trim().min(1).max(2000) })).max(40);
const Costs = z.partialRecord(z.enum(["USD", "EUR", "GBP"]), z.object({ monthly: minor.nullable(), quarterly: minor.nullable(), yearly: minor.nullable(), percent: z.number().min(0).max(100), fixed: minor }));

/* ---------- the questions ---------- */
const range = z.enum(RANGES), plan = z.enum(PLAN_IDS), currency = z.string().regex(/^[A-Z]{3}$/).optional(), order = z.string().regex(/^[2-9A-Z]{10}$/);
const tz = z.string().max(60).regex(/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)*$/).catch("UTC");
export const DashAsk = z.discriminatedUnion("do", [
  z.object({ do: z.literal("todo") }),
  z.object({ do: z.literal("look"), range, tz, plan: plan.nullable().default(null), country: z.string().regex(/^[A-Z]{2}$/).nullable().default(null), currency }),
  z.object({ do: z.literal("orders"), show: z.enum(SHOWS), find: z.string().max(200).default(""), /** Only orders with exactly this address. */ exact: z.boolean().default(false), skip: z.number().int().min(0).default(0), take: z.number().int().min(1).max(1000).default(50) }),
  z.object({ do: z.literal("order"), id: order }),
  z.object({ do: z.literal("buyers"), find: z.string().max(200).default(""), by: z.enum(["spent", "last"]).default("spent") }),
  z.object({ do: z.literal("renewals"), show: z.enum(["soon", "ended"]) }),
  z.object({ do: z.literal("remind"), id: order }),
  z.object({ do: z.literal("flow"), days: z.union([z.literal(7), z.literal(30), z.literal(90)]), plan: plan.nullable().default(null) }),
  z.object({ do: z.literal("sold"), range, tz, currency }),
  z.object({ do: z.literal("shelves") }),
  z.object({ do: z.literal("stock"), plan, text: z.string().max(200_000) }),
  z.object({ do: z.literal("unstock"), plan }),
  z.object({ do: z.literal("team") }),
  z.object({ do: z.literal("join"), email }),
  z.object({ do: z.literal("part"), email: z.string().max(254) }),
  z.object({ do: z.literal("did"), before: z.number().int().min(0).default(0) }),
  z.object({ do: z.literal("reviews") }),
  z.object({ do: z.literal("review"), id: order, hide: z.enum(REASONS).nullable() }),
  z.object({ do: z.literal("kept") }),
  z.object({ do: z.literal("replies"), replies: Replies }),
  z.object({ do: z.literal("costs"), costs: Costs }),
]);
type Ask = z.infer<typeof DashAsk>;

/** What a practice shop answers: the truth, which is that nothing has been sold. */
async function practice(a: Ask, who: string, unread: number): Promise<object | null> {
  const nothing = { practice: true };
  switch (a.do) {
    case "todo": return { ...nothing, who, unread, waiting: 0, deliver: 0, late: 0, account: 0, held: 0, refunds: 0, disputes: 0, ending: 0, unsent: 0, low: [] } satisfies Todo;
    case "look": return { ...nothing, currency: null, currencies: [], countries: [], now: NONE, before: NONE, step: SPAN[a.range].step, points: [], plans: [], places: [], ways: [] } satisfies Look;
    case "orders": return { ...nothing, waiting: [], orders: [], total: 0 };
    case "buyers": return { ...nothing, buyers: [] };
    case "renewals": return { ...nothing, ended: 0, again: 0, list: [] };
    case "flow": return { ...nothing, opened: 0, pressed: 0, paid: 0, seconds: null, wallet: 0, crypto: 0, declines: [], left: [], parts: { plan: [], device: [], country: [] } } satisfies Flow & { practice: boolean };
    case "sold": return { ...nothing, currency: null, currencies: [], sold: [] };
    case "shelves": return { ...nothing, method: shelf(), plans: [] };
    case "team": return { ...nothing, team: named().map((e): Helper => ({ email: e, fixed: true, last: null, done: 0 })) };
    case "did": return { ...nothing, did: [] };
    case "reviews": return { ...nothing, list: [], stars: [] };
    default: return null;
  }
}

export async function dash(e: Editor, a: Ask): Promise<Response> {
  const rpc = <T>(fn: string, body: unknown = {}) => supa<T>(`/rest/v1/rpc/${fn}`, { token: e.token, body });
  if (a.do === "kept") { const r = await rpc<Kept>("main_kept"); return r.status >= 300 ? why(r) : json({ kept: r.body ?? {} }); }
  if (a.do === "replies" || a.do === "costs") { const r = await rpc<boolean>("main_keep", { name_: a.do, body_: a.do === "replies" ? a.replies : a.costs }); return r.status >= 300 ? why(r) : json({ ok: true }); }

  // The accounts database answers only the main account. Nothing below runs for anyone else.
  const r = await rpc<number>("chat_count");
  if (r.status >= 300 || typeof r.body !== "number") return r.status >= 300 ? why(r) : json({ error: "login" }, 401);
  const who = claims(e.token).email ?? "Main account"; // the pass has just been checked
  if (APART) { const said = await practice(a, who, r.body); return said ? json(said) : json({ error: "This is a practice shop. It has nothing to keep this in until it gets its own database." }, 409); }
  const ok = (problem: string | null) => (problem ? json({ error: problem }, 409) : json({ ok: true }));
  switch (a.do) {
    case "todo": return json(await todo(who, r.body));
    case "look": return json(await look(a));
    case "orders": return json({ practice: false, ...(await orders(a)) });
    case "order": { const o = await one(a.id); return o ? json(o) : json({ error: "gone" }, 404); }
    case "buyers": return json({ practice: false, buyers: await buyers(a.find, a.by) });
    case "renewals": return json({ practice: false, ...(await renewals(a.show)) });
    case "remind": { const problem = await remind(who, a.id); if (!problem) nudge(); return ok(problem); }
    case "flow": return json({ practice: false, ...(await flow(a.days, a.plan)) });
    case "sold": return json({ practice: false, ...(await sold(a.range, a.tz, a.currency)) });
    case "shelves": return json({ practice: false, ...(await shelves()) });
    case "stock": { const s = await stockUp(who, a.plan, a.text); if ("sent" in s && s.sent) nudge(); return json(s, "error" in s ? 409 : 200); }
    case "unstock": return json({ codes: await takeBack(who, a.plan) });
    case "team": return json({ practice: false, team: await team() });
    case "join": {
      const them = a.email.toLowerCase(), [{ n }] = await q("select count(*)::int as n from staff");
      if (named().includes(them)) return ok("They are on the list already.");
      if (n >= 50) return ok("Fifty people is the most this list can hold.");
      const made = await q("insert into staff (email) values ($1) on conflict do nothing returning email", [them]);
      if (made.length) await deskLog(who, `Added ${them} to the team`);
      return ok(made.length ? null : "They are on the list already.");
    }
    case "part": {
      const gone = await q("delete from staff where email = $1 returning email", [a.email.toLowerCase()]);
      if (gone.length) await deskLog(who, `Took ${a.email.toLowerCase()} off the team`);
      return ok(gone.length ? null : "They aren't on the list.");
    }
    case "reviews": return json({ practice: false, ...(await allReviews()) });
    case "review": await hide(who, a.id, a.hide); return ok(null);
    case "did": return json({ practice: false, did: await did(a.before) });
  }
}
