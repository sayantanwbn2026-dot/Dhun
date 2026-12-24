import type { OrderView } from "@/server/orders.server";
export type { OrderView };
export type Ref = { id: string; token: string };

/** A practice shop can give its order to this tab to look after (src/server/practice.server.ts). It goes along with every question, and the newest one is kept. */
const BAG = "x-practice", age = (b: string | null) => Number.parseInt(b ?? "0", 10) || 0;
let bag: string | null = null;
export async function ask(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  try { bag ??= sessionStorage.getItem(BAG); } catch { /* storage is off: this page only */ }
  if (bag) headers.set(BAG, bag);
  const r = await fetch(path, { ...init, headers }), got = r.headers.get(BAG);
  if (got && age(got) > age(bag)) { bag = got; try { sessionStorage.setItem(BAG, got); } catch { /* this page only */ } }
  return r;
}
/** Throws only when there was no readable answer. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function send<T = any>(path: string, body: unknown, ms = 12_000): Promise<{ status: number; body: T }> {
  const r = await ask(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  return { status: r.status, body: (await r.json()) as T };
}
export async function getOrder({ id, token }: Ref): Promise<OrderView | null> {
  const r = await ask(`/api/order/${id}`, { headers: { "x-order-key": token }, signal: AbortSignal.timeout(6000) });
  return r.ok ? ((await r.json()) as OrderView) : null;
}
/** The key goes after the #, which browsers never send anywhere, so it can't end up in a log or in another site's statistics. */
export const orderHref = ({ id, token }: Ref) => `/order/${id}#t=${token}`;
/** What an order's address carries: its key, and what the link in the email was for. Older emails have it before the #. */
export const inOrder = (href: string) => { const u = new URL(href, "http://x"), a = new URLSearchParams(u.hash.slice(1)), b = u.searchParams, of = (n: string) => a.get(n) ?? b.get(n) ?? ""; return { token: of("t").slice(0, 100), refund: !!of("refund"), stop: !!of("stop") }; };
