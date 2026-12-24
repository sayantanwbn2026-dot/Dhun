import { q, type Q, type Row } from "./db.server";
import { plainly } from "./env.server";
import { compose, deliver } from "./mail.server";

const WAITS = [1, 5, 30, 120];
/** Written in the same transaction as what it reports, so neither can exist without the other. */
export const enqueue = (q: Q, kind: string, orderId: number | null, payload: Row, once?: string) =>
  q("insert into outbox (kind, order_id, payload, once) values ($1,$2,$3,$4) on conflict (once) do nothing", [kind, orderId, JSON.stringify(payload), once ?? null]);

export async function drain() {
  // Taking a row moves its next try, so two servers never send the same one at once.
  const rows = await q(
    `update outbox set attempts = attempts + 1, next_try_at = now() + interval '2 minutes'
     where id in (select id from outbox where sent_at is null and next_try_at <= now() order by id limit 20 for update skip locked) returning *`);
  await Promise.all(rows.map(async (m) => {
    const payload = typeof m.payload === "string" ? JSON.parse(m.payload) : m.payload;
    const o = m.order_id ? (await q("select o.*, (select amount from refunds where order_id = o.id and status = 'sent' order by id desc limit 1) as sent_back from orders o where id = $1", [m.order_id]))[0] : null;
    try {
      await deliver(m.id, payload.to ?? o?.email, compose(m.kind, o, payload));
      await q("update outbox set sent_at = now(), error = null where id = $1", [m.id]);
    } catch (e) {
      const wait = WAITS[m.attempts - 1];
      await q(`update outbox set error = $2, next_try_at = ${wait ? "now() + $3 * interval '1 minute'" : "null"} where id = $1`, wait ? [m.id, plainly(e), wait] : [m.id, plainly(e)]);
      console.error(`[outbox] ${m.kind} failed, try ${m.attempts}:`, plainly(e));
    }
  }));
  return rows.length;
}
