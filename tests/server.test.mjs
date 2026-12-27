import assert from "node:assert/strict";
import test from "node:test";
import { BASE, buy, confirm, ip, key, mails, order, post, sleep, someone, until, webhook } from "./lib.mjs";

const payment = (o) => o.clientToken.split(".")[0];
const event = (o, type, more = {}) => ({ id: `evt_${key()}`, type, paymentId: payment(o), amount: 2499, currency: "USD", ...more });
const opts = { concurrency: 6 };

test("money", opts, async (t) => {
  await Promise.all([
    t.test("pressing pay five times makes one order and one payment", async () => {
      const same = { key: key(), email: someone() }, all = await Promise.all(Array.from({ length: 5 }, () => buy(same)));
      assert.equal(new Set(all.map((r) => r.body.id)).size, 1);
      assert.equal(new Set(all.map((r) => r.body.clientToken)).size, 1);
      const paid = await Promise.all(Array.from({ length: 5 }, () => confirm(all[0].body)));
      assert.ok(paid.every((r) => r.body.status === "succeeded"));
      await until(async () => (await order(all[0].body)).status === "paid" || (await order(all[0].body)).status === "preparing");
      await until(() => mails(same.email).length); await sleep(600);
      assert.equal(mails(same.email).length, 1);
    }),
    t.test("a price sent by the browser is ignored", async () => {
      const { body, headers } = await buy({ price: 1, amount: 1 });
      assert.equal(body.amount, 2499);
      assert.equal(headers.get("x-practice"), null, "a shop with a database keeps its own orders");
      assert.equal((await order(body)).total, "$24.99");
    }),
    t.test("the same webhook three times, and events in the wrong order", async () => {
      const to = someone(), { body } = await buy({ email: to }), good = event(body, "succeeded");
      const back = event(body, "refunded");
      assert.equal((await webhook(back)).status, 200); await sleep(200);
      assert.equal((await order(body)).status, "pending");
      for (let i = 0; i < 3; i++) await webhook(good);
      await webhook(event(body, "failed"));
      const o = await until(async () => { const o = await order(body); return o.status === "refunded" && o; });
      assert.ok(o.paidAt);
      await until(() => mails(to).length >= 2); await sleep(500);
      assert.equal(mails(to).filter((m) => m.includes("receipt")).length, 1);
    }),
    t.test("a payment of the wrong amount is held", async () => {
      const { body } = await buy();
      await webhook(event(body, "succeeded", { amount: 100 }));
      const o = await until(async () => { const o = await order(body); return o.status === "paid" && o; });
      assert.equal(o.held, true);
    }),
    t.test("an unsigned or altered webhook does nothing", async () => {
      const { body } = await buy();
      assert.equal((await post("/api/webhooks/payment", event(body, "succeeded"))).status, 400);
      assert.equal((await post("/api/webhooks/payment", event(body, "succeeded"), { "x-signature": `${Date.now()}.nope` })).status, 400);
      assert.equal((await order(body)).status, "pending");
    }),
    t.test("a decline keeps the order, and the next try succeeds", async () => {
      const same = { key: key(), email: someone() }, one = (await buy(same)).body;
      assert.deepEqual((await confirm(one, "decline")).body, { status: "failed", reason: "declined" });
      await until(async () => (await order(one)).status === "failed");
      const two = (await buy(same)).body;
      assert.equal(two.id, one.id); assert.notEqual(two.clientToken, one.clientToken);
      await confirm(two);
      await until(async () => (await order(two)).paidAt);
      assert.equal((await buy(same)).body.error, "paid");
    }),
    t.test("changing the plan before paying closes the first payment", async () => {
      const same = { key: key(), email: someone() }, one = (await buy(same)).body, two = (await buy({ ...same, plan: "monthly" })).body;
      assert.equal(two.id, one.id); assert.equal(two.amount, 349);
      assert.equal((await confirm(one)).body.status, "failed");
      assert.equal((await confirm(two)).body.status, "succeeded");
    }),
    t.test("a lost answer still ends as paid", async () => {
      const { body } = await buy();
      assert.equal((await confirm(body, "lost")).status, 504);
      await until(async () => (await order(body)).paidAt, 9000);
    }),
    t.test("three declines make the bank check compulsory", async () => {
      const same = { key: key(), email: someone() };
      for (let i = 0; i < 3; i++) { const o = (await buy(same)).body; await confirm(o, "decline"); await until(async () => (await order(o)).status === "failed"); }
      const o = (await buy(same)).body;
      assert.equal((await confirm(o)).body.status, "bank");
      assert.equal((await confirm(o, "success", { bank: "ok" })).body.status, "succeeded");
    }),
    t.test("crypto: seen, then paid, and the same address for every press", async () => {
      const same = { key: key(), email: someone(), coin: "usdc" }, all = await Promise.all(Array.from({ length: 3 }, () => buy(same))), one = all.find((r) => r.body.ok).body;
      assert.equal(one.chain.amount, "24.99"); assert.equal(one.chain.address, "", "a practice shop has no address to send to"); assert.ok(one.chain.left > 1_000_000);
      for (const r of all) if (r.body.ok) assert.equal(r.body.chain.sample, one.chain.sample);
      const net = (step, chain = one.chain) => post("/api/mock", { token: chain.sample, step, coin: "usdc" });
      assert.equal((await net("seen")).status, 200); await until(async () => (await order(one)).chain?.state === "seen");
      assert.equal((await buy(same)).body.error, undefined, "asking again shows the same payment"); assert.equal((await buy({ ...same, coin: undefined })).body.error, "checking", "money on its way can't be paid twice by card");
      await net("done"); const o = await until(async () => { const o = await order(one); return o.paidAt && o; });
      assert.equal(o.coin, "usdc"); assert.equal(o.chain, null); assert.equal((await net("done")).status, 409); assert.equal((await buy({ ...same, email: someone() })).body.error, "paid");
      await until(() => mails(same.email).length); assert.ok(!mails(same.email)[0].includes("bank"));
      const back = (to) => post(`/api/order/${one.id}/refund`, { token: one.token, reason: "I changed my mind", note: "hi", to });
      assert.equal((await back("")).body.error, "address"); assert.equal((await back("TXYZ")).status, 400); assert.equal((await back("0x1111111111111111111111111111111111111111")).status, 200);
    }),
    t.test("crypto: too little waits for a person, and the rest still completes it", async () => {
      const { body } = await buy({ coin: "btc" }), net = (step) => post("/api/mock", { token: body.chain.sample, step, coin: "btc" });
      await net("short"); const o = await until(async () => { const o = await order(body); return o.chain?.state === "short" && o; });
      assert.equal(o.status, "pending"); assert.equal(o.held, true); assert.ok(Number(o.chain.got) > 0 && Number(o.chain.got) < Number(o.chain.amount));
      await net("done"); const done = await until(async () => { const o = await order(body); return o.paidAt && o; }); assert.equal(done.held, false);
    }),
    t.test("crypto: another coin, a card instead, and money sent to the first address", async () => {
      const same = { key: key(), email: someone() }, one = (await buy({ ...same, coin: "usdc" })).body, two = (await buy({ ...same, coin: "eth" })).body;
      assert.equal(two.id, one.id); assert.notEqual(two.chain.sample, one.chain.sample); assert.equal(two.chain.coin, "eth");
      const card = (await buy(same)).body; assert.equal(card.id, one.id); assert.equal(card.chain, undefined);
      // The company reports the first payment, long after the buyer moved on. The order's own number finds it.
      await post("/api/webhooks/crypto", { id: "x", type: "succeeded" }).then((r) => assert.equal(r.status, 400, "unsigned"));
      await webhook({ id: `evt_${key()}`, type: "succeeded", paymentId: one.chain.sample.split(".")[0], ref: one.id, amount: 2499, currency: "USD", label: "crypto, USDC" });
      const o = await until(async () => { const o = await order(one); return o.paidAt && o; }); assert.equal(o.coin, "usdc"); assert.equal(o.held, false);
      await webhook({ id: `evt_${key()}`, type: "succeeded", paymentId: two.chain.sample.split(".")[0], ref: one.id, amount: 2499, currency: "USD", label: "crypto, Ethereum" });
      await until(async () => (await order(one)).held);
      assert.equal((await buy({ coin: "doge" })).status, 400); assert.equal((await post("/api/mock", { token: "cx_a.b", step: "done", coin: "usdc" })).status, 400);
    }),
    t.test("limits, origins, shapes and tokens", async () => {
      const me = ip(), to = someone();
      const byMail = []; for (let i = 0; i < 6; i++) byMail.push((await buy({ email: to })).status);
      assert.deepEqual(byMail, [200, 200, 200, 200, 200, 429]);
      const byIp = []; for (let i = 0; i < 11; i++) byIp.push((await post("/api/checkout", { plan: "monthly", currency: "USD", email: someone(), key: key() }, { "x-client-ip": me })).status);
      assert.equal(byIp.filter((s) => s === 200).length, 10); assert.equal(byIp[10], 429);
      assert.equal((await post("/api/checkout", {}, { origin: "https://elsewhere.example" })).status, 403);
      assert.equal((await buy({ plan: "forever" })).status, 400);
      assert.equal((await buy({ currency: "EUR" })).status, 400);
      const { body } = await buy();
      assert.equal((await fetch(`${BASE}/api/order/${body.id}`)).status, 404);
      assert.equal((await fetch(`${BASE}/api/order/${body.id}`, { headers: { "x-order-key": "wrong" } })).status, 404);
      assert.equal((await fetch(`${BASE}/api/desk`)).status, 401);
    }),
    t.test("a wrong email can be corrected once, by whoever paid", async () => {
      const { body } = await buy(); await confirm(body); await until(async () => (await order(body)).paidAt);
      const to = someone(), fix = (proof) => post(`/api/order/${body.id}/email`, { token: body.token, email: to, proof });
      assert.equal((await fix("1111")).body.error, "proof");
      const done = (await fix("4242")).body; assert.equal(done.email, to); assert.notEqual(done.token, body.token);
      assert.equal((await fix("4242")).status, 404, "the old link is dead"); body.token = done.token;
      assert.equal((await fix("4242")).body.error, "used");
      await until(() => mails(to).length);
    }),
  ]);
});

test("whoever sends too much hears that it is too much", async () => {
  const all = await Promise.all(Array.from({ length: 12 }, () => fetch(`${BASE}/api/chat`, { method: "POST", headers: { origin: BASE, "content-type": "application/json", "x-client-ip": ip() }, body: Buffer.alloc(5_000_000, 97) }).then((r) => r.status, () => "lost")));
  assert.deepEqual(all, Array(12).fill(413));
});
