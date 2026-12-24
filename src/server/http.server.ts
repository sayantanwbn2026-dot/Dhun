import { z } from "zod";
import { env, plainly } from "./env.server";
import { fresh } from "./content.server";
import { startJobs } from "./jobs.server";

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });

export const email = z.string().trim().max(254).regex(/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]{2,}$/).transform((e) => { const at = e.lastIndexOf("@"); return e.slice(0, at) + e.slice(at).toLowerCase(); });
/** One home has a whole block of the newer, longer addresses (IPv6, a /64) and can change the rest at will, so only the block counts. */
export function visitor(ip: string) {
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(ip)?.[1];
  if (v4 || !ip.includes(":")) return v4 ?? ip;
  const [a, b] = ip.toLowerCase().split("%")[0].split("::"), front = a ? a.split(":") : [], back = b ? b.split(":") : [];
  const all = b === undefined ? front : [...front, ...Array<string>(Math.max(0, 8 - front.length - back.length)).fill("0"), ...back];
  return all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":");
}
/** server.mjs sets this. Without it, everyone counts as one visitor. */
export const ipOf = (r: Request) => visitor(r.headers.get("x-client-ip") ?? "local");
/** Only from a header the network in front of us writes. A visitor could write any other one. */
const COUNTRY = process.env.VERCEL ? "x-vercel-ip-country" : (env("COUNTRY_HEADER") ?? (env("IP_HEADER")?.toLowerCase() === "cf-connecting-ip" ? "cf-ipcountry" : null));
export const countryOf = (r: Request) => { const c = COUNTRY && r.headers.get(COUNTRY); return c && /^[A-Z]{2}$/.test(c) ? c : null; };
/** What someone searches for travels in a header, not in the address: addresses end up in logs. */
export const wanted = (r: Request) => { try { return decodeURIComponent(r.headers.get("x-find") ?? "").slice(0, 200); } catch { return ""; } };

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
    console.error(`[${name}]`, plainly(e));
    return json({ error: "server" }, 500);
  }
}
export { z };
