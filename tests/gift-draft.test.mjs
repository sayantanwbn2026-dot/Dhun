// The card people write before buying. It lives in the browser, so anything could be in there.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { build } from "vite";

const src = fileURLToPath(new URL("../src", import.meta.url));
const { output } = [await build({ configFile: false, logLevel: "error", publicDir: false, build: { ssr: `${src}/lib/giftDraft.ts`, write: false } })].flat()[0];
const { dropGift, giftDraft, keepGift } = await import(`data:text/javascript;base64,${Buffer.from(output[0].code).toString("base64")}`);
const kept = new Map(); globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) };

test("a card is kept, offered on the order page only if it was bought as a gift, and gone once used", () => {
  const card = { to: "Asha", from: "Ravi", note: "Happy birthday" };
  keepGift(card); assert.deepEqual(giftDraft(), card); assert.equal(giftDraft(true), null);
  keepGift(card, true); assert.deepEqual(giftDraft(true), card);
  dropGift(); assert.equal(giftDraft(), null);
});
test("whatever is stored, the page never breaks", () => {
  for (const v of ["", "{", "null", "[]", "7", '{"at":"x","to":"A"}', JSON.stringify({ at: Date.now() - 40 * 86_400_000, to: "A" }), JSON.stringify({ at: Date.now(), to: {}, note: 5 })]) { kept.set("dhun-gift", v); assert.equal(giftDraft(), null, v); }
  kept.set("dhun-gift", JSON.stringify({ at: Date.now(), to: "a".repeat(500), note: "b".repeat(5000) })); const g = giftDraft(); assert.deepEqual([g.to.length, g.note.length, g.from], [40, 240, ""]);
  globalThis.localStorage = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } };
  assert.equal(giftDraft(), null); keepGift({ to: "A", from: "", note: "" }); dropGift();
});
