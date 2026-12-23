import { q, tx, type Q, type Row } from "./db.server";
import { APART, seal, unseal } from "./env.server";

/*
 * A practice shop on Vercel. Many copies of the site answer at once and, until DATABASE_URL is set, each has a small
 * database of its own. An order placed on one would be unknown to the next, so it travels with the buyer's tab, sealed,
 * in a header there and back. Whichever copy answers puts it in its own database first.
 * Real orders never do this: without DATABASE_URL a real shop stays closed.
 */
const BAG = "x-practice";
const FAR: Record<string, number> = { pending: 0, failed: 1, expired: 1, paid: 2, preparing: 3, delivered: 4, disputed: 5, refunded: 6 };
const ahead = (a: Row, b: Row) => a.attempt > b.attempt || (a.attempt === b.attempt && FAR[a.status] > FAR[b.status]);

/** `n` counts the changes, so a slow answer can't put an older order back into the tab. */
function carried(r: Request) {
  const sent = APART ? r.headers.get(BAG) : null, at = sent?.indexOf(".") ?? -1;
  if (!sent || at < 1) return null;
  try { return { n: Number(sent.slice(0, at)) || 0, text: unseal(sent.slice(at + 1)) }; } catch { return null; } // damaged, or from before the last update of the site
}
/** The names come from our own sealed text, so they are the table's own columns. */
const put = (q: Q, table: "orders" | "mock_payments", row: Row) => { const names = Object.keys(row).join(); return q(`insert into ${table} (${names}) select ${names} from json_populate_record(null::${table}, $1::json)`, [JSON.stringify(row)]); };

/** This copy only has the orders that tabs bring along, and this one brought none. */
export const none = (r: Request) => APART && !r.headers.has(BAG);

/** The order in this tab's own bag, and no one else's. */
export const brought = (r: Request): Row | null => { const b = carried(r); return b ? (JSON.parse(b.text) as { order: Row }).order : null; };

/** Unpacks the order a tab brought, unless this copy already knows a later state of it. */
export async function take(r: Request) {
  const bag = carried(r);
  if (!bag) return;
  const { order: o, payment: p, refund: f } = JSON.parse(bag.text) as { order: Row; payment?: Row; refund?: Row };
  await tx(async (q) => {
    const [here] = await q("select status, attempt from orders where public_id = $1 for update", [o.public_id]);
    if (here && ahead(here, o)) return;
    await q("delete from orders where public_id = $1 or session_key = $2", [o.public_id, o.session_key]);
    await put(q, "orders", o);
    if (p) { await q("delete from mock_payments where id = $1 or key = $2", [p.id, p.key]); await put(q, "mock_payments", p); }
    if (f) await q("insert into refunds (order_id, amount, reason, status) select id, amount, $2, $3 from orders where public_id = $1", [o.public_id, f.reason, f.status]);
  });
}

/** The order as it is now, for the headers of the answer. Nothing when it hasn't changed. `which` is its number or its payment's. */
export async function give(r: Request, which: string): Promise<Record<string, string>> {
  if (!APART) return {};
  const [found] = await q("select * from orders where public_id = $1 or provider_payment_id = $1", [which]);
  if (!found) return {};
  const { id, ...order } = found, had = carried(r);
  const [payment] = await q("select * from mock_payments where id = $1", [order.provider_payment_id]);
  const [refund] = await q("select reason, status from refunds where order_id = $1 order by id desc limit 1", [id]);
  const now = JSON.stringify({ order, payment, refund });
  return now === had?.text ? {} : { [BAG]: `${(had?.n ?? 0) + 1}.${seal(now)}` };
}
