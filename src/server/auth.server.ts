import { createHash } from "node:crypto";
import { SUPABASE } from "@/config";
import { env, hash, random, siteUrl } from "./env.server";
import { json } from "./http.server";

/*
  Sign-in with Google, through Supabase. The browser never holds a token that a
  script could read: both live in HttpOnly cookies, and this server talks to
  Supabase as the visitor. It has no master key, so a mistake here still can't
  show one person another person's row.
*/
const base = () => (env("SUPABASE_URL") ?? SUPABASE.url).replace(/\/$/, ""), key = () => env("SUPABASE_KEY") ?? SUPABASE.key;

export type Me = { id: string; email: string; name: string | null; country: string | null; city: string | null; phone: string | null; blocked: boolean; completed_at: string | null; created_at: string; owner: boolean };
export type Session = { me: Me; token: string; suggested: string; set: string[] };
export class Down extends Error {}

export async function supa<T>(path: string, o: { method?: string; token?: string; body?: unknown; prefer?: string } = {}): Promise<{ status: number; body: T }> {
  let r: Response;
  try {
    r = await fetch(base() + path, {
      method: o.method ?? (o.body === undefined ? "GET" : "POST"), signal: AbortSignal.timeout(8000), redirect: "error",
      headers: { apikey: key(), "content-type": "application/json", ...(o.token ? { authorization: `Bearer ${o.token}` } : {}), ...(o.prefer ? { prefer: o.prefer } : {}) },
      ...(o.body === undefined ? {} : { body: JSON.stringify(o.body) }),
    });
  } catch { throw new Down("Supabase did not answer"); }
  if (r.status >= 500 || r.status === 429) throw new Down(`Supabase answered ${r.status}`);
  const text = await r.text();
  try { return { status: r.status, body: (text ? JSON.parse(text) : null) as T }; } catch { throw new Down("Supabase sent something unreadable"); }
}

/* ---------- cookies ---------- */
const secure = (r: Request) => siteUrl(r).startsWith("https:");
const full = (r: Request, name: string) => `${secure(r) ? "__Host-" : ""}dhun_${name}`;
const write = (r: Request, name: string, value: string, seconds: number) => `${full(r, name)}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure(r) ? "; Secure" : ""}`;
const readCookie = (r: Request, name: string) => { const want = `${full(r, name)}=`; return (r.headers.get("cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(want))?.slice(want.length) || null; };
/** Says only that someone is signed in, so pages know whether it is worth asking who. */
const hint = (on: boolean) => `dhun_in=${on ? 1 : ""}; Path=/; SameSite=Lax; Max-Age=${on ? 2_592_000 : 0}`;
const keep = (r: Request, t: Tokens) => [write(r, "at", t.access_token, 3600), write(r, "rt", t.refresh_token, 2_592_000), hint(true)];
export const forget = (r: Request) => [write(r, "at", "", 0), write(r, "rt", "", 0), hint(false)];
export function withCookies(res: Response, set: string[]) { for (const c of set) res.headers.append("set-cookie", c); return res; }

/* ---------- who is asking ---------- */
type Tokens = { access_token: string; refresh_token: string };
type Claims = { exp?: number; user_metadata?: { full_name?: unknown; name?: unknown } };
/** Read without trust. Supabase checks the signature on every call that uses the token. */
const claims = (t: string): Claims => { try { return JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString()) as Claims; } catch { return {}; } };
const whoami = async (token: string) => { const r = await supa<Me | null>("/rest/v1/rpc/me", { token, body: {} }); return r.status === 200 ? r.body : null; };

const turning = new Map<string, Promise<Tokens | null>>();
/** A refresh token works once, so requests that arrive together share one refresh. */
function refresh(rt: string) {
  const id = hash(rt);
  let p = turning.get(id);
  if (!p) {
    p = supa<Tokens>("/auth/v1/token?grant_type=refresh_token", { body: { refresh_token: rt } }).then((r) => (r.status === 200 && r.body?.access_token ? r.body : null));
    turning.set(id, p);
    p.then(() => setTimeout(() => turning.delete(id), 10_000).unref(), () => turning.delete(id));
  }
  return p;
}
const plain = (v: unknown) => (typeof v === "string" ? v.replace(/[\p{C}<>]/gu, "").trim().slice(0, 80) : "");
const made = (me: Me, token: string, set: string[]): Session => { const m = claims(token).user_metadata; return { me, token, set, suggested: plain(m?.full_name ?? m?.name) }; };

/** The signed-in visitor, or null. Send `set` back with the answer: it holds renewed cookies. */
export async function session(r: Request): Promise<Session | null> {
  const at = readCookie(r, "at"), rt = readCookie(r, "rt");
  if (at && (claims(at).exp ?? 0) * 1000 > Date.now() + 20_000) { const me = await whoami(at); if (me) return me.blocked ? null : made(me, at, []); }
  if (!rt) return null;
  const t = await refresh(rt), me = t && (await whoami(t.access_token));
  return t && me && !me.blocked ? made(me, t.access_token, keep(r, t)) : null;
}

/** Runs `work` for someone signed in. Everyone else gets 401 and clean cookies. */
export async function signedIn(r: Request, work: (s: Session) => Promise<Response>) {
  try {
    const s = await session(r);
    if (!s) return withCookies(json({ error: "login" }, 401), readCookie(r, "rt") || readCookie(r, "at") ? forget(r) : []);
    return withCookies(await work(s), s.set);
  } catch (e) { if (e instanceof Down) { console.error("[auth]", e.message); return json({ error: "down" }, 503); } throw e; }
}

/* ---------- signing in ---------- */
let ready = { on: false, at: 0 };
/** Whether Google has been switched on in Supabase. Asked at most once a minute. */
export async function googleOn() {
  if (Date.now() - ready.at < (ready.on ? 300_000 : 15_000)) return ready.on;
  const r = await supa<{ external?: { google?: boolean } }>("/auth/v1/settings");
  ready = { on: r.body?.external?.google === true, at: Date.now() };
  return ready.on;
}
/** Only pages of this site, by name. Nothing from the address is ever followed as it is. */
export const PLACES = ["/account", "/side-b", "/premium", "/desk", "/"] as const;
export const place = (v: string | null) => PLACES.find((p) => p === v) ?? "/account";
const go = (to: string, set: string[] = []) => withCookies(new Response(null, { status: 302, headers: { location: to, "cache-control": "no-store" } }), set);

export async function begin(r: Request) {
  const next = place(new URL(r.url).searchParams.get("next"));
  try { if (!(await googleOn())) return go("/sign-in?problem=off"); } catch { return go("/sign-in?problem=down"); }
  // The secret half stays in this browser's cookie, so a sign-in link made by someone else is useless here.
  const verifier = random(48), to = new URL(`${base()}/auth/v1/authorize`);
  to.search = new URLSearchParams({ provider: "google", redirect_to: `${siteUrl(r)}/api/auth/callback`, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "s256", prompt: "select_account" }).toString();
  return go(to.href, [write(r, "go", `${verifier}.${next}`, 600)]);
}
export async function finish(r: Request) {
  const u = new URL(r.url).searchParams, code = u.get("code"), [verifier, next] = (readCookie(r, "go") ?? "").split("."), done = write(r, "go", "", 0);
  if (!code) return go(`/sign-in?problem=${u.get("error") === "access_denied" ? "cancelled" : "failed"}`, [done]);
  if (!verifier || code.length > 200) return go("/sign-in?problem=expired", [done]);
  try {
    const t = await supa<Tokens>("/auth/v1/token?grant_type=pkce", { body: { auth_code: code, code_verifier: verifier } });
    if (t.status !== 200 || !t.body?.access_token) return go("/sign-in?problem=expired", [done]);
    const me = await whoami(t.body.access_token);
    if (!me || me.blocked) return go(`/sign-in?problem=${me ? "blocked" : "failed"}`, [done, ...forget(r)]);
    const to = place(next);
    return go(me.completed_at ? to : `/welcome?next=${encodeURIComponent(to)}`, [done, ...keep(r, t.body)]);
  } catch (e) { console.error("[auth]", (e as Error).message); return go("/sign-in?problem=down", [done]); }
}
export async function leave(r: Request) {
  const s = await session(r).catch(() => null);
  if (s) await supa("/auth/v1/logout?scope=local", { token: s.token, method: "POST" }).catch(() => {});
  return withCookies(json({ ok: true }), forget(r));
}
