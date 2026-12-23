import { z } from "zod";
import { env } from "./env.server";
import { fresh } from "./content.server";
import { startJobs } from "./jobs.server";

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });

export const email = z.string().trim().max(254).regex(/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]{2,}$/).transform((e) => { const at = e.lastIndexOf("@"); return e.slice(0, at) + e.slice(at).toLowerCase(); });
/** server.mjs or the CDN sets these. Without either, everyone counts as one visitor. */
export const ipOf = (r: Request) => r.headers.get("x-client-ip") ?? "local";
export const countryOf = (r: Request) => { const c = r.headers.get("cf-ipcountry") ?? r.headers.get("x-vercel-ip-country") ?? r.headers.get("x-country"); return c && /^[A-Z]{2}$/.test(c) ? c : null; };

export function ours(r: Request) {
  const from = r.headers.get("origin");
  if (!from) return false;
  try { const host = new URL(from).host; return host === r.headers.get("host") || (!!env("SITE_URL") && host === new URL(env("SITE_URL")!).host); } catch { return false; }
}
/** Every POST from a page goes through here: right origin, small body, right shape. */
export async function read<T extends z.ZodType>(r: Request, shape: T, most = 10_000): Promise<z.infer<T> | Response> {
  if (!ours(r)) return json({ error: "origin" }, 403);
  const raw = await r.text();
  if (raw.length > most) return json({ error: "size" }, 413);
  try { const got = shape.safeParse(JSON.parse(raw)); return got.success ? got.data : json({ error: "shape", fields: got.error.issues.map((i) => i.path.join(".")) }, 400); } catch { return json({ error: "shape" }, 400); }
}
/** Runs a handler, keeps details of a crash out of the answer and personal data out of the log. `shop`: it has to do with orders, so it may start their database, which can hold up everything else for a moment. */
export async function safely(name: string, work: () => Promise<Response>, shop = true) {
  try { await fresh(); if (shop) startJobs(); return await work(); } catch (e) {
    console.error(`[${name}]`, (e as Error).message.replace(/[^\s@]+@[^\s@]+/g, "(email)"));
    return json({ error: "server" }, 500);
  }
}
export { z };
