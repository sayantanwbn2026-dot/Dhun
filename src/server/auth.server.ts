import { createHash } from "node:crypto";
import { hash, random, siteUrl } from "./env.server";
import { email, json, z } from "./http.server";
import { Down, base, supa } from "./supa.server";

/*
  Sign-in with Google or with an email address, through Supabase. The browser never holds a token that a
  script could read: both live in HttpOnly cookies, and this server talks to
  Supabase as the visitor. It has no master key, so a mistake here still can't
  show one person another person's row.
*/
export type Me = { id: string; email: string; name: string | null; country: string | null; city: string | null; phone: string | null; blocked: boolean; completed_at: string | null; created_at: string; owner: boolean };
export type Session = { me: Me; token: string; suggested: string; ways: { google: boolean; password: boolean }; set: string[] };
/* ---------- cookies ---------- */
const secure = (r: Request) => siteUrl(r).startsWith("https:");
const full = (r: Request, name: string) => `${secure(r) ? "__Host-" : ""}dhun_${name}`;
/** Without `seconds` the browser drops the cookie when it closes. */
export const write = (r: Request, name: string, value: string, seconds?: number, site: "Lax" | "Strict" = "Lax") => `${full(r, name)}=${value}; Path=/; HttpOnly; SameSite=${site}${seconds === undefined ? "" : `; Max-Age=${seconds}`}${secure(r) ? "; Secure" : ""}`;
export const readCookie = (r: Request, name: string) => { const want = `${full(r, name)}=`; return (r.headers.get("cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(want))?.slice(want.length) || null; };
/** Says only that someone is signed in, so pages know whether it is worth asking who. */
const hint = (on: boolean, stay = true) => `dhun_in=${on ? 1 : ""}; Path=/; SameSite=Lax${on && !stay ? "" : `; Max-Age=${on ? 2_592_000 : 0}`}`;
/** `stay` is "Keep me signed in". The choice sits in its own cookie, so renewing a session doesn't lengthen it. */
const keep = (r: Request, t: Tokens, stay: boolean) => [write(r, "at", t.access_token, stay ? 3600 : undefined), write(r, "rt", t.refresh_token, stay ? 2_592_000 : undefined), stay ? write(r, "brief", "", 0) : write(r, "brief", "1"), hint(true, stay)];
export const forget = (r: Request) => [write(r, "at", "", 0), write(r, "rt", "", 0), write(r, "brief", "", 0), hint(false)];
export function withCookies(res: Response, set: string[]) { for (const c of set) res.headers.append("set-cookie", c); return res; }

/* ---------- who is asking ---------- */
export type Tokens = { access_token: string; refresh_token: string };
type Claims = { exp?: number; email?: string; user_metadata?: { full_name?: unknown; name?: unknown }; app_metadata?: { providers?: unknown } };
/** Read without trust. Supabase checks the signature on every call that uses the token. */
export const claims = (t: string): Claims => { try { return JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString()) as Claims; } catch { return {}; } };
const whoami = async (token: string) => { const r = await supa<Me | null>("/rest/v1/rpc/me", { token, body: {} }); return r.status === 200 ? r.body : null; };

const turning = new Map<string, Promise<Tokens | null>>();
/** A refresh token works once, so requests that arrive together share one refresh. */
export function refresh(rt: string) {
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
const made = (me: Me, token: string, set: string[]): Session => { const c = claims(token), m = c.user_metadata, by = Array.isArray(c.app_metadata?.providers) ? c.app_metadata.providers : []; return { me, token, set, suggested: plain(m?.full_name ?? m?.name), ways: { google: by.includes("google"), password: by.includes("email") } }; };

/** The signed-in visitor, or null. Send `set` back with the answer: it holds renewed cookies. */
export async function session(r: Request): Promise<Session | null> {
  const at = readCookie(r, "at"), rt = readCookie(r, "rt");
  if (at && (claims(at).exp ?? 0) * 1000 > Date.now() + 20_000) { const me = await whoami(at); if (me) return me.blocked ? null : made(me, at, []); }
  if (!rt) return null;
  const t = await refresh(rt), me = t && (await whoami(t.access_token));
  return t && me && !me.blocked ? made(me, t.access_token, keep(r, t, !readCookie(r, "brief"))) : null;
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
let ways = { google: false, email: false, at: 0 };
/** What has been switched on in Supabase. Asked again after a few minutes, or sooner while something is off. */
async function open() {
  if (Date.now() - ways.at < (ways.google && ways.email ? 300_000 : 15_000)) return ways;
  const { body: b } = await supa<{ external?: { google?: boolean; email?: boolean }; mailer_autoconfirm?: boolean }>("/auth/v1/settings");
  // Without "Confirm email" anyone could claim anyone's address and see their orders, so then it stays shut here.
  return (ways = { google: b?.external?.google === true, email: b?.external?.email === true && b.mailer_autoconfirm === false, at: Date.now() });
}
/** Only pages of this site, by name. Nothing from the address is ever followed as it is. */
export const PLACES = ["/account", "/side-b", "/studio", "/premium", "/desk", "/"] as const;
export const place = (v: string | null) => PLACES.find((p) => p === v) ?? "/account";
const go = (to: string, set: string[] = []) => withCookies(new Response(null, { status: 302, headers: { location: to, "cache-control": "no-store" } }), set);

export async function begin(r: Request) {
  const next = place(new URL(r.url).searchParams.get("next"));
  try { if (!(await open()).google) return go("/sign-in?problem=off"); } catch { return go("/sign-in?problem=down"); }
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
    return go(me.completed_at ? to : `/welcome?next=${encodeURIComponent(to)}`, [done, ...keep(r, t.body, true)]);
  } catch (e) { console.error("[auth]", (e as Error).message); return go("/sign-in?problem=down", [done]); }
}

/* ---------- with an email address ---------- */
// bcrypt reads 72 bytes, so a longer password would only look stronger.
const password = z.string().min(8).max(72).refine((p) => Buffer.byteLength(p) <= 72), code = z.string().regex(/^\d{6,10}$/), ticket = z.string().regex(/^[\w.-]{8,400}$/), after = { stay: z.boolean(), next: z.string().max(40).nullish() };
export const EmailAsk = z.discriminatedUnion("do", [
  z.object({ do: z.literal("in"), email, password: z.string().min(1).max(200), ...after }),
  z.object({ do: z.literal("up"), email, password, next: after.next }),
  z.object({ do: z.literal("again"), email }),
  z.object({ do: z.literal("forgot"), email, next: after.next }),
  z.object({ do: z.literal("code"), email, code, ...after }),
  z.object({ do: z.literal("reset"), email, code, password, ...after }),
  z.object({ do: z.literal("link"), ticket }),
  z.object({ do: z.literal("new"), pass: z.string().max(6000).regex(/^[\w-]+\.[\w-]+\.[\w-]+$/), ticket, password }),
]);
type Said = Partial<Tokens> & { error_code?: string };
const no = (error: string, status = 400) => json({ error }, status);
/** Supabase's reasons, in the few words the page knows. Nothing here tells whether an address has an account. */
const why = (r: { status: number; body: Said | null }) => {
  const c = r.body?.error_code ?? "";
  if (c === "email_address_not_authorized") { console.error("[auth] Supabase has no email service set up, so it only writes to the project's own team"); return no("mail", 503); }
  if (r.status === 429) return no("slow", 429);
  if (c === "weak_password") return no("weak");
  if (c === "signup_disabled" || c === "email_provider_disabled") return no("off", 503);
  if (c === "email_address_invalid") return no("email");
  return no("failed");
};
/** Remembers for an hour, in this browser only, which address asked for an email here, and where they were going. */
const asked = (r: Request, address: string, next: string | null | undefined) => write(r, "mark", `${hash(address.toLowerCase())}.${place(next ?? null)}`, 3600);
const mark = (r: Request) => { const [who = "", next = null] = (readCookie(r, "mark") ?? "").split("."); return { who, next }; };
/*
  The links in the emails. Supabase checks the link and sends the person to /sign-in with a ticket behind the #,
  which no server or log sees. The page hands it over here. It signs in only the browser that asked for that address:
  a link made by someone else does its one job and nothing more, so nobody lands in a stranger's account.
*/
async function byTicket(r: Request, ticket: string) {
  const { who, next } = mark(r), done = write(r, "mark", "", 0), t = await refresh(ticket), me = t && (await whoami(t.access_token));
  if (!t || !me) return null;
  if (me.blocked) return withCookies(no("blocked", 403), [done, ...forget(r)]);
  if (who !== hash(me.email.toLowerCase())) { await supa("/auth/v1/logout?scope=local", { token: t.access_token, method: "POST" }).catch(() => {}); return json({ done: true }); }
  const to = place(next);
  return withCookies(json({ to: me.completed_at ? to : `/welcome?next=${encodeURIComponent(to)}` }), [done, ...keep(r, t, true)]);
}
export async function byEmail(r: Request, a: z.infer<typeof EmailAsk>) {
  const ask = (path: string, body: unknown, o: { token?: string; method?: string } = {}) => supa<Said | null>(`/auth/v1/${path}`, { body, busy: true, ...o });
  try {
    if (!(await open()).email) return no("off", 503);
    if (a.do === "link") return (await byTicket(r, a.ticket)) ?? no("link");
    if (a.do === "new") { // from the link in the password email
      const p = await ask("user", { password: a.password }, { method: "PUT", token: a.pass });
      if (p.status === 401 || p.status === 403 || p.status === 404) return no("link");
      if (p.status >= 300 && p.body?.error_code !== "same_password") return why(p);
      await ask("logout?scope=others", undefined, { method: "POST", token: a.pass }).catch(() => {}); // whoever had the old password is out
      return (await byTicket(r, a.ticket)) ?? json({ done: true });
    }
    const back = `?redirect_to=${encodeURIComponent(`${siteUrl(r)}/sign-in`)}`;
    if (a.do === "up" || a.do === "again" || a.do === "forgot") {
      const s = a.do === "up" ? await ask(`signup${back}`, { email: a.email, password: a.password }) : a.do === "again" ? await ask(`resend${back}`, { type: "signup", email: a.email }) : await ask(`recover${back}`, { email: a.email });
      if (s.status >= 300) return why(s);
      return withCookies(json({ sent: true }), [asked(r, a.email, "next" in a ? a.next : mark(r).next)]);
    }
    const t = a.do === "in" ? await ask("token?grant_type=password", { email: a.email, password: a.password }) : await ask("verify", { type: a.do === "code" ? "signup" : "recovery", email: a.email, token: a.code });
    if (!t.body?.access_token || !t.body.refresh_token) {
      if (t.status === 429) return no("slow", 429);
      if (a.do !== "in") return no("code");
      if (t.body?.error_code !== "email_not_confirmed") return no("wrong");
      await ask(`resend${back}`, { type: "signup", email: a.email }); // the password was right, so send a fresh email
      return withCookies(no("unconfirmed"), [asked(r, a.email, a.next)]);
    }
    const tokens = t.body as Tokens, me = await whoami(tokens.access_token);
    if (!me) return no("failed");
    if (me.blocked) return withCookies(no("blocked", 403), forget(r));
    if (a.do === "reset") {
      const p = await ask("user", { password: a.password }, { method: "PUT", token: tokens.access_token });
      if (p.status >= 300 && p.body?.error_code !== "same_password") return why(p);
      await ask("logout?scope=others", undefined, { method: "POST", token: tokens.access_token }).catch(() => {}); // whoever had the old password is out
    }
    const to = place(a.next ?? null);
    return withCookies(json({ to: me.completed_at ? to : `/welcome?next=${encodeURIComponent(to)}` }), keep(r, tokens, a.stay));
  } catch (e) { if (e instanceof Down) { console.error("[auth]", e.message); return no("down", 503); } throw e; }
}
/* ---------- keeping an account safe ---------- */
export const SafetyAsk = z.discriminatedUnion("do", [
  z.object({ do: z.literal("password"), current: z.string().min(1).max(200), password }),
  z.object({ do: z.literal("others") }),
]);
/** Runs inside `signedIn`. A new password needs the current one, so an unlocked phone is not enough to take an account. */
export async function safety(r: Request, s: Session, a: z.infer<typeof SafetyAsk>) {
  const ask = (path: string, body: unknown, o: { token?: string; method?: string } = {}) => supa<Said | null>(`/auth/v1/${path}`, { body, busy: true, ...o });
  if (a.do === "others") { const x = await ask("logout?scope=others", undefined, { method: "POST", token: s.token }); return x.status < 300 ? json({ ok: true }) : no("failed"); }
  const t = await ask("token?grant_type=password", { email: s.me.email, password: a.current });
  if (t.status === 429) return no("slow", 429);
  if (!t.body?.access_token || !t.body.refresh_token) return no("wrong");
  const fresh = t.body as Tokens;
  s.set = keep(r, fresh, !readCookie(r, "brief")); // the check made a new session. It takes over from the old one
  const p = await ask("user", { password: a.password, current_password: a.current }, { method: "PUT", token: fresh.access_token });
  if (p.status >= 300) return p.body?.error_code === "same_password" ? no("same") : why(p);
  await ask("logout?scope=others", undefined, { method: "POST", token: fresh.access_token }).catch(() => {});
  return json({ ok: true });
}
export async function leave(r: Request) {
  const s = await session(r).catch(() => null);
  if (s) await supa("/auth/v1/logout?scope=local", { token: s.token, method: "POST" }).catch(() => {});
  return withCookies(json({ ok: true }), forget(r));
}
