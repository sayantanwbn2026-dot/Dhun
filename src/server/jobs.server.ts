import { q, tx } from "./db.server";
import { settle, work } from "./orders.server";
import { drain, enqueue } from "./outbox.server";
import { down } from "./pay/index.server";
import { flush } from "./measure.server";

/** Every ten minutes: finish what was left open, warn about late orders, remind, and forget. */
export async function sweep() {
  await work();
  for (const o of await q("select * from orders where status = 'pending' and tried_at < now() - interval '15 minutes' order by id limit 200"))
    await settle(o, true).catch((e) => console.error("[settle]", e.message));
  await tx(async (q) => {
    // Declined and never retried: nothing was paid, so close it by letting it age out below.
    for (const o of await q("select id from orders where status in ('paid','preparing') and promise_at < now() + interval '15 minutes'")) await enqueue(q, "delayed", o.id, {}, `delayed:${o.id}`);
    for (const o of await q("select id from orders where status = 'delivered' and reminders and ends_at between now() and now() + interval '7 days'")) await enqueue(q, "reminder", o.id, {}, `reminder:${o.id}`);
    if (!down()) for (const w of await q("delete from waiting returning email")) await enqueue(q, "open_again", null, { to: w.email });
    await q("delete from orders where status in ('pending','failed','expired') and hold_reason is null and created_at < now() - interval '30 days'");
    await q("delete from limits where until < now()");
    await q("delete from measures where at < now() - interval '180 days'");
  });
}
const quietly = (name: string, f: () => Promise<unknown>) => { let busy = false; return async () => { if (busy) return; busy = true; try { await f(); } catch (e) { console.error(`[${name}]`, (e as Error).message); } finally { busy = false; } }; };

const g = globalThis as unknown as { __jobs?: { drain: () => void } };
/** Starts with the first request. On hosting without a long-lived process, call /api/jobs from a scheduler instead. */
export function startJobs() {
  if (g.__jobs) return;
  const send = quietly("outbox", drain);
  g.__jobs = { drain: send };
  setInterval(send, 5000).unref(); setInterval(quietly("measure", flush), 10_000).unref(); setInterval(quietly("sweep", sweep), 600_000).unref();
  setTimeout(quietly("sweep", sweep), 3000).unref();
}
/** Sends new emails now rather than at the next tick. Nobody waits for it. */
export const nudge = () => { startJobs(); setTimeout(() => g.__jobs!.drain(), 20); };
