import { SUPABASE } from "@/config";
import { env } from "./env.server";

/* One way to talk to Supabase, as a visitor or as whoever `token` belongs to. There is no master key here. */
export const base = () => (env("SUPABASE_URL") ?? SUPABASE.url).replace(/\/$/, ""), key = () => env("SUPABASE_KEY") ?? SUPABASE.key;

export class Down extends Error {}

export async function supa<T>(path: string, o: { method?: string; token?: string; body?: unknown; prefer?: string; busy?: boolean } = {}): Promise<{ status: number; body: T }> {
  let r: Response;
  try {
    r = await fetch(base() + path, {
      method: o.method ?? (o.body === undefined ? "GET" : "POST"), signal: AbortSignal.timeout(8000), redirect: "error",
      headers: { apikey: key(), "content-type": "application/json", ...(o.token ? { authorization: `Bearer ${o.token}` } : {}), ...(o.prefer ? { prefer: o.prefer } : {}) },
      ...(o.body === undefined ? {} : { body: JSON.stringify(o.body) }),
    });
  } catch { throw new Down("Supabase did not answer"); }
  if (r.status >= 500 || (r.status === 429 && !o.busy)) throw new Down(`Supabase answered ${r.status}`);
  const text = await r.text();
  try { return { status: r.status, body: (text ? JSON.parse(text) : null) as T }; } catch { throw new Down("Supabase sent something unreadable"); }
}
