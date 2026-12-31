import assert from "node:assert/strict";
import test from "node:test";
import { BASE, buy, confirm, ip, key, look, mails, order, post, someone, until, webhook } from "./lib.mjs";

const STAFF = process.env.DESK_STAFF?.split(",")[0], CODE = `CODE-${key()}`;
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
      const two = await Promise.all([act(o.id, "deliver", CODE), act(o.id, "deliver", CODE)]);
      assert.deepEqual(two.map((r) => r.status).sort(), [200, 409], "whoever is second hears why");
      const v = await order(o);
      assert.equal(v.status, "delivered"); assert.equal(v.secret, CODE); assert.ok(v.endsAt);
      await until(() => mails(o.to).length >= 2);
      assert.ok(mails(o.to).every((m) => !m.includes(CODE)));
      const list = await (await fetch(`${BASE}/api/desk`, { headers: { cookie, "x-find": o.id } })).text();
      assert.ok(!list.includes(CODE));
      const other = await paid(), again = await act(other.id, "deliver", CODE); assert.equal(again.status, 409, "one code never goes to two buyers"); assert.equal((await order(other)).status, "preparing");
      const pair = await Promise.all([paid(), paid()]), both = await Promise.all(pair.map((p) => act(p.id, "deliver", `${CODE}-TWICE`)));
      assert.deepEqual(both.map((r) => r.status).sort(), [200, 409], "not even when both are sent at the same moment");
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
    t.test("a refund request that gets a no, with the reason, and can be asked again", async () => {
      const o = await paid(), ask = () => post(`/api/order/${o.id}/refund`, { token: o.token, reason: "It doesn't work", note: "" });
      await ask();
      assert.equal((await act(o.id, "decline", "")).status, 409);
      assert.equal((await act(o.id, "decline", "It was working when we looked.")).status, 200);
      assert.equal((await order(o)).refund, "declined"); assert.equal((await order(o)).status, "preparing");
      await until(() => mails(o.to).some((m) => m.includes("It was working when we looked.")));
      assert.equal((await act(o.id, "decline", "Again")).status, 409);
      await ask(); assert.equal((await order(o)).refund, "requested");
    }),
    t.test("only time that is left can be refunded in part", async () => {
      const o = await paid();
      assert.equal((await act(o.id, "part")).status, 409);
      assert.equal((await act(o.id, "deliver", `CODE-${key()}`)).status, 200); assert.equal((await act(o.id, "part")).status, 409, "nothing used yet, so it's a full refund");
      assert.equal((await order(o)).status, "delivered");
    }),
    t.test("lost links go to the buyer's own address, and the page never says who bought", async () => {
      const o = await paid(), nobody = someone(), a = await post("/api/find", { email: o.to.toUpperCase().replace("EXAMPLE.COM", "example.com") }), b = await post("/api/find", { email: nobody });
      assert.deepEqual([a.status, a.body, b.status, b.body], [200, { ok: true }, 200, { ok: true }]);
      const mail = await until(() => mails(o.to).concat(mails(o.to.toUpperCase().replace("EXAMPLE.COM", "example.com"))).find((m) => m.includes("Your orders at")));
      assert.ok(mail.includes(`/order/${o.id}#t=${o.token}`)); assert.equal(mails(nobody).length, 0);
      for (let i = 0; i < 4; i++) await post("/api/find", { email: o.to });
      const from = ip(); let last; for (let i = 0; i < 9; i++) last = await post("/api/find", { email: someone() }, { "x-client-ip": from });
      assert.equal(last.status, 429);
      assert.equal((await post("/api/find", { email: o.to }, { origin: "https://evil.example" })).status, 403);
    }),
    t.test("a held order waits for a person", async () => {
      const { body } = await buy();
      await webhook({ id: `evt_${body.id}`, type: "succeeded", paymentId: body.clientToken.split(".")[0], amount: 1, currency: "USD" });
      await until(async () => (await order(body)).held);
      assert.equal((await act(body.id, "deliver", "X")).status, 409);
      assert.equal((await act(body.id, "release")).status, 200);
      assert.equal((await order(body)).status, "preparing");
    }),
    t.test("a corrected address gets a new key, and the first email's link stops working", async () => {
      const o = await paid(), to = someone(), fix = (proof, token = o.token) => post(`/api/order/${o.id}/email`, { token, email: to, proof });
      assert.ok(!JSON.stringify(await order(o)).includes("4242"), "the page never says what the proof is");
      assert.equal((await fix("1111")).body.error, "proof"); const r = await fix("4242"); assert.equal(r.status, 200);
      assert.equal((await look(o)).status, 404); assert.equal((await look({ ...o, token: r.body.token })).status, 200);
      assert.equal((await fix("4242", r.body.token)).body.error, "used");
      await until(() => mails(to).some((m) => m.includes(`/order/${o.id}#t=${r.body.token}`)));
      const p = await paid(); for (let i = 0; i < 5; i++) await post(`/api/order/${p.id}/email`, { token: p.token, email: to, proof: `000${i}` });
      assert.equal((await post(`/api/order/${p.id}/email`, { token: p.token, email: to, proof: "4242" })).body.error, "busy", "five guesses a day");
    }),
    t.test("a review: only from a buyer whose plan arrived, one each, and it can be changed or removed", async () => {
      const o = await paid(), say = (r, token = o.token) => post(`/api/order/${o.id}/review`, { token, stars: 4, text: "", name: "", ...r }), all = async () => (await fetch(`${BASE}/api/reviews?${key()}`)).json(), text = `Came the same day ${key().replace(/[^a-z]/g, "")}`;
      assert.equal((await order(o)).canReview, false); assert.equal((await say({ text })).status, 409, "nothing has arrived yet");
      assert.equal((await act(o.id, "deliver", `${CODE}-R`)).status, 200); assert.equal((await order(o)).canReview, true);
      assert.equal((await say({ text }, "wrong")).status, 404); for (const stars of [0, 6, 4.5, "5"]) assert.equal((await say({ stars })).status, 400);
      for (const bad of ["Call +44 7700 900123", "me@example.com", "see https://x.example", "go to cheap-plans.shop", `my code was ${CODE}-R`, "SPT-99XK-22"]) assert.equal((await say({ text: bad })).body.error, "private", bad);
      const r = await say({ stars: 2, text: `  ${text}\n\n<b>x</b> `, name: " Ana " }); assert.equal(r.status, 200); assert.deepEqual(r.body.review, { stars: 2, text: `${text} <b>x</b>`, name: "Ana", hidden: null });
      const seen = (await all()).list.find((x) => x.text.startsWith(text)); assert.deepEqual([seen.stars, seen.name, seen.plan], [2, "Ana", "yearly"], "a bad one shows like any other"); assert.deepEqual(Object.keys(seen).sort(), ["at", "name", "plan", "stars", "text"], "nothing that points to the order");
      await say({ stars: 5, text }); assert.equal((await all()).list.filter((x) => x.text.startsWith(text)).length, 1, "one for each order");
      assert.equal((await post(`/api/order/${o.id}/unreview`, { token: o.token })).body.review, null); assert.ok(!(await all()).list.some((x) => x.text.startsWith(text)));
    }),
    t.test("a gift link shows the note and the code, and nothing about the buyer", async () => {
      const o = await paid(), gift = (g, token = o.token) => post(`/api/order/${o.id}/gift`, { token, to: "Mira", from: "Leo", note: "Happy birthday", ...g }), open = (k, id = o.id) => fetch(`${BASE}/api/gift/${id}`, { headers: { "x-order-key": k } });
      assert.equal((await gift({}, "wrong")).status, 404); assert.equal((await gift({ note: "read https://x.example" })).body.error, "private"); const one = (await gift()).body.gift; assert.equal(one.to, "Mira");
      let g = await (await open(one.key)).json(); assert.deepEqual([g.is, g.secret, g.note], ["soon", null, "Happy birthday"]);
      await act(o.id, "deliver", `${CODE}-G`); const text = await (await open(one.key)).text(); g = JSON.parse(text); assert.deepEqual([g.is, g.secret, g.by], ["ready", `${CODE}-G`, "code"]);
      for (const no of [o.to, "24.99", "2499", "4242", o.token]) assert.ok(!text.includes(no), no);
      assert.equal((await open(o.token)).status, 404, "the buyer's key isn't the gift's"); assert.equal((await look({ id: o.id, token: one.key })).status, 404, "and the gift's key opens no order"); assert.equal((await post(`/api/order/${o.id}/refund`, { token: one.key, reason: "It hasn't arrived", note: "" })).status, 404);
      assert.equal((await gift({ note: "New words" })).body.gift.key, one.key, "changing the note keeps the link");
      assert.equal((await post(`/api/order/${o.id}/ungift`, { token: o.token })).body.gift, null); assert.equal((await open(one.key)).status, 404); const two = (await gift()).body.gift; assert.notEqual(two.key, one.key); assert.equal((await open(one.key)).status, 404, "a stopped link stays stopped");
      await act(o.id, "refund"); g = await until(async () => { const v = await (await open(two.key)).json(); return v.is === "off" && v; }); assert.equal(g.secret, null);
    }),
    t.test("strangers can't act", async () => {
      const o = await paid();
      assert.equal((await post("/api/desk", { id: o.id, act: "refund" })).status, 401);
      assert.equal((await post("/api/desk", { id: o.id, act: "refund" }, { cookie: "desk=abc.def" })).status, 401);
      assert.equal((await post(`/api/order/${o.id}/refund`, { token: "wrong", reason: "It hasn't arrived", note: "" })).status, 404);
    }),
  ]);
});
