// Signing in, signing up and staying separate, against the built server and a stand-in for Google and Supabase.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { countryOf, findCountries, phoneOf, phoneOk } from "../src/lib/countries.ts";
import { fake } from "./fake-supabase.mjs";
import { ip, key, room, sleep } from "./lib.mjs";

const DIST = process.env.DIST_DIR ?? "dist", built = existsSync(join(DIST, "server/server.js"));

test("the first questions: finding a country and reading a phone number", () => {
  const top = (t) => findCountries(t)[0]?.code;
  assert.deepEqual(["ind", "UK", "usa", "uae", "turkey", "cote", "united kingdom", "korea"].map(top), ["IN", "GB", "US", "AE", "TR", "CI", "GB", "KR"]);
  assert.equal(findCountries("zzz").length, 0); assert.ok(findCountries(" ").length > 200); assert.ok(findCountries("korea").every((c) => /Korea/.test(c.name)));
  const ok = (t, c) => phoneOk(phoneOf(t, countryOf(c).dial));
  assert.deepEqual([ok("098123 45678", "IN"), ok("98123", "IN"), ok("98123456789", "IN"), ok("+44 20 7946 0958", "IN"), ok("(212) 555-0100", "US"), ok("555-0100", "US"), ok("5551234", "IS")], [true, false, false, true, true, false, true]);
});

test("accounts", { skip: built ? false : "run npm run build first" }, async (t) => {
  const sb = await fake({ owner: "owner@example.com" }), PORT = 4300 + Math.floor(Math.random() * 400), BASE = `http://localhost:${PORT}`;
  const app = spawn(process.execPath, ["server.mjs"], { env: { ...process.env, DIST_DIR: join(process.cwd(), DIST), PORT: String(PORT), SITE_URL: BASE, SUPABASE_URL: sb.url, DATA_DIR: await room("accounts"), DATABASE_URL: "", IP_HEADER: "x-test-ip" }, stdio: ["ignore", "ignore", "pipe"] });
  let log = ""; app.stderr.on("data", (d) => (log += d));
  t.after(async () => { app.kill(); await sb.close(); });
  for (let i = 0; i < 80; i++) { try { await fetch(`${BASE}/api/shop`); break; } catch { await sleep(150); } }

  /** A browser with a cookie jar. */
  const browser = () => {
    const jar = new Map(), addr = ip(), flags = [];
    const go = async (path, o = {}) => {
      const r = await fetch(BASE + path, { redirect: "manual", ...o, headers: { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "), "x-test-ip": addr, ...(o.body ? { "content-type": "application/json", origin: BASE } : {}), ...o.headers } });
      for (const c of r.headers.getSetCookie()) { const [, k, v] = /^([^=]+)=([^;]*)/.exec(c); flags.push(c); if (/Max-Age=0/.test(c)) jar.delete(k); else jar.set(k, v); }
      return r;
    };
    const b = { jar, flags, go, post: async (path, body, headers) => { const r = await go(path, { method: "POST", body: JSON.stringify(body), headers }); return { status: r.status, body: await r.json().catch(() => null) }; },
      get: async (path) => { const r = await go(path); return { status: r.status, body: await r.json().catch(() => null) }; },
      async signIn(email, name = "Asha Rao", next = "/account") {
        sb.state.next = { email, name };
        const out = await go(`/api/auth/google?next=${encodeURIComponent(next)}`), back = await fetch(out.headers.get("location"), { redirect: "manual" });
        return (await go(back.headers.get("location").replace(BASE, ""))).headers.get("location");
      } };
    return b;
  };
  const details = { name: " Asha  Rao ", city: "Pune", country: "IN", phone: "+919812345678" }, recipe = "A".repeat(60);
  const asha = browser(), ben = browser(), owner = browser();

  await t.test("a new person is sent to finish their details, and only then has an account", async () => {
    assert.equal(await asha.signIn("asha@example.com"), "/welcome?next=%2Faccount");
    const { body } = await asha.get("/api/me");
    assert.deepEqual([body.me.complete, body.me.suggested, body.me.owner], [false, "Asha Rao", false]);
    assert.equal((await asha.post("/api/beats", { name: "One", recipe })).status, 403);
    for (const bad of [{ phone: "12345" }, { country: "XX" }, { name: "A" }, { city: " " }]) assert.equal((await asha.post("/api/me", { ...details, ...bad })).status, 400);
    const r = await asha.post("/api/me", { ...details, blocked: false, email: "owner@example.com", owner: true });
    assert.deepEqual([r.status, r.body.me.complete, r.body.me.name, r.body.me.email, r.body.me.owner], [200, true, "Asha Rao", "asha@example.com", false]);
    assert.equal(await asha.signIn("asha@example.com"), "/account");
  });
  await t.test("tokens stay out of reach of scripts and out of answers", async () => {
    const secret = asha.flags.filter((c) => /dhun_(at|rt|go)=/.test(c));
    assert.ok(secret.length >= 3 && secret.every((c) => /HttpOnly/.test(c) && /SameSite=Lax/.test(c)));
    const text = await (await asha.go("/api/me?orders=1")).text();
    assert.ok(!text.includes(asha.jar.get("dhun_at")) && !text.includes(asha.jar.get("dhun_rt")));
  });
  await t.test("a sign-in link from someone else's browser does nothing", async () => {
    const out = await asha.go("/api/auth/google"), back = await fetch(out.headers.get("location"), { redirect: "manual" }), victim = browser();
    assert.equal((await victim.go(back.headers.get("location").replace(BASE, ""))).headers.get("location"), "/sign-in?problem=expired");
    assert.equal((await victim.get("/api/me")).status, 401);
  });
  await t.test("after signing in, people only ever land on this site", async () => {
    for (const next of ["https://evil.example", "//evil.example", "/\\evil.example", "/api/auth/out"]) assert.equal(await asha.signIn("asha@example.com", "Asha", next), "/account");
    assert.equal(await asha.signIn("asha@example.com", "Asha", "/side-b"), "/side-b");
  });
  await t.test("other websites can't act for someone signed in", async () => {
    for (const [path, body] of [["/api/me", details], ["/api/auth/out", {}], ["/api/me/delete", { sure: true }], ["/api/beats", { name: "x", recipe }]]) assert.equal((await asha.post(path, body, { origin: "https://evil.example" })).status, 403);
    assert.equal((await asha.get("/api/me")).status, 200);
  });
  await t.test("one person's beats are not another's", async () => {
    await ben.signIn("ben@example.com", "Ben"); await ben.post("/api/me", { ...details, name: "Ben" });
    const { body } = await asha.post("/api/beats", { name: "Mine", recipe });
    assert.equal((await ben.get("/api/beats")).body.beats.length, 0);
    await ben.post("/api/beats", { remove: body.beat.id });
    assert.equal((await asha.get("/api/beats")).body.beats.length, 1);
    assert.equal((await asha.post("/api/beats", { name: "Bad", recipe: `${recipe}"><script>` })).status, 400);
  });
  await t.test("orders show up for the buyer, by account or by confirmed email", async () => {
    const buy = async (b, email) => { const r = await b.post("/api/checkout", { plan: "yearly", currency: "USD", email, key: key() }); await b.post("/api/mock", { token: r.body.clientToken, how: "success", label: "card 4242" }); return r.body.id; };
    const one = await buy(asha, "gift@example.com"), two = await buy(browser(), "asha@example.com"), other = await buy(browser(), "someone@example.com");
    await sleep(500);
    const ids = (await asha.get("/api/me?orders=1")).body.orders.map((o) => o.id);
    assert.ok(ids.includes(one) && ids.includes(two) && !ids.includes(other));
    assert.equal((await ben.get("/api/me?orders=1")).body.orders.length, 0);
  });
  const shop = (b, body) => b.post("/api/admin/shop", body), idOf = async (email) => (await sb.db.query("select id from auth.users where email = $1", [email])).rows[0].id;
  await t.test("the main account signs in anywhere and always lands in its own place, apart from customers", async () => {
    const m = browser(); await m.signIn("ben@example.com"); await m.post("/api/me", { ...details, name: "Ben" });
    assert.equal(await m.signIn("owner@example.com", "The Owner", "/account"), "/dashboard");
    assert.deepEqual([...m.jar.keys()].sort(), ["dhun_cms_at", "dhun_cms_rt", "dhun_in"], "no customer's cookies are left");
    assert.ok(m.flags.filter((c) => /cms_[ar]t=[^;]/.test(c)).every((c) => /HttpOnly/.test(c) && /SameSite=Strict/.test(c)));
    const { me } = (await m.get("/api/me")).body; assert.deepEqual([me.owner, me.complete, me.email], [true, true, "owner@example.com"]);
    assert.equal((await m.post("/api/me/delete", { sure: true })).status, 403);
    assert.equal((await browser().post("/api/auth/email", { do: "in", email: "owner@example.com", password: "main-pass-42x", stay: false })).body.to, "/dashboard");
    await m.signIn("ben@example.com"); assert.ok(m.jar.has("dhun_rt") && !m.jar.has("dhun_cms_rt")); assert.equal((await m.get("/api/desk")).status, 401);
    // Someone signed in as the main account before it had its own place carries on there.
    const o = browser(); await o.signIn("owner@example.com"); o.jar.set("dhun_at", o.jar.get("dhun_cms_at")); o.jar.set("dhun_rt", o.jar.get("dhun_cms_rt")); o.jar.delete("dhun_cms_at"); o.jar.delete("dhun_cms_rt");
    assert.equal((await o.get("/api/me")).body.me.owner, true); assert.ok(o.jar.has("dhun_cms_rt") && !o.jar.has("dhun_rt"));
  });
  await t.test("orders, customers and chats are the main account's alone", async () => {
    const ASK = [{ do: "count" }, { do: "chats", show: "all" }, { do: "people", show: "all" }, { do: "person", id: await idOf("ben@example.com") }, { do: "block", id: await idOf("ben@example.com"), on: true }, { do: "erase", id: await idOf("ben@example.com") }];
    for (const b of [browser(), asha]) assert.equal((await b.get("/api/desk")).status, 401);
    // A customer's own pass, put where the main account's belongs, opens nothing either.
    const sly = browser(); await sly.signIn("asha@example.com"); sly.jar.set("dhun_cms_at", sly.jar.get("dhun_at")); sly.jar.set("dhun_cms_rt", sly.jar.get("dhun_rt"));
    for (const b of [browser(), asha, sly]) for (const a of ASK) assert.ok([401, 403].includes((await shop(b, a)).status), a.do);
    assert.equal((await sly.get("/api/desk")).status, 401);
    await asha.signIn("asha@example.com");
    assert.equal((await owner.post("/api/admin/login", { email: "owner@example.com", password: "main-pass-42x" })).status, 200);
    assert.equal((await owner.get("/api/desk")).body.owner, true);
    assert.equal((await owner.post("/api/admin/shop", { do: "count" }, { origin: "https://evil.example" })).status, 403);
    const { list } = (await shop(owner, { do: "people", find: "pune", show: "all" })).body; assert.ok(list.people.length >= 2); assert.ok(!list.people.some((p) => p.email === "owner@example.com"));
    const ben_id = await idOf("ben@example.com"), one = (await shop(owner, { do: "person", id: await idOf("asha@example.com") })).body;
    assert.deepEqual([one.person.name, one.person.phone, one.person.ways, one.orders.length], ["Asha Rao", "+919812345678", ["google"], 2]); assert.ok(!JSON.stringify(one).includes("#t="), "no keys to their orders");
    assert.equal((await shop(owner, { do: "note", id: ben_id, note: "Paid twice", labels: ["Regular"] })).status, 200); assert.equal((await shop(owner, { do: "people", find: "paid twice", show: "all" })).body.list.total, 1);
    assert.ok(!JSON.stringify((await ben.get("/api/me?orders=1")).body).includes("Paid twice"));
    // Everyone who paid, the latest first: two of these without signing in, one for someone else while signed in.
    assert.deepEqual((await owner.post("/api/admin/dash", { do: "buyers", by: "last" })).body.buyers.map((b) => [b.email, !!b.person]), [["someone@example.com", false], ["asha@example.com", false], ["gift@example.com", true]]);
    await ben.signIn("ben@example.com");
    assert.equal((await shop(owner, { do: "block", id: ben_id, on: true })).status, 200);
    assert.equal((await ben.get("/api/me")).status, 401);
    assert.equal(await ben.signIn("ben@example.com"), "/sign-in?problem=blocked");
    assert.equal((await shop(owner, { do: "block", id: ben_id, on: false })).status, 200);
    assert.ok(["/account", "/welcome?next=%2Faccount"].includes(await ben.signIn("ben@example.com")));
    assert.equal((await shop(owner, { do: "leave", id: ben_id })).status, 200); ben.jar.delete("dhun_at"); assert.equal((await ben.get("/api/me")).status, 401); await ben.signIn("ben@example.com");
    assert.equal((await shop(owner, { do: "block", id: await idOf("owner@example.com"), on: true })).status, 403); assert.equal((await shop(owner, { do: "erase", id: await idOf("owner@example.com") })).status, 404);
  });
  await t.test("a visitor and the main account talk, with and without an account", async () => {
    const v = browser(), say = (b, text, more) => b.post("/api/chat", { text, page: "/plans", ...more }), read = async (b, q = "") => (await b.get(`/api/chat${q}`)).body.chat;
    assert.equal(await read(v), null);
    assert.equal((await say(v, " <b>Is it for me?</b> ")).body.line.text, "<b>Is it for me?</b>"); await say(v, "Hello?");
    const secret = v.flags.find((c) => /dhun_chat=/.test(c)); assert.match(secret, /HttpOnly/); assert.match(secret, /SameSite=Lax/); assert.ok(v.jar.has("dhun_talk"));
    for (const [body, want] of [[{ text: "  " }, 400], [{ text: "x".repeat(2001) }, 400], [{ email: "nope" }, 400]]) assert.equal((await v.post("/api/chat", body)).status, want);
    assert.equal((await v.post("/api/chat", { text: "x" }, { origin: "https://evil.example" })).status, 403);
    const pushy = []; for (let i = 0; i < 10; i++) { const p = browser(); pushy.push((await p.post("/api/chat", { email: "" }, { "x-test-ip": "203.0.113.77" })).status); } assert.deepEqual([pushy.slice(0, 8).every((x) => x === 200), pushy[8], pushy[9]], [true, 429, 429], "one visitor can't start chat after chat");
    assert.equal((await v.post("/api/chat", { email: "visitor@example.com" })).status, 200);
    assert.equal(await read(browser()), null); assert.equal(await read(asha), null);
    assert.equal((await shop(owner, { do: "count" })).body.unread, 1);
    const [row] = (await shop(owner, { do: "chats", show: "open" })).body.list.chats; assert.deepEqual([row.email, row.guest, row.unread, row.page], ["visitor@example.com", true, 2, "/plans"]);
    const open = (await shop(owner, { do: "chat", id: row.id })).body.chat; assert.equal(open.messages.length, 2); assert.equal((await shop(owner, { do: "count" })).body.unread, 0);
    assert.equal((await shop(owner, { do: "answer", id: row.id, text: "Yes, it is." })).body.line.us, true);
    const seen = await read(v); assert.deepEqual([seen.unread, seen.messages.at(-1).text, seen.messages.at(-1).us], [1, "Yes, it is.", true]);
    assert.equal((await read(v, "?look=1")).messages.length, 3); assert.equal((await read(v)).unread, 0); assert.equal((await read(v, `?since=${seen.messages.at(-1).id}`)).messages.length, 0);
    // Signing in takes the chat along, and this browser forgets the guest's secret.
    await v.signIn("vik@example.com"); assert.equal((await read(v)).messages.length, 3); assert.ok(!v.jar.has("dhun_chat")); assert.equal((await read(v)).account, true);
    const vik = await idOf("vik@example.com"); assert.equal((await shop(owner, { do: "with", person: vik })).body.id, row.id);
    await v.post("/api/auth/out", {}); assert.equal(await read(v), null); assert.ok(!v.jar.has("dhun_talk"));
    // The main account can write first. It has nobody to write to itself.
    const { id } = (await shop(owner, { do: "with", person: await idOf("asha@example.com") })).body; await shop(owner, { do: "answer", id, text: "Your code is ready." }); assert.equal((await read(asha)).unread, 1);
    assert.equal((await say(owner, "me")).status, 403); assert.equal((await owner.get("/api/chat")).body.main, true);
    assert.equal((await shop(owner, { do: "close", id, done: true })).status, 200); assert.equal((await shop(owner, { do: "chats", show: "done" })).body.list.chats.length, 1);
    assert.equal((await shop(owner, { do: "drop", id })).status, 200); assert.equal(await read(asha), null); assert.equal((await shop(owner, { do: "chat", id })).status, 404);
    assert.equal((await shop(owner, { do: "erase", id: vik })).status, 200); assert.equal((await shop(owner, { do: "chat", id: row.id })).status, 404);
  });
  await t.test("passwords anyone would guess first are refused before an email goes out", async () => {
    const refused = ["password1", "Password123!", "qwerty12", "12345678", "aaaaaaaa", "abababab", "spotify2026", "mina.rao99", "mina.rao@example.com"];
    for (const [i, password] of refused.entries()) assert.equal((await browser().post("/api/auth/email", { do: "up", email: /mina/.test(password) ? "mina.rao@example.com" : `m${i}@example.com`, password })).body.error, "weak", password);
    assert.ok(!sb.state.inbox.has("signup:mina.rao@example.com"));
  });
  await t.test("an account with an email address works only after the code from the email", async () => {
    const c = browser(), email = "Cara@example.com", pass = "blue-tram-42", at = (o) => c.post("/api/auth/email", { email, stay: true, ...o }), code = (k) => sb.state.inbox.get(`${k}:cara@example.com`);
    assert.equal((await at({ do: "up", password: "short" })).status, 400);
    assert.deepEqual((await at({ do: "up", password: pass })).body, { sent: true });
    assert.equal((await c.get("/api/me")).status, 401);
    assert.equal((await at({ do: "in", password: pass })).body.error, "unconfirmed");
    assert.equal((await at({ do: "code", code: "000000" })).body.error, "code"); assert.equal((await c.get("/api/me")).status, 401);
    assert.equal((await at({ do: "code", code: code("signup"), next: "https://evil.example" })).body.to, "/welcome?next=%2Faccount");
    assert.equal((await c.get("/api/me")).body.me.email, "cara@example.com");
    await c.post("/api/me", { ...details, name: "Cara" });
    assert.equal((await at({ do: "in", password: pass, next: "/side-b" })).body.to, "/side-b");
    assert.ok([401, 403].includes((await shop(c, { do: "people", show: "all" })).status));
  });
  /** Presses the link in an email. Gives back what the page finds behind the #. */
  const press = async (kind, email) => { const r = await fetch(sb.url + sb.state.links.get(`${kind}:${email}`), { redirect: "manual" }), [page, hash] = r.headers.get("location").split("#"); assert.equal(page, `${BASE}/sign-in`); return new URLSearchParams(hash); };
  const mail = (b, o) => b.post("/api/auth/email", o);
  await t.test("the link in the first email signs in the browser that asked, once", async () => {
    const c = browser(), email = "Lila@example.com", password = "blue-tram-42";
    await mail(c, { do: "up", email, password, next: "/side-b" });
    assert.ok(c.flags.some((f) => /dhun_mark=/.test(f) && /HttpOnly/.test(f)) && ![...c.jar.values()].join().toLowerCase().includes("lila"));
    const h = await press("signup", "lila@example.com"), ticket = h.get("refresh_token");
    assert.equal(h.get("type"), "signup"); assert.equal((await c.get("/api/me")).status, 401);
    assert.deepEqual((await mail(c, { do: "link", ticket })).body, { to: "/welcome?next=%2Fside-b" });
    assert.equal((await c.get("/api/me")).body.me.email, "lila@example.com"); assert.ok(!c.jar.has("dhun_mark"));
    assert.equal((await press("signup", "lila@example.com")).get("error_code"), "otp_expired");
    for (const bad of ["not-a-real-ticket", "<b>", ""]) assert.ok((await mail(browser(), { do: "link", ticket: bad })).status >= 400);
  });
  await t.test("a new email, or signing in too early, sends a link that works the same", async () => {
    const c = browser(), email = "mina@example.com", password = "blue-tram-42";
    await mail(c, { do: "up", email, password, next: "/side-b" }); await mail(c, { do: "again", email });
    assert.equal((await mail(c, { do: "link", ticket: (await press("signup", email)).get("refresh_token") })).body.to, "/welcome?next=%2Fside-b");
    const d = browser(), other = "noor@example.com"; await mail(browser(), { do: "up", email: other, password });
    assert.equal((await mail(d, { do: "in", email: other, password, stay: true })).body.error, "unconfirmed");
    assert.equal((await mail(d, { do: "link", ticket: (await press("signup", other)).get("refresh_token") })).body.to, "/welcome?next=%2Faccount");
  });
  await t.test("a link from another browser, or made by someone else, signs nobody in", async () => {
    const mine = browser(), phone = browser(), email = "omar@example.com", password = "blue-tram-42";
    await mail(mine, { do: "up", email, password });
    assert.deepEqual(await mail(phone, { do: "link", ticket: (await press("signup", email)).get("refresh_token") }), { status: 200, body: { done: true } });
    assert.equal((await phone.get("/api/me")).status, 401); assert.ok(!phone.jar.has("dhun_rt"));
    assert.equal((await mail(phone, { do: "in", email, password, stay: true })).body.to, "/welcome?next=%2Faccount");
    const bait = browser(), victim = browser();
    await mail(bait, { do: "up", email: "bait@example.com", password }); await mail(victim, { do: "up", email: "victim@example.com", password });
    assert.deepEqual((await mail(victim, { do: "link", ticket: (await press("signup", "bait@example.com")).get("refresh_token") })).body, { done: true });
    assert.equal((await victim.get("/api/me")).status, 401);
  });
  await t.test("the link in the password email sets a new password and ends every other session", async () => {
    const old = browser(), c = browser(), email = "omar@example.com", go = async (b, h, password) => mail(b, { do: "new", pass: h.get("access_token"), ticket: h.get("refresh_token"), password });
    await mail(old, { do: "in", email, password: "blue-tram-42", stay: true }); await mail(c, { do: "forgot", email, next: "/side-b" });
    let h = await press("recovery", email); assert.equal(h.get("type"), "recovery");
    assert.equal((await go(c, h, "password")).body.error, "weak"); assert.equal((await go(c, h, "short")).status, 400);
    assert.equal((await go(c, h, "green-boat-7")).body.to, "/welcome?next=%2Fside-b"); // the same link still counts after a weak one
    assert.equal((await c.get("/api/me")).body.me.email, email);
    old.jar.delete("dhun_at"); assert.equal((await old.get("/api/me")).status, 401);
    assert.equal((await mail(browser(), { do: "in", email, password: "blue-tram-42", stay: true })).body.error, "wrong");
    await mail(c, { do: "forgot", email }); h = await press("recovery", email); const phone = browser();
    assert.deepEqual((await go(phone, h, "red-kite-99")).body, { done: true }); assert.equal((await phone.get("/api/me")).status, 401);
    assert.equal((await mail(phone, { do: "in", email, password: "red-kite-99", stay: true })).status, 200);
    assert.equal((await mail(phone, { do: "new", pass: "a.b.c", ticket: "not-a-real-ticket", password: "red-kite-98" })).body.error, "link");
  });
  await t.test("a wrong password, an unknown address and a taken address give nothing away", async () => {
    const c = browser(), at = (o) => c.post("/api/auth/email", { stay: true, ...o });
    const a = await at({ do: "in", email: "cara@example.com", password: "wrong-one" }), b = await at({ do: "in", email: "nobody@example.com", password: "wrong-one" });
    assert.deepEqual([a.status, a.body], [b.status, b.body]); assert.equal(a.body.error, "wrong");
    for (const d of ["up", "forgot"]) assert.deepEqual(await at({ do: d, email: "cara@example.com", password: "another-pass" }), await at({ do: d, email: "new@example.com", password: "another-pass" }));
    assert.equal((await at({ do: "in", email: "cara@example.com", password: "another-pass" })).body.error, "wrong");
  });
  await t.test("a new password needs the emailed code and ends every other session", async () => {
    const old = browser(), c = browser(), email = "cara@example.com", at = (b, o) => b.post("/api/auth/email", { email, stay: true, ...o });
    await at(old, { do: "in", password: "blue-tram-42" }); await at(c, { do: "forgot" });
    assert.equal((await at(c, { do: "reset", code: "111111", password: "green-boat-7" })).body.error, "code");
    assert.equal((await at(c, { do: "reset", code: sb.state.inbox.get(`recovery:${email}`), password: "green-boat-7" })).body.to, "/account");
    old.jar.delete("dhun_at"); assert.equal((await old.get("/api/me")).status, 401);
    assert.equal((await at(browser(), { do: "in", password: "blue-tram-42" })).body.error, "wrong");
    assert.equal((await at(browser(), { do: "in", password: "green-boat-7" })).status, 200);
  });
  await t.test("changing a password needs the current one, and signs out the other devices", async () => {
    const old = browser(), c = browser(), at = (b, password) => b.post("/api/auth/email", { do: "in", email: "dana@example.com", password, stay: true });
    await c.post("/api/auth/email", { do: "up", email: "dana@example.com", password: "green-boat-7" });
    await c.post("/api/auth/email", { do: "code", email: "dana@example.com", code: sb.state.inbox.get("signup:dana@example.com"), stay: true });
    await at(old, "green-boat-7"); await at(c, "green-boat-7");
    assert.deepEqual((await c.get("/api/me")).body.me.ways, { google: false, password: true }); assert.deepEqual((await asha.get("/api/me")).body.me.ways, { google: true, password: false });
    const change = (current, password, h) => c.post("/api/me/safety", { do: "password", current, password }, h);
    assert.equal((await change("not-this-one", "red-kite-99")).body.error, "wrong"); assert.equal((await change("green-boat-7", "short")).status, 400);
    assert.equal((await change("green-boat-7", "red-kite-99", { origin: "https://evil.example" })).status, 403);
    assert.equal((await browser().post("/api/me/safety", { do: "password", current: "green-boat-7", password: "red-kite-99" })).status, 401);
    assert.deepEqual((await change("green-boat-7", "red-kite-99")).body, { ok: true });
    assert.equal((await c.get("/api/me")).status, 200); c.jar.delete("dhun_at"); assert.equal((await c.get("/api/me")).status, 200, "this device stays signed in");
    old.jar.delete("dhun_at"); assert.equal((await old.get("/api/me")).status, 401);
    assert.equal((await at(browser(), "red-kite-99")).status, 200);
    const other = browser(); await at(other, "red-kite-99"); assert.deepEqual((await c.post("/api/me/safety", { do: "others" })).body, { ok: true });
    other.jar.delete("dhun_at"); assert.equal((await other.get("/api/me")).status, 401); assert.equal((await c.get("/api/me")).status, 200);
    assert.equal((await change("red-kite-99", "green-boat-7")).body.ok, true);
  });
  await t.test("without 'Keep me signed in' nothing outlives the browser, even after a renewal", async () => {
    const c = browser(), mine = () => c.flags.filter((f) => /^dhun_(at|rt|in)=[^;]/.test(f));
    sb.state.life = 1; await c.post("/api/auth/email", { do: "in", email: "cara@example.com", password: "green-boat-7", stay: false });
    await sleep(1100); sb.state.life = 3600; assert.equal((await c.get("/api/me")).status, 200);
    assert.ok(mine().length >= 6 && mine().every((f) => !/Max-Age/.test(f)));
  });
  await t.test("guessing at one account is stopped, wherever the guesses come from", async () => {
    let last; for (let i = 0; i < 11; i++) last = await browser().post("/api/auth/email", { do: "in", email: "victim@example.com", password: `guess-${i}`, stay: true });
    assert.equal(last.status, 429);
    assert.equal((await browser().post("/api/auth/email", { do: "in", email: "a@example.com", password: "x", stay: true }, { origin: "https://evil.example" })).status, 403);
  });
  await t.test("people are told when the shop cannot send email yet", async () => {
    sb.state.mail = false; assert.equal((await browser().post("/api/auth/email", { do: "up", email: "z@example.com", password: "blue-tram-42" })).body.error, "mail");
    // Out of emails for the hour: nobody is told to look for one that was never sent. Asked twice in a minute: one is on its way.
    const early = browser(); sb.state.mail = true; assert.equal((await early.post("/api/auth/email", { do: "up", email: "early@example.com", password: "blue-tram-42" })).body.sent, true);
    sb.state.mail = "email rate limit exceeded";
    for (const [i, a] of [{ do: "up", email: "y1@example.com", password: "blue-tram-42" }, { do: "again", email: "early@example.com" }, { do: "forgot", email: "asha@example.com" }, { do: "in", email: "early@example.com", password: "blue-tram-42", stay: true }].entries()) assert.equal((await browser().post("/api/auth/email", a)).body.error, "full", `${i} ${a.do}`);
    sb.state.mail = "For security purposes, you can only request this after 55 seconds.";
    assert.equal((await early.post("/api/auth/email", { do: "again", email: "early@example.com" })).body.error, "slow"); assert.equal((await early.post("/api/auth/email", { do: "in", email: "early@example.com", password: "blue-tram-42", stay: true })).body.error, "unconfirmed"); sb.state.mail = true;
  });
  await t.test("a session renews itself once, even with several requests at the same moment", async () => {
    sb.state.life = 1; await asha.signIn("asha@example.com"); await sleep(1100); sb.state.life = 3600;
    const jar = new Map(asha.jar), all = await Promise.all(Array.from({ length: 6 }, () => asha.get("/api/me")));
    assert.ok(all.every((r) => r.status === 200)); assert.notEqual(asha.jar.get("dhun_rt"), jar.get("dhun_rt"));
    assert.equal((await asha.get("/api/me")).status, 200);
  });
  await t.test("signing out ends the session on the server too", async () => {
    await ben.signIn("ben@example.com"); const old = new Map(ben.jar);
    assert.equal((await ben.post("/api/auth/out", {})).status, 200); assert.equal(ben.jar.size, 0);
    old.delete("dhun_at"); for (const [k, v] of old) ben.jar.set(k, v);
    assert.equal((await ben.get("/api/me")).status, 401);
  });
  await t.test("deleting an account removes the person and keeps the sale", async () => {
    assert.equal((await asha.post("/api/me/delete", {})).status, 400);
    assert.equal((await asha.post("/api/me/delete", { sure: true })).status, 200);
    assert.equal((await sb.db.query("select 1 from auth.users where email = 'asha@example.com'")).rows.length, 0);
    assert.equal((await asha.get("/api/me")).status, 401);
    assert.ok((await (await owner.go("/api/desk", { headers: { "x-find": encodeURIComponent("gift@example.com") } })).json()).orders.length);
  });
  await t.test("with Google switched off or Supabase away, people are told and shopping goes on", async () => {
    await sb.close();
    assert.equal((await browser().post("/api/auth/email", { do: "forgot", email: "q@example.com" })).status, 503);
    const r = await browser().go("/api/auth/google"); assert.ok(/problem=down|127\.0\.0\.1/.test(r.headers.get("location")));
    assert.equal((await owner.get("/api/me")).status, 503);
    assert.equal((await owner.post("/api/checkout", { plan: "yearly", currency: "USD", email: "still@example.com", key: key() })).status, 200);
  });
  assert.ok(!/@example\.com|eyJ/.test(log), "no emails or tokens in the log");
});

test("email sign-in stays shut when Supabase doesn't confirm addresses", { skip: !built }, async (t) => {
  const sb = await fake(), PORT = 4750 + Math.floor(Math.random() * 200), BASE = `http://localhost:${PORT}`; sb.state.autoconfirm = true;
  const app = spawn(process.execPath, ["server.mjs"], { env: { ...process.env, DIST_DIR: join(process.cwd(), DIST), PORT: String(PORT), SITE_URL: BASE, SUPABASE_URL: sb.url, DATA_DIR: await room("shut"), DATABASE_URL: "" } });
  t.after(async () => { app.kill(); await sb.close(); });
  for (let i = 0; i < 80; i++) { try { await fetch(`${BASE}/api/shop`); break; } catch { await sleep(150); } }
  const r = await fetch(`${BASE}/api/auth/email`, { method: "POST", headers: { "content-type": "application/json", origin: BASE }, body: JSON.stringify({ do: "up", email: "a@example.com", password: "blue-tram-42" }) });
  assert.deepEqual([r.status, (await r.json()).error], [503, "off"]);
  assert.ok(!sb.state.calls.includes("POST /auth/v1/signup"));
});
