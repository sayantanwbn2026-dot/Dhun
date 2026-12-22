// Checks the account rules themselves, on a throwaway Postgres with a stand-in for Supabase's auth schema.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

const AUTH = `
create role anon; create role authenticated;
create schema auth; grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_app_meta_data jsonb, email_confirmed_at timestamptz);
create table auth.identities (user_id uuid references auth.users on delete cascade, provider text, identity_data jsonb);
create table auth.sessions (id int generated always as identity, user_id uuid references auth.users on delete cascade);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;`;
const FULL = "update public.profiles set name = 'Asha Rao', country = 'IN', city = 'Pune', phone = '+919812345678'";

test("account rules in the database", async (t) => {
  const db = new PGlite(), dir = new URL("../supabase/migrations/", import.meta.url);
  await db.exec(AUTH);
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(f, dir), "utf8"));
  const join = async (email, { provider = "google", verified = true, confirmed = true } = {}) => {
    const { rows: [u] } = await db.query("insert into auth.users (email, raw_app_meta_data, email_confirmed_at) values ($1, $2, $3) returning id", [email, { provider }, confirmed ? new Date() : null]);
    await db.query("insert into auth.identities values ($1, $2, $3)", [u.id, provider, { email, email_verified: verified }]);
    await db.query("insert into auth.sessions (user_id) values ($1)", [u.id]);
    return u.id;
  };
  /** Runs one statement the way the API would for this person. */
  const as = async (id, sql, params = []) => {
    await db.exec(`select set_config('request.jwt.claim.sub', '${id ?? ""}', false); set role ${id ? "authenticated" : "anon"}`);
    try { return (await db.query(sql, params)).rows; } finally { await db.exec("reset role"); }
  };
  const refused = (p) => assert.rejects(p, /permission denied|row-level security|not_|blocked|violates|beat_limit|Google or an email/);
  await db.query("insert into private.owners values ('owner@example.com')");
  const a = await join("a@example.com"), b = await join("B@Example.com"), owner = await join("owner@example.com");
  const recipe = "A".repeat(60);

  await t.test("accounts are made with Google or an email address, nothing else", async () => {
    await refused(join("x@example.com", { provider: "phone" })); await refused(join("x@example.com", { provider: "github" })); await refused(join("", { provider: "email" }));
    await refused(db.query("insert into auth.users (email) values ('y@example.com')"));
  });
  await t.test("an email address counts only once it is confirmed", async () => {
    const e = await join("e@example.com", { provider: "email", confirmed: false }), me = async () => (await as(e, "select public.me() as m"))[0]?.m ?? null;
    assert.equal(await me(), null);
    await refused(as(e, "insert into public.beats (name, recipe) values ('x', $1)", ["A".repeat(60)]));
    await db.query("update auth.users set email = 'a2@example.com' where id = $1", [e]); assert.equal(await me(), null);
    await db.query("update auth.users set email = 'e@example.com', email_confirmed_at = now() where id = $1", [e]);
    assert.equal((await me()).email, "e@example.com");
    await db.query("delete from auth.users where id = $1", [e]);
  });
  await t.test("the owner's address without the owner's Google sign-in has no powers", async () => {
    await db.query("insert into private.owners values ('boss@example.com')");
    const p = await join("boss@example.com", { provider: "email" });
    assert.equal((await as(p, "select public.me() as m"))[0].m.owner, false);
    assert.equal((await as(p, "select * from public.people()")).length, 0);
    await db.query("delete from auth.users where id = $1", [p]);
  });
  await t.test("visitors see nothing", async () => {
    for (const sql of ["select * from public.profiles", "select * from public.beats", "select public.me()", "select * from public.people()", "select public.delete_me()", "select * from private.owners"]) await refused(as(null, sql));
  });
  await t.test("people see and change only themselves", async () => {
    assert.deepEqual((await as(a, "select email from public.profiles")).map((r) => r.email), ["a@example.com"]);
    await as(a, FULL);
    assert.ok((await as(a, "select completed_at from public.profiles"))[0].completed_at);
    assert.equal((await as(b, "select name from public.profiles"))[0].name, null);
    assert.equal((await as(a, "select * from public.people()")).length, 0);
    assert.equal((await as(a, "select public.me() as m"))[0].m.owner, false);
  });
  await t.test("nobody can promote, unblock or rename their own account", async () => {
    for (const set of ["email = 'owner@example.com'", "blocked = false", "completed_at = now()", `id = '${b}'`]) await refused(as(a, `update public.profiles set ${set}`));
    await refused(as(a, "insert into private.owners values ('a@example.com')"));
    await refused(as(a, "select public.set_blocked($1, true)", [b]));
    await refused(as(a, "insert into public.profiles (id, email) values (gen_random_uuid(), 'z@example.com')"));
    await refused(as(a, "delete from public.profiles"));
  });
  await t.test("details have to be real ones", async () => {
    for (const set of ["phone = '12345'", "phone = '+0123456789'", "country = 'india'", "name = ' x '", "city = '  '"]) await refused(as(a, `update public.profiles set ${set}`));
  });
  await t.test("beats: members only, own only, a hundred at most", async () => {
    await refused(as(b, "insert into public.beats (name, recipe) values ('One', $1)", [recipe]));
    await as(a, "insert into public.beats (name, recipe) values ('One', $1)", [recipe]);
    await refused(as(a, "insert into public.beats (name, recipe, user_id) values ('Two', $1, $2)", [recipe, b]));
    await refused(as(a, "insert into public.beats (name, recipe) values ('Bad', $1)", [`${recipe}<script>`]));
    assert.equal((await as(b, "select * from public.beats")).length, 0);
    await as(b, "delete from public.beats");
    assert.equal((await as(a, "select * from public.beats")).length, 1);
    for (let i = 0; i < 99; i++) await as(a, "insert into public.beats (name, recipe) values ('More', $1)", [recipe]);
    await refused(as(a, "insert into public.beats (name, recipe) values ('Too many', $1)", [recipe]));
  });
  await t.test("the owner sees everyone, searches and blocks", async () => {
    assert.equal((await as(owner, "select public.me() as m"))[0].m.owner, true);
    assert.equal((await as(owner, "select * from public.people()")).length, 3);
    assert.equal((await as(owner, "select * from public.people('98123')"))[0].email, "a@example.com");
    assert.equal((await as(owner, "select * from public.people('%')")).length, 0);
    await refused(as(owner, "select public.set_blocked($1, true)", [owner]));
    assert.equal((await as(owner, "select public.set_blocked($1, true) as ok", [a]))[0].ok, true);
    assert.equal((await db.query("select * from auth.sessions where user_id = $1", [a])).rows.length, 0);
    await as(a, FULL.replace("Pune", "Goa"));
    assert.equal((await as(a, "select city from public.profiles"))[0].city, "Pune");
    await refused(as(a, "select public.delete_me()"));
    await as(owner, "select public.set_blocked($1, false)", [a]);
  });
  await t.test("an unverified copy of the owner's address is not the owner", async () => {
    const fake = await join("owner@example.com", { verified: false });
    assert.equal((await as(fake, "select public.me() as m"))[0].m.owner, false);
  });
  await t.test("deleting an account takes everything with it", async () => {
    await as(a, "select public.delete_me()");
    assert.equal((await db.query("select * from public.profiles where id = $1", [a])).rows.length, 0);
    assert.equal((await db.query("select * from public.beats where user_id = $1", [a])).rows.length, 0);
  });
  await db.close();
});
