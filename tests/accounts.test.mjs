// Signing in, signing up and staying separate, against the built server and a stand-in for Google and Supabase.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fake } from "./fake-supabase.mjs";
import { ip, key, sleep } from "./lib.mjs";

const DIST = process.env.DIST_DIR ?? "dist", built = existsSync(join(DIST, "server/server.js"));

test("accounts", { skip: built ? false : "run npm run build first" }, async (t) => {
  const sb = await fake(), PORT = 4300 + Math.floor(Math.random() * 400), BASE = `http://localhost:${PORT}`;
  const app = spawn(process.execPath, ["server.mjs"], { env: { ...process.env, DIST_DIR: join(process.cwd(), DIST), PORT: String(PORT), SITE_URL: BASE, SUPABASE_URL: sb.url, DATA_DIR: mkdtempSync(join(tmpdir(), "dhun-")), DATABASE_URL: "", IP_HEADER: "x-test-ip" }, stdio: ["ignore", "ignore", "pipe"] });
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
  await t.test("the desk and the customer list are the owner's alone", async () => {
    for (const b of [browser(), asha]) assert.equal((await b.get("/api/desk")).status, 401);
    assert.equal((await browser().get("/api/desk/people")).status, 401);
    assert.equal((await asha.get("/api/desk/people")).status, 403);
    const ben_id = (await sb.db.query("select id from auth.users where email = 'ben@example.com'")).rows[0].id;
    assert.equal((await asha.post("/api/desk/people", { id: ben_id, blocked: true })).status, 403);
    await owner.signIn("owner@example.com", "The Owner", "/desk");
    assert.equal((await owner.get("/api/desk")).body.owner, true);
    assert.ok((await owner.get("/api/desk/people?find=pune")).body.people.length >= 2);
    assert.equal((await owner.post("/api/desk/people", { id: ben_id, blocked: true })).status, 200);
    assert.equal((await ben.get("/api/me")).status, 401);
    assert.equal(await ben.signIn("ben@example.com"), "/sign-in?problem=blocked");
    assert.equal((await owner.post("/api/desk/people", { id: ben_id, blocked: false })).status, 200);
    assert.equal(await ben.signIn("ben@example.com"), "/account");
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
    assert.ok((await owner.get("/api/desk?find=gift@example.com")).body.orders.length);
  });
  await t.test("with Google switched off or Supabase away, people are told and shopping goes on", async () => {
    await sb.close();
    const r = await browser().go("/api/auth/google"); assert.ok(/problem=down|127\.0\.0\.1/.test(r.headers.get("location")));
    assert.equal((await owner.get("/api/me")).status, 503);
    assert.equal((await owner.post("/api/checkout", { plan: "yearly", currency: "USD", email: "still@example.com", key: key() })).status, 200);
  });
  assert.ok(!/@example\.com|eyJ/.test(log), "no emails or tokens in the log");
});
