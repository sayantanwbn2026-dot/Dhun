import { createHmac, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

export const BASE = process.env.BASE ?? "http://localhost:5174";
export const DATA = process.env.DATA_DIR ?? ".data";
/** Where a server started by a test keeps its things: the same folder every time, so runs don't pile up on the disk, with its database emptied, so one run's limits and orders don't reach the next. */
export async function room(name) {
  const dir = join(process.cwd(), ".data", "tests", name), kept = join(dir, "postgres");
  mkdirSync(dir, { recursive: true });
  if (existsSync(kept)) { const { PGlite } = await import("@electric-sql/pglite"), db = new PGlite(kept); await db.exec("drop schema public cascade; create schema public"); await db.close(); }
  return dir;
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const key = () => randomBytes(24).toString("base64url");
export const someone = () => `t${randomBytes(5).toString("hex")}@example.com`;
/** Each caller gets its own address, so one test's limits don't catch another's. */
export const ip = () => `10.${[...randomBytes(3)].join(".")}`;
export async function post(path, body, headers = {}) {
  const r = await fetch(BASE + path, { method: "POST", headers: { "content-type": "application/json", origin: BASE, "x-client-ip": ip(), ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => null), headers: r.headers };
}
export const look = (o) => fetch(`${BASE}/api/order/${o.id}`, { headers: { "x-order-key": o.token } });
export const order = async (o) => (await look(o)).json();
export async function until(f, ms = 8000) { const end = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > end) throw new Error("waited too long"); await sleep(100); } }
export const buy = (o = {}) => post("/api/checkout", { plan: "yearly", currency: "USD", email: someone(), key: key(), ...o });
export const confirm = (o, how = "success", more = {}) => post("/api/mock", { token: o.clientToken, how, label: "card 4242", ...more });

/** Signs a webhook the way the pretend payment company does. */
export function webhook(event) {
  const secret = process.env.APP_SECRET ?? readFileSync(join(DATA, "secret"), "utf8"), body = JSON.stringify(event), at = String(Date.now());
  return post("/api/webhooks/payment", body, { "x-signature": `${at}.${createHmac("sha256", secret).update(`mock-webhook:${at}.${body}`).digest("base64url")}` });
}
export const mails = (to) => (existsSync(join(DATA, "mail")) ? readdirSync(join(DATA, "mail")) : []).filter((f) => f.endsWith(".txt")).map((f) => readFileSync(join(DATA, "mail", f), "utf8")).filter((t) => t.startsWith(`To: ${to}\n`));
