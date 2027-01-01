import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { build } from "vite";
import { schema } from "../scripts/schema.mjs";

const src = fileURLToPath(new URL("../src", import.meta.url));
const { output } = [await build({ configFile: false, logLevel: "error", publicDir: false, resolve: { alias: { "@": src } }, build: { ssr: `${src}/lib/answers.ts`, write: false } })].flat()[0];
const { find, gather, like } = await import(`data:text/javascript;base64,${Buffer.from(output[0].code).toString("base64")}`);
const { FIXED, startOf } = await schema(), all = gather(Object.fromEntries(FIXED.map((n) => [n, startOf(`page:${n}`)])), (t) => t);

test("people find the answer in their own words", () => {
  const first = (t) => find(all, t).map((h) => `${h.to} ${h.q}`).join("\n");
  for (const [asked, has] of [["can I get my money back", "/refunds"], ["Will I be charged again?", "charged again"], ["banned", "allowed by Spotify"], ["gift for a friend", "Send it as a gift"], ["downloads on a plane", "Play without a signal"], ["bitrate", "best sound"], ["PASSWORD", "assword"], ["  présent ", "gift"]]) assert.ok(first(asked).includes(has), `${asked}:\n${first(asked)}`);
});
test("nothing to find, nothing breaks", () => {
  for (const t of ["", "   ", "the a of", "xyzzy", "(((", "\\", "a".repeat(5000), "$&"]) assert.deepEqual(find(all, t), [], t.slice(0, 20));
  assert.ok(find(all, "spotify").length <= 6); assert.ok(all.length > 30); assert.ok(all.every((h) => /^\/[a-z-]+(#[a-z-]+)?$/.test(h.to)));
});
test("the search finds pages by their name first, then by what they say", () => {
  const pages = FIXED.map((n) => { const p = startOf(`page:${n}`); return { n, name: p.name, text: p.text }; }), got = (t) => like(pages, t, (p) => [p.name, p.text]).map((p) => p.n);
  assert.equal(got("refund")[0], "refunds"); assert.equal(got("gift")[0], "gift"); assert.equal(got("prices by country")[0], "prices"); assert.ok(got("send a gift").includes("gift"));
  for (const t of ["", "the", "xyzzy", "refund xyzzy", "\\", "((("]) assert.deepEqual(got(t), [], t);
});
