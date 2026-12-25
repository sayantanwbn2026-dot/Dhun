// Checks the account rules themselves, on a throwaway Postgres with a stand-in for Supabase's auth schema.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { AUTH } from "./fake-supabase.mjs";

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
  const a = await join("a@example.com"), b = await join("B@Example.com"), owner = await join("owner@example.com", { provider: "email" });
  await db.query("insert into private.editors (user_id) values ($1)", [owner]);
  const one = async (id, sql, params) => (await as(id, `select ${sql} as x`, params))[0].x;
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
  const MAIN = ["public.chats()", "public.chat_count()", `public.chat_open('${a}')`, `public.chat_answer('${a}', 'x')`, `public.chat_with('${a}')`, `public.chat_close('${a}', true)`, `public.chat_delete('${a}')`, "public.customers()", `public.customer('${a}')`, `public.customer_save('${a}', 'x', '{}')`, `public.customer_out('${a}')`, `public.customer_delete('${a}')`, `public.set_blocked('${a}', true)`];
  await t.test("only the main account can use what the main account has, whoever asks", async () => {
    for (const fn of MAIN) for (const who of [null, a, b]) await refused(as(who, `select ${fn}`));
    for (const from of ["private.chats", "private.chat_messages", "private.customers", "private.chat_hits", "private.editors"]) for (const who of [null, a, owner]) await refused(as(who, `select * from ${from}`));
    for (const fn of ["private.my_chat(null)", "private.chat_key('x')", "private.need_owner()"]) for (const who of [null, a]) await refused(as(who, `select ${fn}`));
  });
  await t.test("visitors see nothing", async () => {
    for (const sql of ["select * from public.profiles", "select * from public.beats", "select public.me()", "select public.delete_me()", "select * from private.editors"]) await refused(as(null, sql));
  });
  await t.test("people see and change only themselves", async () => {
    assert.deepEqual((await as(a, "select email from public.profiles")).map((r) => r.email), ["a@example.com"]);
    await as(a, FULL);
    assert.ok((await as(a, "select completed_at from public.profiles"))[0].completed_at);
    assert.equal((await as(b, "select name from public.profiles"))[0].name, null);
    assert.equal((await as(a, "select public.me() as m"))[0].m.owner, false);
  });
  await t.test("nobody can promote, unblock or rename their own account", async () => {
    for (const set of ["email = 'owner@example.com'", "blocked = false", "completed_at = now()", `id = '${b}'`]) await refused(as(a, `update public.profiles set ${set}`));
    await refused(as(a, `insert into private.editors values ('${a}')`));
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
  await t.test("the main account sees every customer, itself never, and searches, notes and blocks", async () => {
    assert.equal((await one(owner, "public.me()")).owner, true);
    const all = await one(owner, "public.customers()"); assert.equal(all.total, 2); assert.ok(!JSON.stringify(all).includes("owner@example.com"));
    assert.deepEqual([all.counts.all, all.counts.unfinished, all.counts.blocked], [2, 1, 0]);
    const find = async (q, ...more) => (await one(owner, "public.customers($1, $2, $3)", [q, more[0] ?? "all", more[1] ?? ""])).people.map((p) => p.email);
    assert.deepEqual(await find("98123"), ["a@example.com"]); assert.deepEqual(await find("%"), []); assert.deepEqual(await find("' or 1=1 --"), []); assert.deepEqual(await find("", "unfinished"), ["b@example.com"]);
    assert.equal(await one(owner, "public.customer_save($1, 'Pays by card', $2)", [a, ["Regular", " Regular ", "", "Gift"]]), true);
    assert.deepEqual((await one(owner, "public.customer($1)", [a])).labels, ["Gift", "Regular"]);
    assert.deepEqual([await find("pays by"), await find("", "all", "Gift"), await find("", "all", "Nope")], [["a@example.com"], ["a@example.com"], []]);
    assert.ok(!JSON.stringify(await one(owner, "public.customers()")).includes("Pays by card"), "the list says only that there is a note");
    await assert.rejects(one(owner, "public.customer_save($1, '', $2)", [a, Array.from({ length: 9 }, (_, i) => `l${i}`)])); await assert.rejects(one(owner, "public.customer_save($1, '', $2)", [a, ["x".repeat(25)]]));
    assert.equal(await one(owner, "public.set_blocked($1, true)", [a]), true);
    assert.equal((await db.query("select * from auth.sessions where user_id = $1", [a])).rows.length, 0);
    await as(a, FULL.replace("Pune", "Goa"));
    assert.equal((await as(a, "select city from public.profiles"))[0].city, "Pune");
    await refused(as(a, "select public.delete_me()")); await refused(as(a, "select public.chat_say('hello')")); assert.equal(await one(a, "public.chat_read()"), null);
    await as(owner, "select public.set_blocked($1, false)", [a]);
  });
  await t.test("the main account can't be blocked, deleted or written to, not even by itself", async () => {
    await refused(as(owner, "select public.set_blocked($1, true)", [owner])); await refused(as(owner, "select public.delete_me()")); await assert.rejects(as(owner, "select public.chat_say('me')"), /chat_main/);
    for (const fn of ["customer_out", "customer_delete"]) assert.equal(await one(owner, `public.${fn}($1)`, [owner]), false);
    assert.equal(await one(owner, "public.chat_with($1)", [owner]), null); assert.equal(await one(owner, "public.customer($1)", [owner]), null); assert.equal(await one(owner, "public.chat_read()"), null);
    await as(owner, "insert into public.beats (name, recipe) values ('Mine', $1)", [recipe]);
  });
  await t.test("a second account with the main account's address is nobody", async () => {
    const copy = await join("owner@example.com", { verified: false });
    assert.equal((await one(copy, "public.me()")).owner, false); await refused(as(copy, "select public.customers()"));
    await db.query("delete from auth.users where id = $1", [copy]);
  });

  const key = () => randomBytes(32).toString("base64url"), sayAs = (who, text, k = null) => one(who, "public.chat_say($1, $2)", [text, k]), read = (who, k = null, look = true) => one(who, "public.chat_read($1, 0, $2)", [k, look]);
  await t.test("a chat is read by its own visitor and the main account, and by nobody else", async () => {
    const mine = key(), first = await sayAs(null, "  Where is my order?  ", mine);
    assert.deepEqual([first.text, first.first, first.us], ["Where is my order?", true, false]);
    assert.equal((await sayAs(null, "Hello?", mine)).first, false, "one alert is enough");
    assert.equal((await read(null, mine)).messages.length, 2);
    for (const other of [key(), mine.slice(0, 42), `${mine}x`, "", null]) assert.equal(await read(null, other), null);
    assert.equal(await read(a), null);
    for (const bad of [null, "", "short"]) await assert.rejects(sayAs(null, "x", bad), /chat_key/);
    for (const bad of ["", "   ", "x".repeat(2001)]) await assert.rejects(sayAs(null, bad, mine), /chat_size/);
    const { chats: [c], unread } = await one(owner, "public.chats()"); assert.deepEqual([unread, c.guest, c.unread, c.last], [1, true, 2, "Hello?"]);
    assert.equal(await one(null, "public.chat_email($1, $2)", ["me@example.com", mine]), true); await assert.rejects(one(null, "public.chat_email($1, $2)", ["not one", mine]), /chat_email/); assert.equal(await one(null, "public.chat_email($1, $2)", ["me@example.com", key()]), false);
    const got = await one(owner, "public.chat_open($1)", [c.id]); assert.deepEqual([got.email, got.guest, got.messages.length], ["me@example.com", true, 2]); assert.equal(await one(owner, "public.chat_count()"), 0);
    assert.equal((await one(owner, "public.chat_answer($1, 'On its way')", [c.id])).tell, null, "they are looking right now");
    await db.query("update private.chats set seen_them = now() - interval '5 minutes' where id = $1", [c.id]);
    assert.equal((await one(owner, "public.chat_answer($1, 'Still here?')", [c.id])).tell, "me@example.com");
    assert.equal((await read(null, mine, false)).unread, 2); await read(null, mine); assert.equal((await read(null, mine, false)).unread, 0);
    assert.equal((await db.query("select count(*)::int as n from private.chats where key_hash = $1", [mine])).rows[0].n, 0, "the secret itself is never stored");
  });
  await t.test("what a guest wrote goes along when they sign in, once, and never to a second account", async () => {
    const mine = key(); await sayAs(null, "Before signing in", mine);
    assert.deepEqual((await read(a, mine)).messages.map((m) => m.text), ["Before signing in"]); assert.equal(await read(null, mine), null); assert.equal(await read(b, mine), null);
    const again = key(); await sayAs(null, "From my phone", again); await sayAs(a, "With my account"); assert.deepEqual((await read(a, again)).messages.map((m) => m.text).sort(), ["Before signing in", "From my phone", "With my account"]);
    const row = (await one(owner, "public.chats('with my account')")).chats[0]; assert.deepEqual([row.person, row.guest, row.email], [a, false, "a@example.com"]);
    assert.equal(await one(owner, "public.chat_with($1)", [a]), row.id);
  });
  await t.test("writing too much stops, and an answer opens it again", async () => {
    const mine = key(); for (let i = 0; i < 10; i++) await sayAs(null, `m${i}`, mine);
    await assert.rejects(sayAs(null, "more", mine), /chat_wait/);
    const { chats } = await one(owner, "public.chats('m9')"); await one(owner, "public.chat_answer($1, 'I read them all')", [chats[0].id]); await sayAs(null, "thanks", mine);
    for (let i = 0; i < 9; i++) await sayAs(null, "and", mine); await assert.rejects(sayAs(null, "and", mine), /chat_slow|chat_wait/);
    await db.query("select set_config('request.headers', $1, false)", [JSON.stringify({ "cf-connecting-ip": "203.0.113.9" })]);
    let made = 0; await assert.rejects(async () => { for (; made < 130; made++) await sayAs(null, "hi", key()); }, /chat_busy/); assert.equal(made, 120);
    await db.query("select set_config('request.headers', '', false)"); await db.query("delete from private.chats where user_id is null");
  });
  await t.test("done, open again when they write, and gone when it is deleted", async () => {
    const id = await one(owner, "public.chat_with($1)", [a]); assert.equal(await one(owner, "public.chat_close($1, true)", [id]), true); assert.equal((await one(owner, "public.chats()")).open, 0);
    await db.query("update private.chat_messages set at = at - interval '1 hour'"); await sayAs(a, "One more thing"); assert.equal((await one(owner, "public.chats()")).open, 1);
    assert.equal(await one(owner, "public.chat_delete($1)", [id]), true); assert.equal(await read(a), null); assert.equal((await db.query("select count(*)::int as n from private.chat_messages")).rows[0].n, 0);
    await sayAs(a, "Starting over");
  });
  await t.test("saved replies and costs are the main account's alone", async () => {
    const keep = (who, name, body) => one(who, "public.main_keep($1, $2)", [name, JSON.stringify(body)]);
    for (const who of [null, a, b]) { await assert.rejects(keep(who, "costs", {}), /not_owner|permission denied/); await assert.rejects(one(who, "public.main_kept()"), /not_owner|permission denied/); }
    for (const who of [null, a, owner]) await assert.rejects(as(who, "select * from private.main_kept"), /permission denied/);
    assert.deepEqual(await one(owner, "public.main_kept()"), {}); await keep(owner, "costs", { USD: { monthly: 1 } }); await keep(owner, "costs", { USD: { monthly: 2 } }); await keep(owner, "replies", []);
    assert.deepEqual(await one(owner, "public.main_kept()"), { costs: { USD: { monthly: 2 } }, replies: [] });
    await assert.rejects(keep(owner, "other", {}), /check/); await assert.rejects(keep(owner, "replies", ["x".repeat(70000)]), /check/);
  });
  await t.test("deleting an account takes everything with it", async () => {
    await as(a, "select public.delete_me()");
    assert.equal((await db.query("select * from public.profiles where id = $1", [a])).rows.length, 0);
    assert.equal((await db.query("select * from public.beats where user_id = $1", [a])).rows.length, 0);
    for (const from of ["chats", "chat_messages", "customers"]) assert.equal((await db.query(`select * from private.${from}`)).rows.length, 0, from);
    assert.equal(await one(owner, "public.customer_delete($1)", [b]), true); assert.equal((await one(owner, "public.customers()")).total, 0);
  });
  await db.close();
});
