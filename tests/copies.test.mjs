// A practice shop on Vercel: two copies of the site that share no database, and a buyer whose questions reach either one.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { ip, key, sleep, someone } from "./lib.mjs";

const DIST = process.env.DIST_DIR ?? "dist", built = existsSync(join(DIST, "server/server.js")), A = 4700 + Math.floor(Math.random() * 90) * 2, B = A + 1;

test("a practice shop in two copies", { skip: built ? false : "run npm run build first" }, async (t) => {
  const TEST_SECRET = randomBytes(32).toString("hex"); let log = "";
  const copies = [A, B].map((port) => {
    const p = spawn(process.execPath, ["--input-type=module", "-e", `import { createServer } from "node:http"; const { default: handle } = await import("./server.mjs"); Object.assign(createServer(handle), { keepAliveTimeout: 60_000 }).listen(${port}, "127.0.0.1")`],
      { env: { ...process.env, VERCEL: "1", VERCEL_ENV: "", DIST_DIR: join(process.cwd(), DIST), SITE_URL: "", DATABASE_URL: "", APP_SECRET: "", TEST_SECRET, SUPABASE_URL: "http://127.0.0.1:9", IP_HEADER: "x-test-ip" }, stdio: ["ignore", "ignore", "pipe"] });
    p.stderr.on("data", (d) => (log += d));
    return p;
  });
  t.after(() => copies.forEach((p) => p.kill()));
  for (const [i, port] of [A, B].entries()) for (let n = 0; n < 80 && copies[i].exitCode === null; n++) { try { await fetch(`http://127.0.0.1:${port}/api/shop`); break; } catch { await sleep(150); } }

  /** What src/shop/api.ts does in the browser: keep the newest bag and send it along. */
  const tab = () => {
    const age = (b) => Number.parseInt(b ?? "0", 10) || 0, addr = ip(), me = { bag: null };
    me.go = async (port, path, body, bag = me.bag, more = {}) => {
      const r = await fetch(`http://127.0.0.1:${port}${path}`, { method: body ? "POST" : "GET", body: body && JSON.stringify(body), headers: { "content-type": "application/json", origin: `http://127.0.0.1:${port}`, "x-test-ip": addr, ...(bag ? { "x-practice": bag } : {}), ...more } });
      const got = r.headers.get("x-practice"); if (age(got) > age(me.bag)) me.bag = got;
      return { status: r.status, body: await r.json().catch(() => null), got };
    };
    me.buy = (port, o = {}) => me.go(port, "/api/checkout", { plan: "yearly", currency: "USD", email: someone(), key: key(), ...o });
    me.pay = (port, o, how = "success") => me.go(port, "/api/mock", { token: o.clientToken, how, label: "card 4242" });
    me.see = (port, o, bag) => me.go(port, `/api/order/${o.id}`, undefined, bag, { "x-order-key": o.token });
    return me;
  };

  await t.test("bought on one, paid on the other, and both know it", async () => {
    const me = tab(), { status, body: o } = await me.buy(A);
    assert.equal(status, 200, log); assert.equal(o.amount, 2499);
    assert.equal((await me.pay(B, o)).body.status, "succeeded");
    for (const at of [A, B, A]) { const r = await me.see(at, o); assert.deepEqual([r.status, r.body.status, r.body.total, "label" in r.body, JSON.stringify(r.body).includes("4242")], [200, "preparing", "$24.99", false, false]); }
    assert.equal((await me.see(A, o)).got, null, "an unchanged order is not sent again");
  });

  await t.test("declined on one, paid on the other with the same key", async () => {
    const me = tab(), mine = { key: key(), email: someone() }, { body: o } = await me.buy(A, mine);
    assert.deepEqual((await me.pay(B, o, "decline")).body, { status: "failed", reason: "declined" });
    assert.equal((await me.see(A, o)).body.status, "failed");
    const again = await me.buy(B, mine); assert.equal(again.body.id, o.id); assert.notEqual(again.body.clientToken, o.clientToken);
    assert.equal((await me.pay(A, again.body)).body.status, "succeeded");
    for (const at of [B, A]) assert.equal((await me.see(at, o)).body.status, "preparing");
    assert.equal((await me.buy(B, mine)).body.error, "paid", "a paid order is never paid twice");
  });

  await t.test("a gift made on one opens on the other, in the same tab", async () => {
    const me = tab(), { body: o } = await me.buy(A); await me.pay(A, o); const r = await me.go(B, `/api/order/${o.id}/gift`, { token: o.token, to: "Mira", from: "", note: "Hello" }); assert.equal(r.status, 200);
    const see = (port, who = me) => who.go(port, `/api/gift/${o.id}`, undefined, who.bag, { "x-order-key": r.body.gift.key }); for (const at of [A, B]) assert.equal((await see(at)).body.note, "Hello");
    assert.equal((await tab().go(A, `/api/gift/${o.id}`, undefined, undefined, { "x-order-key": o.token })).status, 404); assert.equal((await me.see(A, o)).body.canReview, false); assert.deepEqual((await me.go(A, "/api/reviews")).body, { practice: true, n: 0, average: 0, list: [] });
  });

  await t.test("a new address and a refund request travel too", async () => {
    const me = tab(), { body: o } = await me.buy(A), to = someone(); await me.pay(A, o);
    const fixed = await me.go(B, `/api/order/${o.id}/email`, { token: o.token, email: to, proof: "4242" }); assert.equal(fixed.status, 200);
    assert.equal((await me.see(A, o)).status, 404, "the link that went to the wrong address opens nothing now"); o.token = fixed.body.token;
    assert.equal((await me.see(A, o)).body.email, to);
    assert.equal((await me.go(A, `/api/order/${o.id}/refund`, { token: o.token, reason: "I changed my mind", note: "x".repeat(900) })).status, 200);
    assert.equal((await me.see(B, o)).body.refund, "requested");
    assert.ok(me.bag.length < 4000, "small enough for a header");
  });

  await t.test("an older bag can't undo what a copy already knows", async () => {
    const me = tab(), { body: o } = await me.buy(A), old = me.bag; await me.pay(B, o);
    const r = await me.see(B, o, old);
    assert.equal(r.body.status, "preparing"); assert.ok(r.got, "and the tab gets the newer one");
  });

  await t.test("a bag opens nothing without the order's own token, and a changed one is ignored", async () => {
    const me = tab(), { body: o } = await me.buy(A); await me.pay(A, o);
    assert.equal((await me.see(B, { ...o, token: "x".repeat(43) })).status, 404);
    const other = tab(), { body: p } = await other.buy(A), bad = other.bag.slice(0, -6) + (other.bag.endsWith("AAAAAA") ? "BBBBBB" : "AAAAAA");
    for (const bag of [bad, "1.nonsense", "nonsense", "9".repeat(3000), null]) assert.equal((await tab().see(B, p, bag)).status, 404, String(bag).slice(0, 20));
    assert.ok(!other.bag.includes("example.com") && !Buffer.from(other.bag.split(".")[1], "base64url").toString("latin1").includes("example.com"), "nobody can read it");
  });

  await t.test("too many tries are still stopped", async () => {
    const me = tab(), all = []; for (let i = 0; i < 12; i++) all.push((await me.buy(A)).status);
    assert.deepEqual([all.filter((s) => s === 200).length, all.filter((s) => s === 429).length], [10, 2]);
  });
  assert.equal(log.replace(/^\[content\].*$/gm, "").trim(), "", "nothing went wrong on the way");
});
