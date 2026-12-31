import { q, tx } from "./db.server";
import { APART, plainly } from "./env.server";
import { serve, settle, work } from "./orders.server";
import { drain, enqueue } from "./outbox.server";
import { down } from "./pay/index.server";
import { flush } from "./measure.server";

/** Every ten minutes: finish what was left open, warn about late orders, remind, and forget. */
export async function sweep() {
  await work();
  for (const o of await q("select * from orders where status = 'pending' and tried_at < now() - interval '15 minutes' order by id limit 200"))
    await settle(o, true).catch((e) => console.error("[settle]", plainly(e)));
  await serve();
  await tx(async (q) => {
    // Declined and never retried: nothing was paid, so close it by letting it age out below.
    for (const o of await q("select id from orders where status in ('paid','preparing') and promise_at < now() + interval '15 minutes'")) await enqueue(q, "delayed", o.id, {}, `delayed:${o.id}`);
    for (const o of await q("select id from orders where status = 'delivered' and reminders and ends_at between now() and now() + interval '7 days'")) await enqueue(q, "reminder", o.id, {}, `reminder:${o.id}`);
    if (!down()) for (const w of await q("delete from waiting returning email")) await enqueue(q, "open_again", null, { to: w.email });
    await q("delete from orders where status in ('pending','failed','expired') and hold_reason is null and created_at < now() - interval '30 days'");
    // What we need while a plan runs is not kept after it. The record of the sale stays.
    const over = "(o.ends_at < now() - interval '30 days' or o.refunded_at < now() - interval '30 days')";
    await q(`update deliveries d set secret_encrypted = null from orders o where o.id = d.order_id and d.secret_encrypted is not null and ${over}`);
    await q(`update orders o set account_email = null where o.account_email is not null and ${over}`);
    await q(`update orders o set gift = null where o.gift is not null and ${over}`);
    await q("delete from waiting where created_at < now() - interval '30 days'");
    await q("delete from events where received_at < now() - interval '365 days'");
    // Sent or given up on. Two kinds stay with their order, so that they never go out twice.
    await q("delete from outbox where (sent_at < now() - interval '30 days' or next_try_at is null and created_at < now() - interval '30 days') and (order_id is null or kind <> 'reminder' and kind <> 'delayed')");
    await q("delete from limits where until < now()");
    await q("delete from measures where at < now() - interval '180 days'");
  });
}
const quietly = (name: string, f: () => Promise<unknown>) => { let busy = false; return async () => { if (busy) return; busy = true; try { await f(); } catch (e) { console.error(`[${name}]`, plainly(e)); } finally { busy = false; } }; };

const g = globalThis as unknown as { __jobs?: { drain: () => void; tick?: () => void } };
/** Keeps a Vercel function awake until the work is done. */
export function after(work: Promise<unknown>) {
  const at = (globalThis as unknown as Record<symbol, { get?: () => { waitUntil?: (p: Promise<unknown>) => void } } | undefined>)[Symbol.for("@vercel/request-context")];
  at?.get?.()?.waitUntil?.(work);
}
/** Starts with the first request. On hosting without a long-lived process, call /api/jobs from a scheduler instead. */
export function startJobs() {
  if (APART) return; // no emails go out from there, and nothing is kept
  if (g.__jobs) return g.__jobs.tick?.();
  const send = quietly("outbox", drain);
  if (process.env.VERCEL) { // no timers between requests there: each request does what is due, after its answer
    const clean = quietly("sweep", sweep), count = quietly("measure", flush);
    let swept = 0, sent = 0;
    g.__jobs = { drain: () => after(send()), tick: () => {
      const now = Date.now();
      if (now - sent > 5000) { sent = now; after(send().then(count)); }
      if (now - swept > 600_000) { swept = now; after(clean()); }
    } };
    g.__jobs.tick!();
    return;
  }
  g.__jobs = { drain: send };
  setInterval(send, 5000).unref(); setInterval(quietly("measure", flush), 10_000).unref(); setInterval(quietly("sweep", sweep), 600_000).unref();
  setTimeout(quietly("sweep", sweep), 3000).unref();
}
/** Sends new emails now rather than at the next tick. Nobody waits for it. */
export const nudge = () => { if (APART) return; startJobs(); if (process.env.VERCEL) g.__jobs!.drain(); else setTimeout(() => g.__jobs!.drain(), 20); };
