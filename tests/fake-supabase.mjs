// A stand-in for Supabase and Google on this computer: the real account rules, on a throwaway database.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import { PGlite } from "@electric-sql/pglite";

/** What Supabase has before the first migration, as far as the rules here can see it. */
export const AUTH = `
create role anon; create role authenticated;
create schema auth; grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_app_meta_data jsonb, email_confirmed_at timestamptz, password text, encrypted_password text generated always as (password) stored, confirmation_sent_at timestamptz, email_change_sent_at timestamptz, last_sign_in_at timestamptz, created_at timestamptz not null default now(), is_anonymous boolean not null default false, is_sso_user boolean not null default false);
create table auth.identities (user_id uuid references auth.users on delete cascade, provider text, identity_data jsonb);
create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users on delete cascade);
create schema storage; grant usage on schema storage to anon, authenticated;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets, name text, metadata jsonb, created_at timestamptz not null default now(), unique (bucket_id, name));
alter table storage.objects enable row level security; grant select, insert, delete on storage.objects to authenticated;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;`;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");

export async function fake({ port = 0, owner = null, life = 3600 } = {}) {
  const db = new PGlite(), dir = new URL("../supabase/migrations/", import.meta.url);
  await db.exec(AUTH);
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(f, dir), "utf8"));
  /** `next` is who Google says is signing in. */
  const state = { on: true, email: true, autoconfirm: false, mail: true, inbox: new Map(), links: new Map(), files: new Map(), down: false, stuck: false, life, next: { email: "asha@example.com", name: "Asha Rao" }, calls: [] }, codes = new Map(), refresh = new Map(), tokens = new Map();
  let line = Promise.resolve();
  const as = (id, sql, params) => (line = line.catch(() => {}).then(async () => {
    await db.exec(`select set_config('request.jwt.claim.sub', '${id ?? ""}', false); set role ${id ? "authenticated" : "anon"}`);
    try { return (await db.query(sql, params)).rows; } finally { await db.exec("reset role"); }
  }));
  const session = async (user, sid = randomUUID()) => {
    const access_token = `${b64({ alg: "none" })}.${b64({ sub: user.id, email: user.email, exp: Math.floor(Date.now() / 1000) + state.life, user_metadata: { full_name: user.name }, app_metadata: { providers: [user.raw_app_meta_data?.provider] } })}.${randomBytes(8).toString("hex")}`, refresh_token = randomBytes(12).toString("hex");
    await db.query("insert into auth.sessions values ($1, $2) on conflict do nothing", [sid, user.id]); await db.query("update auth.users set last_sign_in_at = now() where id = $1", [user.id]);
    tokens.set(access_token, { user, sid, until: Date.now() + state.life * 1000 }); refresh.set(refresh_token, { user, sid });
    return { access_token, refresh_token };
  };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://x"), p = url.searchParams;
    const parts = []; for await (const c of req) parts.push(c);
    const bytes = Buffer.concat(parts), body = bytes.length && /json/.test(req.headers["content-type"] ?? "") ? JSON.parse(bytes.toString()) : {}, send = (s, b) => { res.writeHead(s, { "content-type": "application/json" }).end(b === undefined ? "" : JSON.stringify(b)); };
    state.calls.push(`${req.method} ${url.pathname}`);
    try {
      if (url.pathname === "/test/add") { await add(body.email, body.password); return send(200, {}); } // only here: fills a copy to look at by hand
      if (url.pathname === "/auth/v1/settings") return send(200, { external: { google: state.on, email: state.email }, mailer_autoconfirm: state.autoconfirm });
      const mail = (kind) => { const code = String(Math.floor(1e5 + Math.random() * 9e5)); state.inbox.set(`${kind}:${body.email.toLowerCase()}`, code); state.links.set(`${kind}:${body.email.toLowerCase()}`, `/auth/v1/verify?token=${code}&type=${kind}&email=${encodeURIComponent(body.email)}&redirect_to=${encodeURIComponent(p.get("redirect_to") ?? "")}`); };
      const person = async () => (await db.query("select * from auth.users where email = $1", [String(body.email).toLowerCase()])).rows[0];
      if (["/auth/v1/signup", "/auth/v1/resend", "/auth/v1/recover"].includes(url.pathname)) {
        if (!state.mail) return send(400, { error_code: "email_address_not_authorized" });
        if (state.mail !== true) return send(429, { code: 429, error_code: "over_email_send_rate_limit", msg: state.mail }); // what it says tells the two kinds apart
        const u = await person();
        if (url.pathname.endsWith("recover")) { if (u) mail("recovery"); return send(200, {}); }
        if (!u && url.pathname.endsWith("signup")) await db.query("insert into auth.users (email, password, raw_app_meta_data, confirmation_sent_at) values ($1, $2, $3, now())", [body.email.toLowerCase(), body.password, { provider: "email" }]);
        if (!u?.email_confirmed_at) mail("signup");
        return send(200, {}); // the same answer when the address is taken
      }
      if (url.pathname === "/auth/v1/verify" && req.method === "GET") { // the link in the email: it goes back to the site with a session behind the #
        const to = p.get("redirect_to"), k = `${p.get("type")}:${p.get("email").toLowerCase()}`, back = (q) => { res.writeHead(303, { location: `${to}#${new URLSearchParams(q)}` }).end(); };
        if (state.inbox.get(k) !== p.get("token")) return back({ error: "access_denied", error_code: "otp_expired", error_description: "Email link is invalid or has expired" });
        state.inbox.delete(k); const u = (await db.query("update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where email = $1 returning *", [p.get("email").toLowerCase()])).rows[0];
        return back({ ...(await session(u)), expires_in: "3600", token_type: "bearer", type: p.get("type") });
      }
      if (url.pathname === "/auth/v1/verify") {
        const k = `${body.type}:${body.email.toLowerCase()}`;
        if (!state.inbox.has(k) || state.inbox.get(k) !== body.token) return send(403, { error_code: "otp_expired" });
        state.inbox.delete(k); await db.query("update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where email = $1", [body.email.toLowerCase()]);
        return send(200, await session(await person()));
      }
      if (url.pathname === "/auth/v1/token" && p.get("grant_type") === "password") {
        const u = await person();
        if (!u?.password || u.password !== body.password) return send(400, { error_code: "invalid_credentials" });
        return u.email_confirmed_at ? send(200, await session(u)) : send(400, { error_code: "email_not_confirmed" });
      }
      if (url.pathname === "/auth/v1/authorize") { // Google says yes at once
        const code = randomUUID(); codes.set(code, { challenge: p.get("code_challenge"), who: state.next });
        res.writeHead(302, { location: `${p.get("redirect_to")}?code=${code}` }).end(); return;
      }
      if (url.pathname === "/auth/v1/token" && p.get("grant_type") === "pkce") {
        const c = codes.get(body.auth_code); codes.delete(body.auth_code);
        if (!c || createHash("sha256").update(body.code_verifier ?? "").digest("base64url") !== c.challenge) return send(400, { error: "bad" });
        let [u] = (await db.query("select id, email, raw_app_meta_data from auth.users where email = $1", [c.who.email])).rows;
        if (!u) {
          [u] = (await db.query("insert into auth.users (email, raw_app_meta_data, email_confirmed_at) values ($1, $2, now()) returning id, email, raw_app_meta_data", [c.who.email, { provider: "google" }])).rows;
          await db.query("insert into auth.identities values ($1, 'google', $2)", [u.id, { email: u.email, email_verified: true }]);
        }
        return send(200, await session({ ...u, name: c.who.name }));
      }
      if (url.pathname === "/auth/v1/token") {
        const r = refresh.get(body.refresh_token); refresh.delete(body.refresh_token); // works once
        if (!r || !(await db.query("select 1 from auth.sessions where id = $1", [r.sid])).rows.length) return send(400, { error: "bad" });
        return send(200, await session(r.user, r.sid));
      }
      if (url.pathname.startsWith("/storage/v1/object/public/site/")) { const f = state.files.get(decodeURIComponent(url.pathname.slice(31))); if (!f) return send(400, {}); res.writeHead(200, { "content-type": f.type, "content-length": f.bytes.length }).end(f.bytes); return; }
      const eq = (k) => (p.get(k) ?? "").replace("eq.", "");
      const t = tokens.get((req.headers.authorization ?? "").replace("Bearer ", "")), id = t && t.until > Date.now() ? t.user.id : null;
      if (req.headers.authorization && !id) return send(401, { message: "JWT" });
      if (url.pathname === "/auth/v1/logout") { await db.query(p.get("scope") === "others" ? "delete from auth.sessions where user_id = (select user_id from auth.sessions where id = $1) and id <> $1" : "delete from auth.sessions where id = $1", [t?.sid]); return send(204); }
      if (url.pathname === "/auth/v1/user" && req.method === "PUT") { if (body.password === "password") return send(422, { error_code: "weak_password" }); await db.query("update auth.users set password = $1 where id = $2", [body.password, id]); return send(200, {}); }
      if (url.pathname === "/rest/v1/cms_live" && state.stuck) return;
      if (url.pathname === "/rest/v1/cms_live") return state.down ? send(503, {}) : send(200, await as(id, "select id, body, published_at from public.cms_live"));
      if (url.pathname === "/rest/v1/cms_drafts") return send(200, await as(id, "select id, body, rev, updated_at from public.cms_drafts"));
      if (url.pathname === "/rest/v1/cms_history") return send(200, p.get("n") ? await as(id, "select n, id, at, body from public.cms_history where n = $1", [eq("n")]) : p.get("id")?.startsWith("eq.") ? await as(id, "select n, id, at from public.cms_history where id = $1 order by n desc", [eq("id")]) : await as(id, "select n, id, at from public.cms_history order by n desc"));
      if (url.pathname === "/rest/v1/rpc/cms_enter") return send(200, (await as(id, "select public.cms_enter() as x"))[0].x);
      if (url.pathname === "/rest/v1/rpc/cms_save") return send(200, Number((await as(id, "select public.cms_save($1, $2::jsonb, $3) as x", [body.doc, body.content === null ? null : JSON.stringify(body.content), body.seen]))[0].x));
      if (url.pathname === "/rest/v1/rpc/cms_publish") return send(200, (await as(id, "select public.cms_publish($1::jsonb) as x", [JSON.stringify(body.docs)]))[0].x);
      if (url.pathname === "/rest/v1/rpc/cms_remove") { await as(id, "select public.cms_remove($1)", [body.doc]); return send(204); }
      if (url.pathname === "/storage/v1/object/list/site") return send(200, await as(id, "select name, created_at, metadata from storage.objects where bucket_id = 'site' order by created_at desc"));
      if (url.pathname === "/storage/v1/object/site" && req.method === "DELETE") { for (const n of body.prefixes) { if ((await as(id, "delete from storage.objects where bucket_id = 'site' and name = $1 returning name", [n])).length) state.files.delete(n); } return send(200, []); }
      if (url.pathname.startsWith("/storage/v1/object/site/")) { const n = decodeURIComponent(url.pathname.slice(24)), type = req.headers["content-type"]; await as(id, "insert into storage.objects (bucket_id, name, metadata) values ('site', $1, $2)", [n, { size: bytes.length, mimetype: type }]); state.files.set(n, { type, bytes }); return send(200, { Key: n }); }
      if (url.pathname === "/rest/v1/rpc/me") return send(200, (await as(id, "select public.me() as m"))[0].m);
      const fn = /^\/rest\/v1\/rpc\/((?:chat|customer|main|admin)\w*|set_blocked)$/.exec(url.pathname)?.[1];
      if (fn) { const k = Object.keys(body); return send(200, (await as(id, `select public.${fn}(${k.map((x, i) => `"${x}" => $${i + 1}`)}) as x`, k.map((x) => body[x])))[0].x); }
      if (url.pathname === "/rest/v1/rpc/delete_me") { await as(id, "select public.delete_me()"); return send(204); }
      if (url.pathname === "/rest/v1/profiles") { const k = Object.keys(body); return send(200, await as(id, `update public.profiles set ${k.map((x, i) => `"${x}" = $${i + 2}`)} where id = $1 returning *`, [eq("id"), ...k.map((x) => body[x])])); }
      if (url.pathname === "/rest/v1/beats") {
        if (req.method === "GET") return send(200, await as(id, "select id, name, recipe, created_at from public.beats order by created_at desc"));
        if (req.method === "DELETE") { await as(id, "delete from public.beats where id = $1", [eq("id")]); return send(204); }
        return send(201, await as(id, "insert into public.beats (name, recipe) values ($1, $2) returning id, name, recipe, created_at", [body.name, body.recipe]));
      }
      send(404, {});
    } catch (e) { send(/permission|security|not_|admin_main|blocked/.test(e.message) ? 403 : 400, { message: e.message }); }
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  /** What Supabase's own dashboard does under Users, Add user, with "Auto confirm" ticked. */
  const add = async (email, password) => { const { rows: [u] } = await db.query("insert into auth.users (email, password, raw_app_meta_data, email_confirmed_at) values ($1, $2, $3, now()) returning id", [email, password, { provider: "email" }]); await db.query("insert into auth.identities values ($1, 'email', $2)", [u.id, { email }]); };
  // The main account of a shop that is already running.
  if (owner) { await add(owner, "main-pass-42x"); await db.query("insert into private.editors (user_id) select id from auth.users where email = $1", [owner]); }
  return { add, url: `http://127.0.0.1:${server.address().port}`, state, db, close: async () => { server.closeAllConnections(); server.close(); if (!db.closed) await db.close(); } };
}
// `node tests/fake-supabase.mjs 54329` keeps one running to click through by hand.
if (process.argv[1]?.endsWith("fake-supabase.mjs")) console.log(`Set SUPABASE_URL=${(await fake({ port: Number(process.argv[2] ?? 54329), owner: process.argv[3] ?? "owner@example.com" })).url}`);
