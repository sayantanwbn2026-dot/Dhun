// The owner's editor from sign-in to the live page: the built server, the real database rules, and a stand-in for Supabase.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fake } from "./fake-supabase.mjs";

const DIST = process.env.DIST_DIR ?? "dist", built = existsSync(join(DIST, "server/server.js")), PORT = 5000 + Math.floor(Math.random() * 180);
process.env.BASE = `http://localhost:${PORT}`; process.env.DATA_DIR = join(process.cwd(), ".data", "tests", "admin");
const { BASE, buy, confirm, ip, mails, room, sleep, someone, until } = await import("./lib.mjs");
const PASSWORD = "a-long-password", PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("the owner's editor", { skip: built ? false : "run npm run build first" }, async (t) => {
  await room("admin");
  const sb = await fake(); await sb.add("editor@example.com", PASSWORD); await sb.add("second@example.com", PASSWORD);
  await sb.db.query("insert into auth.users (email, password, raw_app_meta_data, email_confirmed_at, confirmation_sent_at) values ('buyer@example.com', $1, $2, now(), now())", [PASSWORD, { provider: "email" }]);
  const app = spawn(process.execPath, ["server.mjs"], { env: { ...process.env, DIST_DIR: join(process.cwd(), DIST), PORT: String(PORT), SITE_URL: BASE, SUPABASE_URL: sb.url, DATABASE_URL: "", IP_HEADER: "x-test-ip" }, stdio: ["ignore", "ignore", "pipe"] });
  let log = ""; app.stderr.on("data", (d) => (log += d));
  t.after(async () => { app.kill(); await sb.close(); });
  for (let i = 0; i < 80; i++) { try { await fetch(`${BASE}/privacy`); break; } catch { await sleep(150); } }

  const browser = () => {
    const jar = new Map(), addr = ip(), set = [];
    const go = async (path, body, headers = {}) => {
      const raw = body instanceof Uint8Array, r = await fetch(BASE + path, { method: body === undefined ? "GET" : "POST", redirect: "manual", body: body === undefined ? undefined : raw ? body : JSON.stringify(body), headers: { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "), "x-test-ip": addr, ...(body !== undefined && { origin: BASE, "content-type": raw ? "image/png" : "application/json" }), ...headers } });
      for (const c of r.headers.getSetCookie()) { set.push(c); const [, k, v] = /^([^=]+)=([^;]*)/.exec(c); if (/Max-Age=0/.test(c)) jar.delete(k); else jar.set(k, v); }
      const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* a page */ }
      return { status: r.status, body: json, text: text.replaceAll("<!-- -->", ""), head: r.headers };
    };
    return { jar, set, go, login: (email, password = PASSWORD) => go("/api/admin/login", { email, password }) };
  };
  const me = browser(), say = (body) => me.go("/api/admin", body);
  /** Saves and publishes one part, on top of whatever is there. */
  const put = async (id, body) => { const { body: { docs } } = await me.go("/api/admin"), s = await say({ do: "save", id, body, rev: docs[id]?.rev ?? 0 }); assert.equal(s.status, 200, s.text); const p = await say({ do: "publish", docs: { [id]: s.body.rev } }); assert.equal(p.status, 200, p.text); };
  const live = async (id) => structuredClone((await me.go("/api/admin")).body.docs[id].live), site = (path) => browser().go(path);
  const text = (id, title, words, more = {}) => ({ id, type: "text", on: true, look: {}, v: { title, text: words }, ...more });

  await t.test("only the account made in the dashboard gets in", async () => {
    for (const [email, password] of [["editor@example.com", "wrong"], ["nobody@example.com", PASSWORD]]) { const r = await browser().login(email, password); assert.deepEqual([r.status, r.body.error], [401, "wrong"]); }
    const buyer = browser(), r = await buyer.login("buyer@example.com"); assert.deepEqual([r.status, r.body.error, buyer.set.length], [403, "website", 0]);
    assert.equal((await browser().go("/api/admin/login", { email: "editor@example.com", password: PASSWORD }, { origin: "https://evil.example" })).status, 403);
    assert.equal((await me.login("editor@example.com")).status, 200);
    assert.deepEqual(me.set.map((c) => c.split("=")[0]), ["dhun_cms_at", "dhun_cms_rt", "dhun_in"]); assert.match(me.set[2], /^dhun_in=1;/); for (const c of me.set.slice(0, 2)) assert.match(c, /HttpOnly/i), assert.match(c, /SameSite=Strict/i);
    assert.deepEqual((await browser().login("second@example.com")).body, { error: "taken" });
  });

  await t.test("without that sign-in nothing opens", async () => {
    const forged = browser(), b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
    forged.jar.set("cms_at", `${b64({ alg: "none" })}.${b64({ sub: (await sb.db.query("select id from auth.users where email = 'editor@example.com'")).rows[0].id, exp: 9999999999 })}.`);
    for (const who of [browser(), forged]) {
      assert.equal((await who.go("/api/admin")).status, 401); assert.equal((await who.go("/api/admin", { do: "publish", docs: { shop: 1 } })).status, 401);
      assert.equal((await who.go("/api/admin/media?name=a-1_1x1.png", PNG)).status, 401);
    }
    assert.equal((await me.go("/api/admin", { do: "pictures" }, { origin: "https://evil.example" })).status, 403);
    assert.equal((await me.go("/api/admin/media?name=a-1_1x1.png", PNG, { origin: "https://evil.example" })).status, 403);
  });

  await t.test("a change shows once it is published, and hidden sections never leave", async () => {
    const home = await live("page:home"), plans = home.blocks.find((b) => b.type === "plans"), was = plans.v.title;
    plans.v.title = "Choose your months"; home.blocks.push(text("secret", "Not for you", "Nobody may read this yet", { on: false }));
    const s = await say({ do: "save", id: "page:home", body: home, rev: 0 }); assert.equal(s.status, 200);
    assert.ok(!(await site("/")).text.includes("Choose your months"), "a draft stays a draft");
    assert.deepEqual([(await say({ do: "save", id: "page:home", body: home, rev: 0 })).status, (await say({ do: "publish", docs: { "page:home": s.body.rev + 1 } })).body.error], [409, "newer"]);
    assert.equal((await say({ do: "publish", docs: { "page:home": s.body.rev } })).status, 200);
    const now = await site("/"); assert.ok(now.text.includes("Choose your months")); assert.ok(!/Not for you|Nobody may read/.test(now.text));
    const { body: { versions } } = await say({ do: "history", id: "page:home" }), old = await say({ do: "version", id: "page:home", n: versions[0].n });
    assert.equal((await say({ do: "version", id: "shop", n: versions[0].n })).status, 400, "a version belongs to its own page");
    await put("page:home", old.body.body); assert.ok((await site("/")).text.includes(was));
  });

  await t.test("a new page: made, linked, renamed, deleted, and never code", async () => {
    assert.equal((await site("/night-drive")).status, 404);
    await put("page:night-drive", { name: "Night Drive", kind: "project", blocks: [text("a1", "The idea", "**Bold**, [inside](/premium), [bad](javascript:alert(1)) <img src=x onerror=alert(1)>")] });
    const p = await site("/night-drive"); assert.equal(p.status, 200); assert.match(p.text, /<strong>Bold<\/strong>/); assert.match(p.text, /href="\/premium"/); assert.doesNotMatch(p.text, /<img src=x|href="javascript/);
    for (const [id, why] of [["page:checkout", "taken"], ["page:admin", "taken"], ["page:dashboard", "taken"], ["page:guitar", "taken"], ["page:studio", "taken"], ["page:splitter", "taken"], ["page:tuner", "taken"], ["page:../desk", "shape"], ["users", "shape"]]) assert.equal((await say({ do: "save", id, body: { name: "X" }, rev: 0 })).body.error, why, id);
    assert.equal((await say({ do: "move", from: "night-drive", to: "premium" })).body.error, "taken"); assert.equal((await say({ do: "move", from: "home", to: "start" })).body.error, "taken");
    assert.equal((await say({ do: "move", from: "night-drive", to: "long-drive" })).status, 200); assert.deepEqual([(await site("/night-drive")).status, (await site("/long-drive")).status], [404, 200]);
    assert.equal((await say({ do: "remove", id: "page:long-drive" })).status, 200); assert.equal((await site("/long-drive")).status, 404); assert.equal((await say({ do: "remove", id: "page:premium" })).body.error, "fixed");
  });

  await t.test("prices, the shop's name and email words are used at once", async () => {
    const shop = await live("shop"), first = structuredClone(shop); shop.plans.find((p) => p.id === "yearly").price.USD = 2799; shop.brand = "Raga";
    await put("shop", shop); await put("words", { said: { "Order {id}: receipt for {total}": "Paid: {total}\nfor {id}" } });
    assert.match((await site("/")).text, /\$27\.99/);
    const to = someone(), { body: o } = await buy({ email: to }); assert.equal(o.amount, 2799); await confirm(o);
    const [m] = await until(() => { const m = mails(to); return m.length ? m : null; }, 12_000); assert.match(m, /^To: .*\nSubject: Paid: \$27\.99 for \S+\n\n/); assert.match(m, /Raga is an independent reseller/);
    await put("shop", first); await put("words", { said: {} }); assert.equal((await buy()).body.amount, first.plans.find((p) => p.id === "yearly").price.USD);
  });

  await t.test("pictures are checked by what they are, not by their name", async () => {
    const add = (name, bytes = PNG) => me.go(`/api/admin/media?name=${encodeURIComponent(name)}`, bytes);
    assert.equal((await add("sun-ab12_1x1.png")).status, 200);
    const r = await fetch(`${BASE}/media/sun-ab12_1x1.png`); assert.deepEqual([r.status, r.headers.get("content-type"), r.headers.get("x-content-type-options")], [200, "image/png", "nosniff"]); assert.ok(Buffer.from(await r.arrayBuffer()).equals(PNG)); assert.match(r.headers.get("cache-control"), /immutable/);
    for (const [name, bytes, why] of [["bad_1x1.png", Buffer.from("<svg onload=alert(1)>"), "kind"], ["bad_1x1.webp", PNG, "kind"], ["../x_1x1.png", PNG, "name"], ["x.svg", PNG, "name"], ["", PNG, "name"]]) assert.equal((await add(name, bytes)).body.error, why, name);
    assert.ok((await add("big_1x1.png", Buffer.concat([PNG, Buffer.alloc(4_600_000)]))).status === 413);
    assert.deepEqual((await say({ do: "pictures" })).body.pictures.map((p) => p.name), ["sun-ab12_1x1.png"]); assert.equal((await say({ do: "drop", names: ["sun-ab12_1x1.png"] })).status, 200); assert.equal((await site("/media/sun-ab12_1x1.png")).status, 404);
  });

  await t.test("the main account adds an admin, who can edit but not add, and is out the moment they are removed", async () => {
    const PASS = "helper-pass-42x", helper = browser(); await sb.db.query("insert into auth.users (email, password, raw_app_meta_data, email_confirmed_at, confirmation_sent_at) values ('helper@gmail.com', $1, $2, now(), now())", [PASS, { provider: "email" }]);
    assert.deepEqual((await helper.login("helper@gmail.com", PASS)).body, { error: "taken" }); assert.equal((await helper.go("/api/admin", { do: "admins" })).status, 401);
    assert.deepEqual((await say({ do: "admin-add", email: "Helper@gmail.com" })).body, { joined: true }); assert.deepEqual((await say({ do: "admin-add", email: "later@gmail.com" })).body, { joined: false }); assert.equal((await say({ do: "admin-add", email: "helper@gmail.com" })).body.error, "admin-known"); assert.equal((await say({ do: "admin-add", email: "nope" })).status, 400);
    const inn = await helper.go("/api/auth/email", { do: "in", email: "helper@gmail.com", password: PASS, stay: true }); assert.equal(inn.body?.to, "/dashboard", inn.text); assert.ok(helper.jar.has("dhun_cms_rt"));
    const { me: seen } = (await helper.go("/api/me")).body; assert.deepEqual([seen.owner, seen.main], [true, false]); assert.equal((await me.go("/api/me")).body.me.main, true);
    assert.equal((await helper.go("/api/admin")).status, 200); assert.equal((await helper.go("/api/admin", { do: "admin-add", email: "friend@gmail.com" })).body.error, "admin-main"); assert.equal((await helper.go("/api/admin", { do: "admin-remove", email: "later@gmail.com" })).status, 403);
    const { body } = await helper.go("/api/admin", { do: "admins" }); assert.deepEqual([body.main, body.list.map((p) => [p.email, p.main, p.joined])], [false, [["editor@example.com", true, true], ["helper@gmail.com", false, true], ["later@gmail.com", false, false]]]);
    assert.equal((await say({ do: "admin-remove", email: "helper@gmail.com" })).status, 200); assert.equal((await helper.go("/api/admin")).status, 401); assert.equal((await helper.go("/api/admin/shop", { do: "customers" })).status >= 400, true);
    await say({ do: "admin-remove", email: "later@gmail.com" });
  });

  await t.test("no other site can frame the editor, and nothing of it is kept or listed", async () => {
    const [admin, preview, home, dash] = await Promise.all(["/admin", "/preview", "/", "/dashboard"].map(site)), csp = (r) => r.head.get("content-security-policy");
    assert.match(csp(admin), /frame-ancestors 'none'/); assert.match(csp(dash), /frame-ancestors 'none'/); assert.match(csp(preview), /frame-ancestors 'self'/); assert.match(csp(home), /frame-ancestors 'none'/);
    for (const r of [admin, preview, dash]) { assert.match(r.text, /<meta name="robots" content="noindex"/); assert.match(r.head.get("cache-control"), /no-store/); }
    assert.match((await me.go("/api/admin")).head.get("cache-control"), /no-store/);
  });

  await t.test("the site stays up when its content can't be reached", async () => {
    const legal = await live("page:privacy"); legal.blocks[0].v.title = "What we keep"; await put("page:privacy", legal);
    sb.state.down = true; await sleep(300);
    try { const r = await site("/privacy"); assert.equal(r.status, 200); assert.ok(r.text.includes("What we keep"), "the last known version stays"); assert.deepEqual([(await me.go("/api/admin")).status, (await me.go("/api/admin")).body.error], [503, "down"]); } finally { sb.state.down = false; }
  });

  await t.test("a database that never answers doesn't hold a page up", async () => {
    sb.state.stuck = true; await sleep(3300);
    try { const at = Date.now(), r = await site("/privacy"); assert.equal(r.status, 200); assert.ok(r.text.includes("What we keep")); assert.ok(Date.now() - at < 3000, `it took ${Date.now() - at} ms`); } finally { sb.state.stuck = false; }
  });

  await t.test("the owner decides whether phones may open Side B", async () => {
    for (const u of ["/side-b", "/studio"]) { const r = await site(u); assert.match(r.text, /class="sb-hand"/, u); assert.match(r.text, /Experience Side\u00a0B on desktop/, u); }
    await sleep(8200); // the question it never answered runs out
    const page = await live("page:side-b"); page.blocks[0].v.title = "Come back on a computer"; await put("page:side-b", page);
    assert.match((await site("/guitar")).text, /Come back on a computer/);
    page.blocks[0].v.desk = false; await put("page:side-b", page);
    for (const u of ["/side-b", "/studio"]) { const r = await site(u); assert.doesNotMatch(r.text.replace(/<script[^]*?<\/script>/g, ""), /sb-hand|Come back/, u); assert.match(r.text, /sideb-[\w-]+\.css/, u); }
  });

  await t.test("every page names its one address, and has a picture for when it's shared", async () => {
    for (const u of ["/", "/plans", "/studio"]) { const { text: html } = await site(u); assert.ok(html.includes(`<link rel="canonical" href="${BASE}${u}"`), u); assert.ok(html.includes(`content="${BASE}/share.jpg"`), u); }
  });

  await t.test("signing out ends it, and ten tries are enough", async () => {
    const rt = me.jar.get("cms_rt"); assert.equal((await say({ do: "out" })).status, 200); assert.equal(me.jar.size, 0); assert.equal((await me.go("/api/admin")).status, 401);
    const back = browser(); back.jar.set("cms_rt", rt); assert.equal((await back.go("/api/admin")).status, 401, "the old sign-in is dead");
    const guess = browser(), said = []; for (let i = 0; i < 12; i++) said.push((await guess.login("editor@example.com", `guess-${i}`)).status); assert.deepEqual([said[9], said[10], said[11]], [401, 429, 429]);
  });
  assert.ok(!/@example\.com|eyJ|a-long-password/.test(log), "no emails, tokens or passwords in the log");
});
