import type { OrderView } from "@/server/orders.server";
export type { OrderView };
export type Ref = { id: string; token: string };

/** Throws only when there was no readable answer. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function send<T = any>(path: string, body: unknown, ms = 12_000): Promise<{ status: number; body: T }> {
  const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  return { status: r.status, body: (await r.json()) as T };
}
export async function getOrder({ id, token }: Ref): Promise<OrderView | null> {
  const r = await fetch(`/api/order/${id}?t=${encodeURIComponent(token)}`, { signal: AbortSignal.timeout(6000) });
  return r.ok ? ((await r.json()) as OrderView) : null;
}
export const orderHref = ({ id, token }: Ref) => `/order/${id}?t=${token}`;
