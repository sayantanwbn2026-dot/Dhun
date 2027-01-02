// Crypto without a browser or a shop: what a wallet is asked to sign, and the payment company's half against a stand-in for it.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { build } from "vite";

const src = fileURLToPath(new URL("../src", import.meta.url));
const made = await build({ configFile: false, logLevel: "error", resolve: { alias: { "@": src } }, publicDir: false, ssr: { noExternal: true }, build: { ssr: fileURLToPath(new URL("./crypto-entry.ts", import.meta.url)), write: false, minify: false } });
const file = join(mkdtempSync(join(tmpdir(), "crypto-")), "m.mjs"); writeFileSync(file, (Array.isArray(made) ? made[0] : made).output[0].code);
const { coins, payment, payFrom, ipnSign, nowpayments, SHOP, sayPlain } = await import(pathToFileURL(file).href);
const A = "0x1111111111111111111111111111111111111111", B = "0x2222222222222222222222222222222222222222", usdc = coins.coinOf("usdc"), eth = coins.coinOf("eth");

test("amounts become the smallest unit exactly", () => {
  assert.equal(coins.units("24.99", 6), 24990000n); assert.equal(coins.units("0.008330123456789012", 18), 8330123456789012n); assert.equal(coins.units("3", 8), 300000000n);
  for (const bad of ["1e-7", "", "-1", "1.1234567", "1,5", "NaN"]) assert.throws(() => coins.units(bad, 6), bad);
});
test("links and QR codes", () => {
  assert.equal(coins.walletLink(coins.coinOf("btc"), "bc1qxy", "0.000277"), "bitcoin:bc1qxy?amount=0.000277");
  assert.equal(coins.walletLink(eth, A, "0.00833"), `ethereum:${A}@1?value=8330000000000000`);
  assert.equal(coins.walletLink(usdc, A, "24.99"), null); assert.equal(coins.qrText(usdc, A, "24.99"), A);
});
test("a wallet is asked for the right coin, amount and address", () => {
  const p = payment(usdc, A, B, "24.99");
  assert.equal(p.to, usdc.evm.token); assert.equal(p.value, "0x0"); assert.equal(p.data, `0xa9059cbb${"0".repeat(24)}${B.slice(2)}${(24990000).toString(16).padStart(64, "0")}`);
  assert.deepEqual(payment(eth, A, B, "1"), { from: A, to: B, value: "0xde0b6b3a7640000" });
  assert.throws(() => payment(usdc, A, "0x12", "1")); assert.throws(() => payment(coins.coinOf("usdt"), A, B, "1"));
});
test("a wallet on another network is moved first, and never pays from the wrong one", async () => {
  const wallet = (moves, no) => { const w = { at: "0x1", asked: [] }; w.name = "W"; w.ask = { request: async ({ method }) => { w.asked.push(method); if (method === "eth_requestAccounts") return [A]; if (method === "eth_chainId") return w.at; if (method === "wallet_switchEthereumChain") { if (moves) w.at = "0x2105"; return null; } if (no) throw no; return "0xhash"; } }; return w; };
  const good = wallet(true); assert.equal(await payFrom(good, usdc, B, "1"), "sent");
  const stuck = wallet(false); assert.equal(await payFrom(stuck, usdc, B, "1"), "failed"); assert.ok(!stuck.asked.includes("eth_sendTransaction"));
  assert.equal(await payFrom(wallet(true, { code: 4001 }), usdc, B, "1"), "closed");
  assert.equal(await payFrom(wallet(true, new Error("insufficient funds for gas")), usdc, B, "1"), "funds");
});

test("the payment company", async (t) => {
  let answer = {}, code = 201, asked;
  const s = createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { asked = { url: q.url, key: q.headers["x-api-key"], body: b && JSON.parse(b) }; r.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(answer)); }); });
  await new Promise((go) => s.listen(0, "127.0.0.1", go)); t.after(() => s.close());
  Object.assign(process.env, { NOWPAYMENTS_API_URL: `http://127.0.0.1:${s.address().port}`, NOWPAYMENTS_API_KEY: "k", NOWPAYMENTS_IPN_SECRET: "shh", SITE_URL: "https://shop.example" });
  const order = { publicId: "ABCDEFGHJK", amount: 2499, currency: "USD", email: "private@example.com" }, make = (coin = "usdc") => nowpayments.createPayment(order, "k1", { challenge: false, coin });
  const good = { payment_id: "5077125051", payment_status: "waiting", pay_address: B, pay_amount: 25.004821, price_amount: 24.99, price_currency: "usd", pay_currency: "usdcbase", order_id: order.publicId };

  await t.test("a payment", async () => {
    answer = good; const p = await make();
    assert.equal(p.paymentId, "np_5077125051"); assert.equal(p.chain.amount, "25.004821"); assert.equal(p.chain.address, B); assert.ok(p.chain.until > Date.now());
    assert.equal(asked.url, "/v1/payment"); assert.equal(asked.key, "k"); assert.equal(asked.body.price_amount, 24.99); assert.equal(asked.body.ipn_callback_url, "https://shop.example/api/webhooks/crypto");
    assert.ok(!JSON.stringify(asked.body).includes("private@"), "the buyer's email stays here");
  });
  await t.test("an answer that doesn't add up never reaches a buyer", async () => {
    for (const bad of [{ pay_address: "TXYZ" }, { pay_currency: "usdttrc20" }, { payin_extra_id: "77" }, { pay_amount: 0 }, { payment_id: "../x" }]) { answer = { ...good, ...bad }; await assert.rejects(make(), JSON.stringify(bad)); }
    code = 400; assert.equal(await make("btc"), null); code = 500; await assert.rejects(make()); code = 200;
  });
  const hook = (p, sig = ipnSign(p, "shh")) => nowpayments.verifyWebhook(new Request("https://shop.example/x", { method: "POST", body: JSON.stringify(p), headers: { "x-nowpayments-sig": sig } }));
  await t.test("only a signed message counts, whatever order its names are in", async () => {
    const p = { payment_status: "finished", fee: { b: 1, a: 2 }, ...good, actually_paid: 25.004821 }; p.payment_status = "finished";
    const by = createHmac("sha512", "shh").update(JSON.stringify(Object.fromEntries(Object.entries({ ...p, fee: { a: 2, b: 1 } }).sort(([a], [b]) => (a < b ? -1 : 1))))).digest("hex");
    const e = await hook(p, by); assert.equal(e.type, "succeeded"); assert.equal(e.amount, 2499); assert.equal(e.currency, "USD"); assert.equal(e.ref, order.publicId); assert.equal(e.label, "crypto, USDC");
    await assert.rejects(hook({ ...p, price_amount: 1 }, by)); await assert.rejects(hook(p, "")); await assert.rejects(hook(p, ipnSign(p, "other")));
  });
  await t.test("each status", async () => {
    for (const [status, type] of [["waiting", "noted"], ["confirming", "seen"], ["confirmed", "seen"], ["sending", "seen"], ["partially_paid", "short"], ["failed", "failed"], ["expired", "failed"], ["refunded", "refunded"]]) assert.equal((await hook({ ...good, payment_status: status, actually_paid: 10 })).type, type, status);
    await assert.rejects(hook({ ...good, payment_status: "new thing" }));
    assert.equal((await hook({ ...good, payment_status: "partially_paid", actually_paid: 10 })).got, "10");
    assert.ok((await hook({ ...good, payment_status: "finished", actually_paid: 12 })).amount < 1300, "half the money is never the whole price");
    answer = { ...good, payment_status: "finished", actually_paid: 25.004821 }; const s = await nowpayments.getStatus("np_5077125051"); assert.equal(s.state, "succeeded"); assert.equal(s.amount, 2499); assert.equal(asked.url, "/v1/payment/5077125051");
  });
});

test("no page promises cards while only crypto is open", () => {
  const was = { ...SHOP };
  try {
    assert.equal(sayPlain("By {ways}."), "By card or crypto.");
    SHOP.mode = "live"; SHOP.cryptoProvider = "live"; assert.equal(sayPlain("By {ways}."), "By crypto.");
    SHOP.provider = "live"; assert.equal(sayPlain("By {ways}."), "By card or crypto.");
    SHOP.crypto = false; assert.equal(sayPlain("By {ways}."), "By card.");
  } finally { Object.assign(SHOP, was); }
});
