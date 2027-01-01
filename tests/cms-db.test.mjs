// Who may change the site's content, checked in the database itself, where a changed website can't get round it.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { AUTH } from "./fake-supabase.mjs";
import { schema } from "../scripts/schema.mjs";

const { FIXED, cleanDoc, same, startOf } = await schema();

test("content rules in the database", async (t) => {
  const db = new PGlite(), dir = new URL("../supabase/migrations/", import.meta.url);
  await db.exec(AUTH);
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(f, dir), "utf8"));
  /** An account. Left alone, it is one made by hand in the Supabase dashboard: a password, confirmed at once, no email sent. */
  const made = async (email, { provider = "email", also = [], ...over } = {}) => {
    const u = { email, password: "a-long-password", raw_app_meta_data: { provider }, email_confirmed_at: new Date(), ...over }, keys = Object.keys(u);
    const { rows: [{ id }] } = await db.query(`insert into auth.users (${keys.join()}) values (${keys.map((_, i) => `$${i + 1}`).join()}) returning id`, Object.values(u));
    for (const p of [provider, ...also]) await db.query("insert into auth.identities values ($1, $2, $3)", [id, p, { email, email_verified: true }]);
    return id;
  };
  /** Runs one statement the way the API would for this person. */
  const as = async (id, sql, params = []) => {
    await db.exec(`select set_config('request.jwt.claim.sub', '${id ?? ""}', false); set role ${id ? "authenticated" : "anon"}`);
    try { return (await db.query(sql, params)).rows; } finally { await db.exec("reset role"); }
  };
  const enter = async (id) => (await as(id, "select public.cms_enter() as r"))[0].r;
  const refused = (p) => assert.rejects(p, /permission denied|row-level security|not_editor/);
  const save = async (id, doc, body, seen = 0) => (await as(id, "select public.cms_save($1, $2, $3) as r", [doc, body, seen]))[0].r;
  const publish = async (id, docs) => (await as(id, "select public.cms_publish($1) as r", [docs]))[0].r;
  const live = async (doc) => (await db.query("select body from public.cms_live where id = $1", [doc])).rows[0]?.body;
  const all = async () => JSON.stringify((await db.query("select * from public.cms_live order by id")).rows);
  const later = (s) => new Date(Date.now() + s * 1000);

  await t.test("the database holds what the site says now, page for page", async () => {
    const rows = (await db.query("select id, body from public.cms_live")).rows;
    for (const id of ["site", "shop", ...FIXED.map((n) => `page:${n}`)]) { const r = rows.find((x) => x.id === id); assert.ok(r, id); assert.ok(same(cleanDoc(id, r.body), startOf(id)), `${id} is behind. Run scripts/seed.mjs again (see its first lines)`); }
  });

  await t.test("an account made on the website never becomes the editor", async () => {
    for (const [why, over] of Object.entries({
      "signed up with a code by email": { confirmation_sent_at: new Date() }, "confirmed later": { email_confirmed_at: later(60) }, "not confirmed": { email_confirmed_at: null },
      "no password": { password: null }, "a guest": { is_anonymous: true }, "company sign-in": { is_sso_user: true }, "swapped its address": { email_change_sent_at: new Date() },
      "Google": { provider: "google" }, "email with Google added": { also: ["google"] },
    })) assert.equal(await enter(await made(`${why.replaceAll(" ", "-")}@example.com`, over)), "website", why);
    await refused(as(null, "select public.cms_enter()"));
    assert.equal((await db.query("select * from private.editors")).rows.length, 0);
  });

  const owner = await made("owner@example.com"), second = await made("second@example.com"), buyer = await made("buyer@example.com", { confirmation_sent_at: new Date() });
  await t.test("the first account made by hand that signs in takes the only place", async () => {
    assert.equal(await enter(owner), "in"); assert.equal(await enter(owner), "in");
    assert.equal(await enter(second), "taken"); assert.equal(await enter(buyer), "taken");
    for (const who of [null, buyer, second, owner]) { await refused(as(who, "select * from private.editors")); await refused(as(who, "insert into private.editors values ($1)", [second])); }
  });

  await t.test("everyone reads what is live, only the editor reads the rest", async () => {
    await save(owner, "shop", { brand: "Secret" });
    for (const who of [null, buyer]) assert.equal((await as(who, "select id from public.cms_live")).length, 5 + FIXED.length);
    await refused(as(null, "select * from public.cms_drafts")); await refused(as(null, "select * from public.cms_history"));
    for (const who of [buyer, second]) for (const from of ["cms_drafts", "cms_history"]) assert.deepEqual(await as(who, `select * from public.${from}`), []);
    assert.equal((await as(owner, "select id from public.cms_drafts")).length, 1);
    const [{ rev }] = await as(owner, "select rev from public.cms_drafts"); assert.equal(await save(owner, "shop", null, rev), 0);
    assert.deepEqual(await as(owner, "select * from public.cms_drafts"), []);
  });

  await t.test("nobody else changes anything, whichever way they ask", async () => {
    const before = await all();
    for (const who of [null, buyer, second]) {
      await refused(save(who, "shop", { brand: "Mine" })); await refused(publish(who, { shop: 1 })); await refused(as(who, "select public.cms_remove('page:home')"));
      await refused(as(who, "insert into public.cms_live (id, body) values ('page:mine', '{}')")); await refused(as(who, "insert into public.cms_drafts (id, body) values ('page:mine', '{}')")); await refused(as(who, "insert into public.cms_history (id, body) values ('page:mine', '{}')"));
      for (const sql of ["update public.cms_live set body = '{}'", "delete from public.cms_live", "delete from public.cms_history", "update public.cms_drafts set body = '{}'"]) await (who ? as(who, sql) : refused(as(who, sql)));
      await refused(as(who, "truncate public.cms_live"));
    }
    assert.equal(await all(), before);
  });

  await t.test("a save is refused when someone saved in between", async () => {
    const one = await save(owner, "design", { a: 1 }), two = await save(owner, "design", { a: 2 }, one);
    assert.ok(two > one);
    await assert.rejects(save(owner, "design", { a: 3 }, one), /cms_newer/); await assert.rejects(save(owner, "design", { a: 3 }), /cms_newer/); await assert.rejects(publish(owner, { design: one }), /cms_newer/);
    assert.equal(await publish(owner, { design: two }), 1);
    assert.deepEqual(await live("design"), { a: 2 }); await assert.rejects(publish(owner, { design: two }), /cms_newer/);
  });

  await t.test("several parts go live together or not at all", async () => {
    const a = await save(owner, "site", { n: 1 }), b = await save(owner, "shop", { n: 1 }), before = await all();
    await assert.rejects(publish(owner, { site: a, shop: b + 100 }), /cms_newer/); assert.equal(await all(), before);
    assert.equal(await publish(owner, { site: a, shop: b }), 2); assert.deepEqual([await live("site"), await live("shop")], [{ n: 1 }, { n: 1 }]);
  });

  await t.test("publishing keeps what was there, up to forty versions", async () => {
    const was = await live("words");
    for (let n = 1; n <= 43; n++) await publish(owner, { words: await save(owner, "words", { said: { n: String(n) } }) });
    const kept = await as(owner, "select body from public.cms_history where id = 'words' order by n desc");
    assert.equal(kept.length, 40); assert.deepEqual(kept[0].body, { said: { n: "42" } }); assert.deepEqual(kept.at(-1).body, { said: { n: "3" } }); assert.deepEqual(was, { said: {} });
  });

  await t.test("a new page can go and come back, the site's own can't go", async () => {
    await publish(owner, { "page:night-drive": await save(owner, "page:night-drive", { name: "Night Drive" }) }); assert.deepEqual(await live("page:night-drive"), { name: "Night Drive" });
    await as(owner, "select public.cms_remove('page:night-drive')"); assert.equal(await live("page:night-drive"), undefined);
    assert.deepEqual((await as(owner, "select body from public.cms_history where id = 'page:night-drive'")).map((r) => r.body), [{ name: "Night Drive" }]);
    for (const doc of [...FIXED.map((n) => `page:${n}`), "shop", "design"]) await assert.rejects(as(owner, "select public.cms_remove($1)", [doc]), /cms_fixed/, doc);
  });

  await t.test("odd names and oversized content are refused", async () => {
    for (const doc of ["users", "page:", "page:../desk", "page:Home", "page:-x", "page:a b", `page:${"a".repeat(61)}`, "shop; drop table cms_live"]) await assert.rejects(save(owner, doc, { a: 1 }), /cms_name|check constraint/, doc);
    await assert.rejects(save(owner, "page:big", { a: "x".repeat(400_001) }), /check constraint/); await assert.rejects(save(owner, "page:list", JSON.stringify([1])), /check constraint/);
  });

  await t.test("only the editor adds, lists or deletes pictures, and only in the site's folder", async () => {
    const add = (who, bucket = "site") => as(who, "insert into storage.objects (bucket_id, name) values ($1, 'a_10x10.webp')", [bucket]);
    await db.query("insert into storage.buckets (id, name) values ('other', 'other')");
    for (const who of [null, buyer, second]) await refused(add(who));
    await refused(add(owner, "other")); await add(owner);
    assert.deepEqual(await as(buyer, "select * from storage.objects"), []); await as(buyer, "delete from storage.objects"); assert.equal((await as(owner, "select * from storage.objects")).length, 1);
    await as(owner, "delete from storage.objects"); assert.deepEqual(await as(owner, "select * from storage.objects"), []);
    const { rows: [b] } = await db.query("select * from storage.buckets where id = 'site'"); assert.ok(b.public && Number(b.file_size_limit) <= 5_000_000 && !b.allowed_mime_types.some((m) => /svg|html/.test(m)));
  });

  await t.test("the main account names other admins, and nobody else can", async () => {
    const one = async (id, sql, params) => Object.values((await as(id, sql, params))[0])[0], add = (id, a) => one(id, "select public.admin_add($1)", [a]), drop = (id, a) => one(id, "select public.admin_remove($1)", [a]), list = (id) => one(id, "select public.admins()");
    const main = async () => (await db.query("select user_id from private.editors where main")).rows.map((r) => r.user_id), before = await main();
    for (const who of [null, buyer, second]) { await assert.rejects(add(who, "x@gmail.com"), /permission denied|admin_main/); await assert.rejects(drop(who, "x@gmail.com"), /permission denied|admin_main/); await assert.rejects(list(who), /permission denied|not_owner/); }
    for (const who of [null, buyer, second, owner]) { await refused(as(who, "select * from private.admins")); await refused(as(who, "insert into private.admins (email) values ('x@gmail.com')")); }
    for (const a of ["", "nobody", "a b@gmail.com", "<x>@gmail.com", null]) await assert.rejects(add(owner, a), /admin_email/);
    // Named first, signs up later. An address that isn't confirmed gives nothing.
    assert.equal(await add(owner, " Asha@Gmail.com "), false); await assert.rejects(add(owner, "asha@gmail.com"), /admin_known/);
    const asha = await made("asha@gmail.com", { email_confirmed_at: null, confirmation_sent_at: new Date() }); assert.equal(await enter(asha), "taken"); await refused(save(asha, "shop", { brand: "Mine" }));
    await db.query("update auth.users set email_confirmed_at = now() where id = $1", [asha]); assert.equal(await enter(asha), "in"); assert.ok(await one(asha, "select public.customers()"));
    // Has an account already.
    const ravi = await made("ravi@gmail.com", { provider: "google" }); assert.equal(await enter(ravi), "taken"); assert.equal(await add(owner, "ravi@gmail.com"), true); assert.equal(await enter(ravi), "in");
    assert.deepEqual((await as(ravi, "select public.me() as m"))[0].m.owner, true); assert.equal((await as(ravi, "select public.me() as m"))[0].m.main, false); assert.equal((await as(owner, "select public.me() as m"))[0].m.main, true);
    // An admin can't change who runs the shop, and can't touch the main account.
    await assert.rejects(add(ravi, "friend@gmail.com"), /admin_main/); await assert.rejects(drop(ravi, "asha@gmail.com"), /admin_main/); await assert.rejects(one(ravi, "select public.set_blocked($1, true)", [owner]), /not_yourself/); assert.equal(await one(ravi, "select public.customer_delete($1)", [owner]), false);
    const seen = await list(ravi); assert.equal(seen.main, false); assert.deepEqual(seen.list.map((p) => [p.main, p.joined]), [[true, true], [false, true], [false, true]]);
    const mine = (await db.query("select email from auth.users where id = $1", [owner])).rows[0].email; await assert.rejects(add(owner, mine), /admin_known/); assert.equal(await drop(owner, mine), false); assert.equal(await enter(owner), "in");
    // An account someone else started with that address, and never confirmed, is thrown away.
    const trap = await made("meera@gmail.com", { email_confirmed_at: null }); await add(owner, "meera@gmail.com"); assert.equal((await db.query("select 1 from auth.users where id = $1", [trap])).rows.length, 0);
    await db.query("update public.profiles set blocked = true where id = $1", [buyer]); const his = (await db.query("select email from public.profiles where id = $1", [buyer])).rows[0].email; await assert.rejects(add(owner, his), /admin_blocked/); await db.query("update public.profiles set blocked = false where id = $1", [buyer]);
    // Taken off: out at once, everywhere.
    await db.query("insert into auth.sessions (user_id) values ($1)", [ravi]); assert.equal(await drop(owner, "RAVI@gmail.com"), true); assert.equal(await enter(ravi), "taken"); await refused(save(ravi, "shop", { brand: "Mine" })); assert.equal((await db.query("select 1 from auth.sessions where user_id = $1", [ravi])).rows.length, 0);
    await db.query("update auth.users set email_confirmed_at = now() where id = $1", [ravi]); assert.equal(await enter(ravi), "taken"); assert.equal(await drop(owner, "ravi@gmail.com"), false);
    assert.deepEqual(await main(), before); await assert.rejects(db.query("insert into private.editors (user_id) values ($1)", [ravi]), /one_main/);
    for (let i = 0; (await db.query("select count(*)::int n from private.admins")).rows[0].n < 20; i++) await add(owner, `n${i}@gmail.com`); await assert.rejects(add(owner, "more@gmail.com"), /admin_full/);
  });

  await t.test("deleting the editor's account frees the place for another made by hand", async () => {
    await db.query("delete from auth.users where id = $1", [owner]);
    await refused(save(owner, "shop", { brand: "Ghost" }));
    assert.equal(await enter(buyer), "website"); assert.equal(await enter(second), "in"); await save(second, "shop", { brand: "Dhun" });
  });
});
