import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SHOP } from "@/config";
import { LIVE_READY } from "./pay/live.server";

export const env = (name: string) => process.env[name]?.trim() || null;
export const DATA = env("DATA_DIR") ?? ".data";
export const TEST = SHOP.mode === "test";
/** On Vercel the site runs in many copies at once. Until DATABASE_URL is set they share no database, and a practice shop has to manage without one (practice.server.ts). */
export const APART = TEST && !!process.env.VERCEL && !env("DATABASE_URL");

let key: string | null = null;
/** Set APP_SECRET yourself. In test mode one is made: on Vercel with every build, the same for all copies, and elsewhere in the data folder. */
function secret() {
  if (key) return key;
  key = env("APP_SECRET");
  if (key) return key;
  if (!TEST) throw new Error("APP_SECRET is not set");
  key = env("TEST_SECRET");
  if (key) return key;
  const file = join(DATA, "secret");
  mkdirSync(DATA, { recursive: true });
  if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600 });
  return (key = readFileSync(file, "utf8"));
}

export const hash = (text: string) => createHash("sha256").update(text).digest("hex");
export const sign = (what: string, text: string) => createHmac("sha256", secret()).update(`${what}:${text}`).digest("base64url");
/** For the log: what went wrong, without anyone's address in it. */
export const plainly = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/[^\s@"'<>]+@[^\s@"'<>]+/g, "(email)").slice(0, 300);
export const random = (bytes = 16) => randomBytes(bytes).toString("base64url");
export function same(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const sealKey = () => Buffer.from(hkdfSync("sha256", secret(), "", "delivery", 32));
export function seal(text: string) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", sealKey(), iv);
  const body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}
export function unseal(text: string) {
  const b = Buffer.from(text, "base64url"), d = createDecipheriv("aes-256-gcm", sealKey(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}

/** What a buyer can pay with here. A real way needs its keys, and a pretend one only works in a practice shop. */
export const ways = () => ({
  card: SHOP.provider === "live" ? LIVE_READY && !!env("PAYMENT_SECRET_KEY") && !!env("PAYMENT_WEBHOOK_SECRET") : TEST,
  crypto: SHOP.crypto && (SHOP.cryptoProvider === "live" ? !!env("NOWPAYMENTS_API_KEY") && !!env("NOWPAYMENTS_IPN_SECRET") : TEST),
});
/** Everything that must be true before real money can move. Empty means open. */
export function missing(): string[] {
  const out: string[] = [], need = (name: string, v: unknown) => { if (v === null || v === "" || v === false) out.push(name); };
  need("pricesConfirmed", SHOP.pricesConfirmed);
  need("legalName", SHOP.legalName); need("tier", SHOP.tier);
  need("delivery.method", SHOP.delivery.method); need("delivery.promise", SHOP.delivery.promise); need("delivery.promiseHours", SHOP.delivery.promiseHours);
  need("refundShort", SHOP.refundShort); need("refundLine", SHOP.refundLine); need("earlyEndLine", SHOP.earlyEndLine);
  for (const [k, v] of Object.entries(SHOP.support)) need(`support.${k}`, v);
  for (const [k, v] of Object.entries(SHOP.links)) need(`links.${k}`, v);
  for (const p of SHOP.plans) need(`plans.${p.id}.price.${SHOP.defaultCurrency}`, p.price[SHOP.defaultCurrency]);
  // One real way to pay is enough. The other stays hidden until it is ready too.
  const { card, crypto } = ways();
  if (!card && !crypto) {
    if ((SHOP.provider as string) === "mock") out.push("provider (still the pretend one)");
    need("LIVE_READY in src/server/pay/live.server.ts", LIVE_READY as boolean);
    for (const name of ["PAYMENT_SECRET_KEY", "PAYMENT_WEBHOOK_SECRET"]) need(name, env(name));
    out.push("or, for crypto alone: cryptoProvider \"live\" in src/config.ts, NOWPAYMENTS_API_KEY and NOWPAYMENTS_IPN_SECRET");
  }
  for (const name of ["APP_SECRET", "SITE_URL", "DATABASE_URL", "EMAIL_API_URL", "EMAIL_API_KEY", "EMAIL_FROM", "DESK_STAFF"]) need(name, env(name));
  return out;
}

let told = false;
/** The launch gate. A half-configured shop never takes money. */
export function open() {
  if (TEST) return true;
  const gaps = missing();
  if (gaps.length && !told) { told = true; console.error(`[shop] Payments are off. Fill these first: ${gaps.join(", ")}`); }
  return !gaps.length;
}

export function siteUrl(request?: Request) {
  return (env("SITE_URL") ?? (request ? new URL(request.url).origin : "http://localhost:5174")).replace(/\/$/, "");
}
