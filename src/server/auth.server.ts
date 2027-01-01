import { createHash } from "node:crypto";
import { hash, plainly, random, siteUrl } from "./env.server";
import { email, json, z } from "./http.server";
import { Down, base, supa } from "./supa.server";

/*
  Sign-in with Google or with an email address, through Supabase. The browser never holds a token that a
  script could read: both live in HttpOnly cookies, and this server talks to
  Supabase as the visitor. It has no master key, so a mistake here still can't
  show one person another person's row.
*/
export type Me = { id: string; email: string; name: string | null; country: string | null; city: string | null; phone: string | null; blocked: boolean; completed_at: string | null; created_at: string; owner: boolean; /** The one owner nobody can remove. Every other owner is an admin it added. */ main?: boolean };
export type Session = { me: Me; token: string; suggested: string; ways: { google: boolean; password: boolean }; set: string[] };
/* ---------- cookies ---------- */
const secure = (r: Request) => siteUrl(r).startsWith("https:");
const full = (r: Request, name: string) => `${secure(r) ? "__Host-" : ""}dhun_${name}`;
/** Without `seconds` the browser drops the cookie when it closes. */
export const write = (r: Request, name: string, value: string, seconds?: number, site: "Lax" | "Strict" = "Lax") => `${full(r, name)}=${value}; Path=/; HttpOnly; SameSite=${site}${seconds === undefined ? "" : `; Max-Age=${seconds}`}${secure(r) ? "; Secure" : ""}`;
export const readCookie = (r: Request, name: string) => { const want = `${full(r, name)}=`; return (r.headers.get("cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(want))?.slice(want.length) || null; };
/** Says only that someone is signed in, so pages know whether it is worth asking who. */
const hint = (r: Request, on: boolean, stay = true) => `dhun_in=${on ? 1 : ""}; Path=/; SameSite=Lax${on && !stay ? "" : `; Max-Age=${on ? 2_592_000 : 0}`}${secure(r) ? "; Secure" : ""}`;
/** Clears the cookies of that name this browser sent. */
const drop = (r: Request, ...names: string[]) => names.filter((n) => readCookie(r, n)).map((n) => write(r, n, "", 0));
/** `stay` is "Keep me signed in". The choice sits in its own cookie, so renewing a session doesn't lengthen it. */
const keep = (r: Request, t: Tokens, stay: boolean) => [write(r, "at", t.access_token, stay ? 3600 : undefined), write(r, "rt", t.refresh_token, stay ? 2_592_000 : undefined), stay ? write(r, "brief", "", 0) : write(r, "brief", "1"), hint(r, true, stay), ...drop(r, "cms_at", "cms_rt")];
/**
 * The main account runs the shop, so it is kept apart from being a customer: two weeks at most, and its cookies are
 * sent only from this site's own pages. A browser is signed in as one or the other, never both.
 */
export const keepMain = (r: Request, t: Tokens) => [write(r, "cms_at", t.access_token, 3600, "Strict"), write(r, "cms_rt", t.refresh_token, 1_209_600, "Strict"), hint(r, true), ...drop(r, "at", "rt", "brief")];
export const forget = (r: Request) => [write(r, "at", "", 0), write(r, "rt", "", 0), write(r, "brief", "", 0), hint(r, false), ...drop(r, "cms_at", "cms_rt", "desk")];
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
  const main = !!(readCookie(r, "cms_rt") ?? readCookie(r, "cms_at")), at = readCookie(r, main ? "cms_at" : "at"), rt = readCookie(r, main ? "cms_rt" : "rt");
  // From before the main account had its own place: the same sign-in carries on there.
  const moved = (me: Me) => (me.owner && !main && at && rt ? keepMain(r, { access_token: at, refresh_token: rt }) : []);
  if (at && (claims(at).exp ?? 0) * 1000 > Date.now() + 20_000) { const me = await whoami(at); if (me) return me.blocked || (main && !me.owner) ? null : made(me, at, moved(me)); }
  if (!rt) return null;
  const t = await refresh(rt), me = t && (await whoami(t.access_token));
  return t && me && !me.blocked && (!main || me.owner) ? made(me, t.access_token, renew(r, me, t)) : null;
}
/** This browser's own pass, without asking whose it is. For calls where the database looks at that itself. */
export async function pass(r: Request): Promise<{ token: string | null; main: boolean; set: string[] }> {
  const main = !!(readCookie(r, "cms_rt") ?? readCookie(r, "cms_at")), at = readCookie(r, main ? "cms_at" : "at"), rt = readCookie(r, main ? "cms_rt" : "rt");
  if (at && (claims(at).exp ?? 0) * 1000 > Date.now() + 20_000) return { token: at, main, set: [] };
  const t = rt ? await refresh(rt) : null;
  return t ? { token: t.access_token, main, set: main ? keepMain(r, t) : keep(r, t, !readCookie(r, "brief")) } : { token: null, main, set: [] };
}
const renew = (r: Request, me: Me, t: Tokens) => (me.owner ? keepMain(r, t) : keep(r, t, !readCookie(r, "brief")));
/** Where someone goes once they are in, and what their browser keeps. */
const landed = (r: Request, me: Me, t: Tokens, stay: boolean, next: string | null | undefined) => {
  if (me.owner) return { to: "/dashboard", set: keepMain(r, t) };
  const to = place(next ?? null);
  return { to: me.completed_at ? to : `/welcome?next=${encodeURIComponent(to)}`, set: keep(r, t, stay) };
};

/** Runs `work` for someone signed in. Everyone else gets 401 and clean cookies. */
export async function signedIn(r: Request, work: (s: Session) => Promise<Response>) {
  try {
    const s = await session(r);
    if (!s) return withCookies(json({ error: "login" }, 401), ["rt", "at", "cms_rt", "cms_at"].some((n) => readCookie(r, n)) ? forget(r) : []);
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
export const PLACES = ["/account", "/side-b", "/studio", "/premium", "/help", "/"] as const;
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
    const { to, set } = landed(r, me, t.body, true, next);
    return go(to, [done, ...set]);
  } catch (e) { console.error("[auth]", plainly(e)); return go("/sign-in?problem=down", [done]); }
}

/* ---------- with an email address ---------- */
const COMMON = "password passwort passw0rd p@ssword p@ssw0rd qwerty qwertyuiop qwertyui asdfghjkl asdfghjk zxcvbnm 1q2w3e4r 1q2w3e4r5t 1qaz2wsx qazwsxedc iloveyou sunshine princess football baseball superman batman pokemon starwars dragon monkey shadow master michael jennifer computer internet whatever trustno1 welcome letmein changeme administrator admin login secret abc123 india cricket krishna sairam bismillah spotify premium music dhun".split(" ");
/** The first ones anyone would guess: a common word with a few figures or marks around it, one key or a run of keys, or their own address. */
export function easy(password: string, email: string) {
  const p = password.toLowerCase(), bare = p.replace(/^[\d\W_]+|[\d\W_]+$/g, ""), own = email.toLowerCase().split("@")[0];
  if (COMMON.includes(p) || COMMON.includes(bare) || new Set(p).size < 4) return true;
  if ("01234567890123456789 98765432109876543210 abcdefghijklmnopqrstuvwxyz".includes(p)) return true;
  return p === email.toLowerCase() || (own.length > 3 && p.replace(own, "").replace(/[\d\W_]/g, "") === "" && p.includes(own));
}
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
type Said = Partial<Tokens> & { error_code?: string; msg?: string };
const no = (error: string, status = 400) => json({ error }, status);
/** Supabase's reasons, in the few words the page knows. Nothing here tells whether an address has an account. */
const why = (r: { status: number; body: Said | null }) => {
  const c = r.body?.error_code ?? "";
  if (c === "email_address_not_authorized") { console.error("[auth] Supabase has no email service set up, so it only writes to the project's own team"); return no("mail", 503); }
  if (c === "over_email_send_rate_limit") {
    // One code for two things: this person asked a moment ago, or the whole site has used up its emails for the hour and nothing was sent.
    if (/only request this after/i.test(r.body?.msg ?? "")) return no("slow", 429);
    console.error("[auth] Supabase sends no more emails this hour. An email service of your own (Authentication, Emails, SMTP Settings) lifts that"); return no("full", 503);
  }
  if (r.status === 429) return no("busy", 429);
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
  const { to, set } = landed(r, me, t, true, next);
  return withCookies(json({ to }), [done, ...set]);
}
export async function byEmail(r: Request, a: z.infer<typeof EmailAsk>) {
  const ask = (path: string, body: unknown, o: { token?: string; method?: string } = {}) => supa<Said | null>(`/auth/v1/${path}`, { body, busy: true, ...o });
  try {
    if (!(await open()).email) return no("off", 503);
    // Said before anything is sent, so nobody waits for an email that can't come.
    if ((a.do === "up" || a.do === "reset" || a.do === "new") && easy(a.password, a.do === "new" ? (claims(a.pass).email ?? "") : a.email)) return no("weak");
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
      if (t.status === 429) return no("busy", 429);
      if (a.do !== "in") return no("code");
      if (t.body?.error_code !== "email_not_confirmed") return no("wrong");
      const s = await ask(`resend${back}`, { type: "signup", email: a.email }), stuck = s.status >= 300 ? why(s) : null; // the password was right, so send a fresh email
      if (stuck?.status === 503) return stuck; // none went out, so the page must not say so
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
    const { to, set } = landed(r, me, tokens, a.stay, a.next);
    return withCookies(json({ to }), set);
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
  if (a.do === "password" && easy(a.password, s.me.email)) return no("weak");
  if (a.do === "others") { const x = await ask("logout?scope=others", undefined, { method: "POST", token: s.token }); return x.status < 300 ? json({ ok: true }) : no("failed"); }
  const t = await ask("token?grant_type=password", { email: s.me.email, password: a.current });
  if (t.status === 429) return no("slow", 429);
  if (!t.body?.access_token || !t.body.refresh_token) return no("wrong");
  const fresh = t.body as Tokens;
  s.set = renew(r, s.me, fresh); // the check made a new session. It takes over from the old one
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
