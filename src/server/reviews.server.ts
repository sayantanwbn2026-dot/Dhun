import { type PlanId } from "@/config";
import { q, tx, type Row } from "./db.server";
import { APART, TEST } from "./env.server";
import { log } from "./orders.server";

/*
  Reviews come only from buyers whose plan arrived, through their own order page. All of them show, whatever they say.
  The main account can take one down for three reasons, and its stars still count, so taking down can't lift the average.
*/
export const REASONS = ["abuse", "private", "offtopic"] as const;
export type Reason = (typeof REASONS)[number];
export type Shown = { stars: number; text: string; name: string; plan: PlanId; at: string };
export type Said = { practice: boolean; n: number; average: number; list: Shown[] };
/** A practice review never counts in a real shop. A practice shop shows them and says so. */
const REAL = "(not r.practice or $1)";

export async function reviews(): Promise<Said> {
  if (APART) return { practice: true, n: 0, average: 0, list: [] };
  const [[s], list] = await Promise.all([
    q(`select count(*)::int as n, coalesce(avg(r.stars), 0)::float8 as average, coalesce(bool_or(r.practice), false) as practice from reviews r where ${REAL}`, [TEST]),
    q(`select r.stars, r.text, r.name, r.plan_id as plan, r.created_at as at from reviews r where ${REAL} and r.hidden is null order by (r.text <> '') desc, r.created_at desc, r.id desc limit 60`, [TEST]),
  ]);
  return { practice: s.practice, n: s.n, average: s.average, list: list as Shown[] };
}
/** Everything on the site is public, so nothing that opens something or finds someone goes up: links, addresses, phone numbers, codes. */
export function tooMuch(text: string, secret: string | null = null) {
  const bare = (t: string) => t.replace(/\s/g, "").toLowerCase();
  return /https?:|www\.|\S@\S|\b[a-z0-9-]+\.(com|net|org|shop|store|xyz|info|gg|ru|uk)\b/i.test(text) || /\+?\d(?:[\s().-]?\d){8,}/.test(text)
    || /\b(?=[A-Z0-9-]*\d)(?=[A-Z0-9-]*[A-Z])[A-Z0-9-]{8,}\b/.test(text) || (!!secret && bare(text).includes(bare(secret)));
}

export const canReview = (o: Row) => !APART && !!o.delivered_at;
export const reviewOf = async (o: Row) => { const [r] = o.delivered_at ? await q("select stars, text, name, hidden from reviews where order_id = $1", [o.id]) : []; return (r ?? null) as { stars: number; text: string; name: string; hidden: Reason | null } | null; };
/** Changing the words of one that was taken down doesn't put it back. */
export const setReview = (o: Row, r: { stars: number; text: string; name: string }) => q(
  `insert into reviews (order_id, plan_id, stars, text, name, practice) values ($1,$2,$3,$4,$5,$6)
   on conflict (order_id) do update set stars = excluded.stars, text = excluded.text, name = excluded.name, updated_at = now()`, [o.id, o.plan_id, r.stars, r.text, r.name, TEST]);
export const dropReview = (o: Row) => q("delete from reviews where order_id = $1", [o.id]);

/* ---------- the main account ---------- */
export type DashReview = Shown & { id: string; hidden: Reason | null; practice: boolean };
export async function allReviews() {
  const list = await q("select o.public_id as id, r.stars, r.text, r.name, r.plan_id as plan, r.created_at as at, r.hidden, r.practice from reviews r join orders o on o.id = r.order_id order by r.created_at desc, r.id desc limit 500");
  const count = await q("select stars, count(*)::int as n from reviews group by 1");
  return { list: list as DashReview[], stars: [5, 4, 3, 2, 1].map((s) => ({ stars: s, n: (count.find((c) => c.stars === s)?.n ?? 0) as number })) };
}
export const NAMES: Record<Reason, string> = { abuse: "abuse", private: "private details", offtopic: "not about the shop" };
export const hide = (who: string, id: string, why: Reason | null) => tx(async (q) => {
  const [r] = await q("update reviews r set hidden = $2 from orders o where o.id = r.order_id and o.public_id = $1 and r.hidden is distinct from $2 returning r.order_id", [id, why]);
  if (r) await log(q, who, why ? `Took a review down: ${NAMES[why]}` : "Put a review back", r.order_id);
});
