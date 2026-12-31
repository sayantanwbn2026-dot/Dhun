// The dashboard: who may ask, whether the numbers are true, and the work it does by itself. Against the built server, on made-up orders.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { fake } from "./fake-supabase.mjs";
import { ip, key, room, sleep, until } from "./lib.mjs";

const DIST = process.env.DIST_DIR ?? "dist", built = existsSync(join(DIST, "server/server.js")), SECRET = "only-for-this-test-of-the-dashboard", PASS = "main-pass-42x", ZONE = "Asia/Kolkata";
// TEST_DATABASE_URL runs all of it on a real, empty Postgres instead of the one inside the site: that one hands back dates and numbers in its own way.
const REAL = process.env.TEST_DATABASE_URL ?? "";

test("dashboard", { skip: built ? false : "run npm run build first" }, async (t) => {
  const sb = await fake({ owner: "owner@example.com" }), PORT = 5400 + Math.floor(Math.random() * 300), DATA = await room("dash"), procs = [];
  // The folder is the same every time, and so are the names in it: only what this run wrote counts.
  const began = Date.now(), sent = () => (existsSync(join(DATA, "mail")) ? readdirSync(join(DATA, "mail")) : []).filter((f) => f.endsWith(".txt") && statSync(join(DATA, "mail", f)).mtimeMs >= began);
  let log = "";
  const start = async (port, over = {}) => {
    const BASE = `http://localhost:${port}`, p = spawn(process.execPath, over.VERCEL ? ["--input-type=module", "-e", `import { createServer } from "node:http"; const { default: handle } = await import("./server.mjs"); createServer(handle).listen(${port});`] : ["server.mjs"], { env: { ...process.env, DIST_DIR: join(process.cwd(), DIST), PORT: String(port), SITE_URL: BASE, SUPABASE_URL: sb.url, DATA_DIR: DATA, DATABASE_URL: REAL, APP_SECRET: SECRET, DESK_STAFF: "fixed@example.com", IP_HEADER: "x-test-ip", VERCEL: "", ...over }, stdio: ["ignore", "ignore", "pipe"] });
    p.stderr.on("data", (d) => (log += d)); procs.push(p);
    for (let i = 0; i < 80; i++) { try { if ((await fetch(`${BASE}/api/order/AAAAAAAAAA`, { headers: { "x-order-key": "x".repeat(43) } })).status === 404) break; } catch { await sleep(100); } }
    return p;
  };
  const stop = (p) => new Promise((r) => { if (p.exitCode !== null) return r(); p.once("exit", r); p.kill(); });
  t.after(async () => { await Promise.all(procs.map(stop)); await sb.close(); });

  /* A shop with a past. The first start makes the tables, then the orders go in while nothing else has the files open. */
  await stop(await start(PORT));
  {
    const db = REAL ? new pg.Client(REAL) : new PGlite(join(DATA, "postgres")); let n = 0; if (REAL) await db.connect();
    /** `at` is written the way the owner's clock shows it: d is midnight there today. */
    const add = async (email, plan, at, o = {}) => {
      const [months, amount] = { monthly: [1, 349], quarterly: [3, 899], yearly: [12, 2499] }[plan], id = `PAST${String(++n).padStart(6, "0").replace(/\d/g, (d) => "ABCDEFGHJK"[d])}`;
      const { rows: [r] } = await db.query(
        `with c as (select now() at time zone '${ZONE}' as n), d as (select date_trunc('day', n) as d, n from c), p as (select (${at}) at time zone '${ZONE}' as p from d)
         insert into orders (public_id, token_hash, plan_id, months, currency, amount, email, country, status, session_key, provider, provider_payment_id, pay_label, created_at, tried_at, paid_at, preparing_at, delivered_at, ends_at, refunded_at, reminders)
         select $1::text, $1, $2, $3::int, $4, $5, $6, $7, $8::text, $1, 'mock', $1, $9, p, p, case when $10::boolean then p end, case when $10 then p end, case when $10 then p end, case when $10 and $8 <> 'refunded' then p + $3 * interval '1 month' end, case when $8 = 'refunded' then p + interval '1 hour' end, $11 from p returning id`,
        [id, plan, months, o.currency ?? "USD", o.amount ?? amount, email, o.country ?? null, o.status ?? "delivered", o.label ?? "card 4242", o.paid !== false, o.reminders !== false]);
      if (o.status === "refunded") await db.query("insert into refunds (order_id, amount, reason, status) values ($1, $2, 'I changed my mind', 'sent')", [r.id, o.amount ?? amount]);
      if (o.fought) await db.query(`insert into events (provider_event_id, type, payment_id, order_id, payload, received_at, processed_at) values ($1, 'disputed', $1, $2, '{}', now() - interval '${o.fought}', now())`, [`evt${id}`, r.id]);
      return id;
    };
    await add("first@example.com", "yearly", "d", { country: "US", label: "Apple Pay" }); // the first moment of today
    await add("last@example.com", "monthly", "d - interval '30 seconds'", { country: "US" }); // the last of yesterday
    await add("back@example.com", "quarterly", "d - interval '5 days' + interval '9 hours'", { country: "GB", status: "refunded" });
    await add("fight@example.com", "yearly", "d - interval '20 days'", { country: "GB", status: "disputed", fought: "10 days" });
    await add("old.fight@example.com", "monthly", "d - interval '200 days'", { status: "disputed", fought: "190 days" });
    await add("gone@example.com", "monthly", "n - interval '1 month' - interval '10 days'", { country: "US" });
    await add("again@example.com", "quarterly", "n - interval '3 months' - interval '8 days'"); await add("Again@example.com", "quarterly", "d - interval '9 days'");
    await add("soon@example.com", "monthly", "n - interval '1 month' + interval '3 days'"); await add("later@example.com", "monthly", "n - interval '1 month' + interval '18 days'"); await add("quiet@example.com", "monthly", "n - interval '1 month' + interval '19 days'", { reminders: false });
    await add("euro@example.com", "yearly", "d - interval '2 days'", { currency: "EUR", amount: 2299, country: "DE" });
    await add("never@example.com", "yearly", "d - interval '1 day'", { paid: false, status: "expired" });
    await (REAL ? db.end() : db.close());
  }
  await start(PORT);
  const BASE = `http://localhost:${PORT}`;

  /** A browser with a cookie jar. */
  const browser = (base = BASE) => {
    const jar = new Map(), addr = ip();
    const go = async (path, body, h = {}) => {
      const r = await fetch(base + path, { method: body === undefined ? "GET" : "POST", redirect: "manual", headers: { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "), "x-test-ip": addr, "content-type": "application/json", origin: base, ...h }, body: body === undefined ? undefined : JSON.stringify(body) });
      for (const c of r.headers.getSetCookie()) { const [, k, v] = /^([^=]+)=([^;]*)/.exec(c); if (/Max-Age=0/.test(c)) jar.delete(k); else jar.set(k, v); }
      const text = await r.text(); let b = null; try { b = JSON.parse(text); } catch {} return { status: r.status, body: b, text };
    };
    return { jar, go, ask: (a, h) => go("/api/admin/dash", a, h) };
  };
  const main = browser(), ask = async (a) => { const r = await main.ask(a); assert.equal(r.status, 200, `${JSON.stringify(a)} ${r.text.slice(0, 200)}`); return r.body; };
  assert.equal((await main.go("/api/admin/login", { email: "owner@example.com", password: PASS })).status, 200);
  const mails = (to) => sent().map((f) => readFileSync(join(DATA, "mail", f), "utf8")).filter((m) => m.startsWith(`To: ${to}\n`));
  const buy = async (email, plan = "monthly", { pay = true, by = browser() } = {}) => {
    const { body: o } = await by.go("/api/checkout", { plan, currency: "USD", email, key: key() });
    if (pay) await by.go("/api/mock", { token: o.clientToken, how: "success", label: "card 4242" });
    return { ...o, see: async () => (await by.go(`/api/order/${o.id}`, undefined, { "x-order-key": o.token })).body };
  };
  const sum = (points, k) => points.reduce((n, p) => n + (p[k] ?? 0), 0);

  const ALL = [{ do: "todo" }, { do: "look", range: "30", tz: "UTC" }, { do: "orders", show: "all" }, { do: "order", id: "PASTAAAAAB" }, { do: "buyers" }, { do: "renewals", show: "soon" }, { do: "remind", id: "PASTAAAAAB" }, { do: "flow", days: 30 }, { do: "sold", range: "30", tz: "UTC" }, { do: "shelves" }, { do: "stock", plan: "monthly", text: "SLY" }, { do: "unstock", plan: "monthly" }, { do: "team" }, { do: "join", email: "sly@example.com" }, { do: "part", email: "sly@example.com" }, { do: "did" }, { do: "kept" }, { do: "reviews" }, { do: "review", id: "PASTAAAAAB", hide: "abuse" }, { do: "replies", replies: [] }, { do: "costs", costs: {} }];
  await t.test("nobody but the main account gets an answer: not a stranger, a customer, a helper or another website", async () => {
    const customer = browser(), sly = browser(), helper = browser(), email = "cust@example.com", password = "blue-tram-42";
    await customer.go("/api/auth/email", { do: "up", email, password }); await customer.go("/api/auth/email", { do: "code", email, code: sb.state.inbox.get(`signup:${email}`), stay: true });
    assert.equal((await customer.go("/api/me")).status, 200);
    sly.jar.set("dhun_cms_at", customer.jar.get("dhun_at")); sly.jar.set("dhun_cms_rt", customer.jar.get("dhun_rt")); // a customer's pass in the main account's place
    await helper.go("/api/desk/login", { email: "fixed@example.com" }); await until(() => mails("fixed@example.com").length);
    assert.equal((await helper.go("/api/desk/login", { link: /#enter=(\S+)/.exec(mails("fixed@example.com")[0])[1] })).status, 200); assert.equal((await helper.go("/api/desk")).status, 200);
    for (const a of ALL) {
      for (const [who, b] of Object.entries({ stranger: browser(), customer, sly, helper })) assert.ok([401, 403].includes((await b.ask(a)).status), `${who}: ${a.do}`);
      assert.equal((await main.ask(a, { origin: "https://evil.example" })).status, 403, `another website: ${a.do}`);
    }
    assert.deepEqual((await ask({ do: "team" })).team.map((h) => h.email), ["fixed@example.com"]); assert.equal((await ask({ do: "shelves" })).plans[0].left, 0);
  });
  await t.test("questions that make no sense are turned down", async () => {
    for (const a of [{}, [], null, { do: "constructor" }, { do: "look", range: "1000", tz: "UTC" }, { do: "orders", show: "all", take: 5000 }, { do: "orders", show: "x" }, { do: "order", id: "../x" }, { do: "stock", plan: "free", text: "x" }, { do: "join", email: "not one" }, { do: "costs", costs: { USD: { monthly: -5 } } }, { do: "replies", replies: [{ name: "", text: "x" }] }]) assert.equal((await main.ask(a)).status, 400, JSON.stringify(a));
    assert.equal((await main.ask({ do: "order", id: "ZZZZZZZZZZ" })).status, 404);
    for (const find of ["'", "' or 1=1 --", "%", "_", "\\"]) assert.equal((await ask({ do: "orders", show: "all", find })).total, 0, find);
  });

  await t.test("the numbers are the orders, day by day on the owner's own clock", async () => {
    const look = (range, more = {}) => ask({ do: "look", range, tz: ZONE, ...more }), of = (l) => [l.now.n, l.now.money, l.now.back, l.now.fought];
    assert.deepEqual(of(await look("today")), [1, 2499, 0, 0]); assert.deepEqual(of(await look("yesterday")), [1, 349, 0, 0]);
    const week = await look("7"); assert.deepEqual(of(week), [3, 2499 + 349 + 899, 1, 0]); assert.equal(week.points.length, 7); assert.equal(week.points.at(-1).money, 2499); assert.equal(week.points.at(-2).money, 349);
    assert.deepEqual([week.before.n, week.before.money], [3, 899 + 2 * 349], "the week before that");
    const month = await look("30"); assert.equal(month.now.fought, 1); assert.deepEqual([month.currency, month.currencies], ["USD", ["USD", "EUR"]]);
    for (const range of ["today", "yesterday", "7", "30", "90", "year"]) for (const tz of [ZONE, "America/Los_Angeles", "Pacific/Auckland", "UTC", "Mars/Base"]) {
      const l = await look(range, { tz }); assert.deepEqual([sum(l.points, "n"), sum(l.points, "money")], [l.now.n, l.now.money], `${range} ${tz}`);
      for (const parts of [l.plans, l.places, l.ways]) assert.deepEqual([sum(parts, "n"), sum(parts, "money")], [l.now.n, l.now.money], `${range} ${tz} parts`);
    }
    assert.deepEqual(of(await look("30", { country: "GB" })), [2, 899 + 2499, 1, 1]); assert.equal((await look("30", { plan: "quarterly" })).now.n, 2);
    const euro = await look("30", { currency: "EUR" }); assert.deepEqual([euro.currency, ...of(euro)], ["EUR", 1, 2299, 0, 0], "euros are never added to dollars");
    assert.ok(month.ways.some((w) => w.key === "Apple Pay") && month.ways.some((w) => w.key === "card"), "how it was paid, without the card's last digits");
    const { sold, currency } = await ask({ do: "sold", range: "7", tz: ZONE }); assert.equal(currency, "USD"); assert.deepEqual(sold.find((s) => s.plan === "quarterly"), { plan: "quarterly", n: 1, money: 899, back: 899, delivered: 1 });
  });
  await t.test("orders and buyers can be found, and one order never shows its code or the buyer's own link", async () => {
    const n = async (show, more) => (await ask({ do: "orders", show, ...more })).total;
    assert.deepEqual([await n("all"), await n("refunded"), await n("disputed"), await n("unpaid")], [12, 1, 2, 1]);
    assert.deepEqual([await n("all", { find: "again" }), await n("all", { find: "gain@example.com", exact: true }), await n("all", { find: "AGAIN@example.com", exact: true })], [2, 0, 2]);
    const two = await ask({ do: "orders", show: "all", skip: 10, take: 50 }); assert.equal(two.orders.length, 2);
    const { buyers } = await ask({ do: "buyers", by: "spent" }), again = buyers.filter((b) => /again@/i.test(b.email)); assert.deepEqual([again.length, again[0].n, again[0].spent, again[0].running], [1, 2, "$17.98", true]);
    assert.equal(buyers.find((b) => b.email === "back@example.com").spent, "$0.00", "what went back isn't counted as spent");
    const o = await buy("one@example.com", "yearly"); await until(async () => (await o.see()).status === "preparing");
    const r = await main.ask({ do: "order", id: o.id }); assert.equal(r.status, 200); assert.ok(!r.text.includes(o.token) && !r.text.includes("#t=")); assert.equal(r.body.card.email, "one@example.com");
  });
  await t.test("plans that end: who, who came back, and one reminder whoever sends it", async () => {
    const soon = await ask({ do: "renewals", show: "soon" }), ended = await ask({ do: "renewals", show: "ended" });
    assert.deepEqual(soon.list.map((e) => e.email), ["soon@example.com", "later@example.com", "quiet@example.com"]);
    assert.deepEqual([ended.list.map((e) => e.email), ended.ended, ended.again], [["gone@example.com"], 2, 1], "someone who bought again isn't chased");
    const later = soon.list[1].id, twice = await Promise.all([main.ask({ do: "remind", id: later }), main.ask({ do: "remind", id: later })]);
    assert.deepEqual(twice.map((r) => r.status).sort(), [200, 409]); assert.equal((await main.ask({ do: "remind", id: soon.list[2].id })).status, 409, "they asked not to be reminded"); assert.equal((await main.ask({ do: "remind", id: ended.list[0].id })).status, 409);
    await until(() => mails("later@example.com").length); await until(() => mails("soon@example.com").length); // the second one the shop sends by itself
    assert.deepEqual([mails("later@example.com").length, mails("soon@example.com").length, mails("quiet@example.com").length], [1, 1, 0]);
    assert.equal((await main.ask({ do: "remind", id: soon.list[0].id })).status, 409); assert.equal((await ask({ do: "renewals", show: "soon" })).list[1].reminded, "sent");
  });

  await t.test("codes go out by themselves, once each, and never to an order that needs a person", async () => {
    const st = async (o) => (await o.see()).status, act = (o, act, text) => main.go("/api/desk", { id: o.id, act, text }), left = async () => (await ask({ do: "shelves" })).plans[0].left, add = (text, plan = "monthly") => main.ask({ do: "stock", plan, text });
    const list = []; for (const n of [1, 2, 3]) { const o = await buy(`wait${n}@example.com`); await until(async () => (await st(o)) === "preparing"); list.push(o); }
    const [one, two, asking] = list, held = await buy("held@example.com", "monthly", { pay: false });
    const body = JSON.stringify({ id: `evt_${held.id}`, type: "succeeded", paymentId: held.clientToken.split(".")[0], amount: 1, currency: "USD" }), at = String(Date.now());
    await fetch(`${BASE}/api/webhooks/payment`, { method: "POST", body, headers: { "content-type": "application/json", "x-signature": `${at}.${createHmac("sha256", SECRET).update(`mock-webhook:${at}.${body}`).digest("base64url")}` } }); await until(async () => (await held.see()).held);
    assert.equal((await browser().go(`/api/order/${asking.id}/refund`, { token: asking.token, reason: "I changed my mind", note: "" })).status, 200);
    const todo = await ask({ do: "todo" }), waiting = (await ask({ do: "orders", show: "waiting" })).waiting; assert.equal(todo.waiting, waiting.length, "the badge and the list agree"); assert.deepEqual([todo.held, todo.refunds, todo.disputes, todo.ending], [1, 1, 1, 1]);

    assert.deepEqual((await add("C-1")).body, { added: 1, known: 0, sent: 1 }); assert.equal((await one.see()).secret, "C-1", "whoever paid first is served first"); assert.equal(await st(two), "preparing");
    assert.deepEqual((await add(" C-1 \r\nC-2\n\nC-3\nC-4\nC-2")).body, { added: 3, known: 1, sent: 1 }); assert.equal((await two.see()).secret, "C-2"); assert.equal(await left(), 2);
    assert.deepEqual([await st(asking), (await held.see()).held], ["preparing", true], "a refund request and a held order wait for a person");
    assert.equal((await act(asking, "decline", "It works, we looked.")).status, 200); assert.equal((await asking.see()).secret, "C-3", "after a no, it goes out"); assert.equal((await act(held, "release")).status, 200); assert.equal((await held.see()).secret, "C-4");
    assert.equal(await left(), 0); assert.deepEqual((await ask({ do: "todo" })).low, [{ plan: "monthly", left: 0 }]); await until(() => mails("wait1@example.com").length >= 2); assert.ok(mails("wait1@example.com").every((m) => !m.includes("C-1")), "the code is on the order page, never in an email");

    const five = await buy("wait5@example.com"); await until(async () => (await st(five)) === "preparing");
    assert.equal((await act(five, "deliver", "C-1")).status, 409, "a code someone has is never given again"); assert.equal((await act(five, "deliver", "HAND-1")).status, 200); assert.deepEqual((await add("HAND-1")).body, { added: 0, known: 1, sent: 0 });
    // With codes on the shelf, paying is enough. Several at the same moment never get the same one.
    await add("D-1\nD-2\nD-3\nD-4\nD-5"); const many = await Promise.all([1, 2, 3].map((n) => buy(`many${n}@example.com`))); for (const o of many) await until(async () => (await st(o)) === "delivered");
    const got = await Promise.all(many.map(async (o) => (await o.see()).secret)); assert.equal(new Set(got).size, 3); assert.equal(await left(), 2);
    // Pasted by hand from the same list: it leaves the shelf too.
    const other = await buy("quarter@example.com", "quarterly"); await until(async () => (await st(other)) === "preparing"); const spare = ["D-1", "D-2", "D-3", "D-4", "D-5"].filter((c) => !got.includes(c)); assert.equal((await act(other, "deliver", spare[0])).status, 200); assert.equal(await left(), 1);
    assert.deepEqual((await ask({ do: "unstock", plan: "monthly" })).codes, [spare[1]]); assert.deepEqual((await ask({ do: "unstock", plan: "monthly" })).codes, []);
    for (const o of [...list, ...many]) assert.ok(!(await main.ask({ do: "order", id: o.id })).text.includes((await o.see()).secret), "no code in the dashboard's answers");
    assert.ok(!/C-1|D-1|HAND-1/.test((await main.ask({ do: "did" })).text));
  });
  await t.test("the team: in with a link, out at once, and everything they do is written down", async () => {
    const helper = browser(), email = "help@example.com", enter = async (b) => { const n = mails(email).length; await b.go("/api/desk/login", { email }); await until(() => mails(email).length > n); return b.go("/api/desk/login", { link: /#enter=(\S+)/.exec(mails(email).at(-1))[1] }); };
    await helper.go("/api/desk/login", { email }); await sleep(300); assert.equal(mails(email).length, 0, "not on the list, no link");
    assert.equal((await main.ask({ do: "join", email: "Help@Example.com" })).status, 200); assert.equal((await main.ask({ do: "join", email })).status, 409); assert.equal((await main.ask({ do: "join", email: "fixed@example.com" })).status, 409);
    assert.equal((await enter(helper)).status, 200); const o = await buy("team@example.com", "quarterly"); await until(async () => (await o.see()).status === "preparing");
    const desk = await helper.go("/api/desk"); assert.equal(desk.status, 200); assert.equal(desk.body.owner, false); assert.equal((await helper.go("/api/desk", { id: o.id, act: "deliver", text: "T-1" })).status, 200);
    const { team } = await ask({ do: "team" }), { did } = await ask({ do: "did" }); assert.deepEqual([team.length, team[1].email, team[1].done], [2, email, 1]); assert.ok(did.some((d) => d.who === email && d.order === o.id && d.action === "Delivered") && did.some((d) => d.who === "owner@example.com" && d.action === `Added ${email} to the team`));
    assert.equal((await main.ask({ do: "part", email })).status, 200); assert.equal((await helper.go("/api/desk")).status, 401, "out at once, though the link was good for hours"); assert.equal((await helper.go("/api/desk", { id: o.id, act: "refund" })).status, 401);
    assert.equal((await main.ask({ do: "part", email })).status, 409); assert.equal((await main.ask({ do: "part", email: "fixed@example.com" })).status, 409);
  });
  await t.test("a review can be taken down for a reason, and its stars still count", async () => {
    const by = browser(), o = await buy("review@example.com", "quarterly", { by }); await until(async () => (await o.see()).status === "preparing"); assert.equal((await main.go("/api/desk", { id: o.id, act: "deliver", text: "R-1" })).status, 200);
    const write = (stars, text) => by.go(`/api/order/${o.id}/review`, { token: o.token, stars, text, name: "" }), pub = async () => (await by.go(`/api/reviews?${key()}`)).body;
    assert.equal((await write(1, "Too slow for me")).status, 200); let d = await ask({ do: "reviews" }); assert.deepEqual([d.list.length, d.list[0].id, d.stars.at(-1)], [1, o.id, { stars: 1, n: 1 }]); assert.ok(!JSON.stringify(d).includes("review@example.com"));
    assert.equal((await main.ask({ do: "review", id: o.id, hide: "bad for us" })).status, 400, "being bad isn't a reason"); assert.equal((await main.ask({ do: "review", id: o.id, hide: "abuse" })).status, 200);
    assert.deepEqual([(await pub()).list.length, (await pub()).n, (await pub()).average], [0, 1, 1]); await write(1, "Still too slow"); assert.equal((await pub()).list.length, 0, "new words don't put it back"); assert.equal((await o.see()).review.hidden, "abuse");
    assert.equal((await main.ask({ do: "review", id: o.id, hide: null })).status, 200); assert.equal((await pub()).list[0].text, "Still too slow"); assert.ok((await ask({ do: "did" })).did.some((x) => x.order === o.id && x.action === "Took a review down: abuse"));
  });
  await t.test("saved replies and costs are kept for the main account", async () => {
    assert.deepEqual((await ask({ do: "kept" })).kept, {});
    const replies = [{ name: "Hello", text: "Hi {name}" }], costs = { USD: { monthly: 200, quarterly: null, yearly: 1500, percent: 2.9, fixed: 30 } };
    await ask({ do: "replies", replies }); await ask({ do: "costs", costs }); assert.deepEqual((await ask({ do: "kept" })).kept, { replies, costs });
  });
  await t.test("where buyers stop is counted without a name", async () => {
    const f = await ask({ do: "flow", days: 7 }); assert.ok(f.paid >= 5 || f.paid === 0); assert.ok(!/@example\.com/.test(JSON.stringify(f)));
  });
  await t.test("a practice shop says so, and never shows a made-up number", async () => {
    await start(PORT + 1, { VERCEL: "1", DATABASE_URL: "", DATA_DIR: await room("dash-practice") });
    const b = browser(`http://localhost:${PORT + 1}`); assert.equal((await b.go("/api/admin/login", { email: "owner@example.com", password: PASS })).status, 200);
    for (const a of ALL.filter((a) => ["todo", "look", "orders", "buyers", "renewals", "flow", "sold", "shelves", "team", "did", "reviews"].includes(a.do))) { const r = await b.ask(a); assert.deepEqual([r.status, r.body.practice], [200, true], a.do); assert.ok(!/[1-9]\d*\.\d\d/.test(r.text), a.do); }
    for (const a of [{ do: "stock", plan: "monthly", text: "X" }, { do: "join", email: "a@example.com" }]) assert.equal((await b.ask(a)).status, 409, "nothing is taken that would be lost");
    assert.equal((await b.ask({ do: "kept" })).body.kept.replies.length, 1, "replies are kept with the accounts, so they work there too");
    assert.ok([401, 403].includes((await browser(`http://localhost:${PORT + 1}`).ask({ do: "todo" })).status));
  });
  assert.ok(!/@example\.com|eyJ|C-1/.test(log), `no emails, passes or codes in the log: ${log.slice(0, 300)}`);
});
