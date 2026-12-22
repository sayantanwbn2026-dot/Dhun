import assert from "node:assert/strict";
import test from "node:test";
import { BASE, buy, confirm, mails, order, post, someone, until, webhook } from "./lib.mjs";

const STAFF = process.env.DESK_STAFF?.split(",")[0];
test("desk", { skip: STAFF ? false : "Set DESK_STAFF for the server and for this test" }, async (t) => {
  let cookie = "";
  await t.test("only a listed address gets a link, and it works once", async () => {
    const other = someone();
    assert.equal((await post("/api/desk/login", { email: other })).status, 200);
    const before = mails(STAFF).length;
    assert.equal((await post("/api/desk/login", { email: STAFF })).status, 200);
    await until(() => mails(STAFF).length > before);
    assert.equal(mails(other).length, 0);
    const link = /#enter=(\S+)/.exec(mails(STAFF).at(-1))[1];
    const one = await post("/api/desk/login", { link });
    assert.equal(one.status, 200); cookie = one.headers.get("set-cookie");
    assert.match(cookie, /HttpOnly; SameSite=Strict/);
    assert.equal((await post("/api/desk/login", { link })).status, 401);
    assert.equal((await post("/api/desk/login", { link: `${link}x` })).status, 401);
  });
  const act = (id, act, text) => post("/api/desk", { id, act, text }, { cookie });
  const paid = async () => { const to = someone(), { body } = await buy({ email: to }); await confirm(body); await until(async () => (await order(body)).status === "preparing"); return { ...body, to }; };
  await Promise.all([
    t.test("deliver once, and only the buyer's page shows the code", async () => {
      const o = await paid();
      assert.equal((await act(o.id, "deliver", "")).status, 409);
      const two = await Promise.all([act(o.id, "deliver", "TEST-CODE-123"), act(o.id, "deliver", "TEST-CODE-123")]);
      assert.equal(two.filter((r) => r.status === 200).length, 1);
      const v = await order(o);
      assert.equal(v.status, "delivered"); assert.equal(v.secret, "TEST-CODE-123"); assert.ok(v.endsAt);
      await until(() => mails(o.to).length >= 2);
      assert.ok(mails(o.to).every((m) => !m.includes("TEST-CODE-123")));
      const list = await (await fetch(`${BASE}/api/desk?find=${o.id}`, { headers: { cookie } })).text();
      assert.ok(!list.includes("TEST-CODE-123"));
    }),
    t.test("a refund request, then the refund, once", async () => {
      const o = await paid();
      assert.equal((await post(`/api/order/${o.id}/refund`, { token: o.token, reason: "I changed my mind", note: "" })).status, 200);
      assert.equal((await order(o)).refund, "requested");
      await Promise.all([act(o.id, "refund"), act(o.id, "refund")]);
      const v = await until(async () => { const v = await order(o); return v.status === "refunded" && v; });
      assert.equal(v.secret, null);
      await until(() => mails(o.to).some((m) => m.includes("refunded $24.99")));
      assert.equal(mails(o.to).filter((m) => m.includes("refunded $24.99")).length, 1);
      assert.equal((await act(o.id, "deliver", "X")).status, 409);
    }),
    t.test("a held order waits for a person", async () => {
      const { body } = await buy();
      await webhook({ id: `evt_${body.id}`, type: "succeeded", paymentId: body.clientToken.split(".")[0], amount: 1, currency: "USD" });
      await until(async () => (await order(body)).held);
      assert.equal((await act(body.id, "deliver", "X")).status, 409);
      assert.equal((await act(body.id, "release")).status, 200);
      assert.equal((await order(body)).status, "preparing");
    }),
    t.test("strangers can't act", async () => {
      const o = await paid();
      assert.equal((await post("/api/desk", { id: o.id, act: "refund" })).status, 401);
      assert.equal((await post("/api/desk", { id: o.id, act: "refund" }, { cookie: "desk=abc.def" })).status, 401);
      assert.equal((await post(`/api/order/${o.id}/refund`, { token: "wrong", reason: "It hasn't arrived", note: "" })).status, 404);
    }),
  ]);
});
