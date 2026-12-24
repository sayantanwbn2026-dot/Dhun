import { q } from "./db.server";

/*
 * Counts without cookies, addresses or anything that points to a person.
 * Kept in memory and written in batches, so looking costs the database nothing.
 */
export const NAMES = ["plan_opened", "method_shown", "method_chosen", "pay_pressed", "bank_check_shown", "paid", "declined", "closed"] as const;
export type Measure = { name: (typeof NAMES)[number]; plan?: string; method?: string; device?: string; reason?: string; seconds?: number; country?: string | null };
const seen = new Map<string, number>();
let since = 0;
/** At most 120 in ten minutes from one visitor, kept only in memory. */
export function few(who: string) {
  if (Date.now() - since > 600_000) { seen.clear(); since = Date.now(); }
  const n = (seen.get(who) ?? 0) + 1;
  if (n > 1 || seen.size < 20_000) seen.set(who, n);
  return n <= 120;
}
let held: Measure[] = [];
export const count = (m: Measure) => { if (held.length < 5000) held.push(m); };
export async function flush() {
  const now = held;
  held = [];
  for (let i = 0; i < now.length; i += 200) {
    const part = now.slice(i, i + 200), v = part.flatMap((m) => [m.name, m.plan ?? null, m.method ?? null, m.device ?? null, m.country ?? null, m.reason ?? null, m.seconds ?? null]);
    await q(`insert into measures (name, plan, method, device, country, reason, seconds) values ${part.map((_, k) => `(${[1, 2, 3, 4, 5, 6, 7].map((n) => `$${k * 7 + n}`).join()})`).join()}`, v);
  }
}
export async function five() {
  await flush();
  const [r] = await q(`select count(*) filter (where name = 'plan_opened')::int opened, count(*) filter (where name = 'paid')::int paid,
    count(*) filter (where name = 'paid' and method = 'wallet')::int wallet, (percentile_cont(0.5) within group (order by seconds) filter (where name = 'paid'))::int seconds
    from measures where at > now() - interval '30 days'`);
  const why = await q("select coalesce(reason, 'other') reason, count(*)::int n from measures where name = 'declined' and at > now() - interval '30 days' group by 1 order by 2 desc limit 6");
  const left = await q("select coalesce(reason, 'nothing') field, count(*)::int n from measures where name = 'closed' and at > now() - interval '30 days' group by 1 order by 2 desc limit 1");
  return { opened: r.opened as number, paid: r.paid as number, wallet: r.wallet as number, seconds: r.seconds as number | null, declines: why as { reason: string; n: number }[], lastTouched: (left[0]?.field ?? null) as string | null };
}
