// What the site's content may look like: whatever is saved, a page always gets something it can draw.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { schema } from "../scripts/schema.mjs";

const { COUNTRY_FIELDS, DOCS, FIXED, KINDS, LOOK_FIELDS, MOST_BLOCKS, PAGE_FIELDS, SHOP_FIELDS, SITE_FIELDS, TAKEN, VALUES, VALUE_NAMES, blank, cleanDoc, same, startOf } = await schema();
const block = (id, type, v = {}, more = {}) => ({ id, type, on: true, look: {}, v, ...more });
const page = (blocks, more = {}) => cleanDoc("page:x", { name: "X", blocks, ...more });
const link = (to) => page([block("a", "action", { buttons: [{ label: "Go", to, style: "solid" }] })]).blocks[0].v.buttons[0].to;

test("the site as it ships passes its own rules unchanged", () => {
  for (const id of [...DOCS, ...FIXED.map((f) => `page:${f}`)]) assert.ok(same(cleanDoc(id, startOf(id)), startOf(id)), id);
});
test("so does every row that filled the database", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261225090100_cms_seed.sql", import.meta.url), "utf8"), rows = [...sql.matchAll(/\('([a-z:-]+)', \$seed\$(.*?)\$seed\$\)/gs)];
  assert.equal(rows.length, 9);
  for (const [, id, body] of rows) { const b = JSON.parse(body), now = cleanDoc(id, b); if (id === "site") { assert.deepEqual([now.chat, now.player, now.foot.rise, now.tune, now.search], [true, true, true, true, true], "newer than that file, and on until they are switched off"); assert.deepEqual(now.notice, { on: false, text: "", to: "" }, "no news until the owner writes some"); delete now.notice; delete now.chat; delete now.player; delete now.tune; delete now.search; delete now.foot.rise; } if (id === "shop") { assert.equal(now.crypto, true, "newer as well"); delete now.crypto; } if (id === "page:side-b") { assert.equal(now.blocks[0].v.desk, true, "newer than that file too"); now.blocks[0].v = {}; } for (const x of now.blocks ?? []) if (x.type === "plans") { assert.equal(x.v.near, "about {here}", "and this line"); delete x.v.near; } assert.ok(same(now, b), id); }
  assert.ok(!/@(?!example\.com)[a-z0-9-]+\.[a-z]/i.test(sql), "no email address in it");
});
test("every kind of section starts out right, and so does every look", () => {
  for (const [type, k] of Object.entries(KINDS)) if (!k.built) { const v = k.make(), got = page([block("a", type, v)]).blocks[0]; assert.ok(got && same(got.v, v), type); assert.deepEqual(Object.keys(got.look), Object.keys(LOOK_FIELDS)); }
});
test("every value a sentence can fill in has a plain name, and the site only uses values its sections know", () => {
  const look = (fields, v, where) => {
    for (const [key, f] of Object.entries(fields)) {
      const at = `${where}.${key}`, x = v?.[key];
      for (const name of f.fill ?? []) assert.ok(VALUE_NAMES[name], `${at} offers {${name}}, which has no name in the editor`);
      if (f.t === "list") (Array.isArray(x) ? x : [{}]).forEach((row, i) => look(f.of, row, `${at}.${i}`));
      else if (f.t === "group") look(f.of, x, at);
      else if (typeof x === "string") for (const [, name] of x.matchAll(/\{(\w+)\}/g)) assert.ok(VALUES.includes(name) || f.fill?.includes(name), `${at} says {${name}}, and nothing fills that in`);
    }
  };
  for (const n of FIXED) { const p = startOf(`page:${n}`); look(PAGE_FIELDS, p, n); for (const b of p.blocks) look(KINDS[b.type].fields, b.v, `${n}.${b.id}`); }
  for (const [id, fields] of [["site", SITE_FIELDS], ["shop", SHOP_FIELDS], ["countries", COUNTRY_FIELDS]]) look(fields, startOf(id), id);
  for (const [type, k] of Object.entries(KINDS)) look(k.fields, k.built ? undefined : k.make(), type);
});
test("the site as it ships never claims to be Spotify's own, and never hurries anyone", () => {
  const all = [...DOCS, ...FIXED.map((f) => `page:${f}`)].map((id) => JSON.stringify(startOf(id))).join("\n");
  assert.ok(!/\b(official(ly)?|authori[sz]ed|partners?|hurry|only \d+ left|limited time|100% secure|cheapest|lowest price)\b/i.test(all));
});
test("there is nothing outside the parts the site has", () => {
  for (const id of ["users", "", "page:", "page:../desk", "page:A", "page:-a", "constructor", "__proto__", `page:${"a".repeat(61)}`]) assert.equal(cleanDoc(id, {}), null, id);
  for (const name of ["admin", "dashboard", "api", "checkout", "sign-in", "preview", "media", "home"]) assert.ok(TAKEN.includes(name), name);
});
test("anything of the wrong kind falls back to what was there", () => {
  for (const junk of [null, 7, "x", [], [1, 2], { blocks: "x" }, { blocks: [null, 1, "x", {}, { type: "text" }, { id: "a" }] }, { colours: 5, text: "big" }, { plans: {} }, { rows: [1] }, { said: [] }, JSON.parse('{"__proto__":{"brand":"x"},"constructor":1}')])
    for (const id of [...DOCS, "page:home", "page:side-b", "page:x"]) { const once = cleanDoc(id, junk); assert.ok(once && typeof once === "object", id); assert.ok(same(cleanDoc(id, once), once), `${id} settles at once`); }
  assert.equal({}.brand, undefined);
  assert.deepEqual(Object.keys(cleanDoc("shop", { brand: "New", extra: 1, plans: startOf("shop").plans })).sort(), Object.keys(startOf("shop")).sort());
});
test("links go to pages, the web, email or phone, and nowhere else", () => {
  for (const to of ["/premium", "/#plans", "https://example.com/a?b=1", "mailto:a@example.com", "tel:+91 98765"]) assert.equal(link(to), to);
  for (const to of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", " javascript:alert(1)", "data:text/html,x", "//evil.example", "http://example.com", "vbscript:x", "/a b", "\tjavascript:x", 5, null]) assert.equal(link(to), "", String(to));
  const s = cleanDoc("shop", { ...startOf("shop"), support: { channel: "Us", href: "javascript:alert(1)", replyTime: "soon" }, links: { terms: "//evil.example", refunds: "data:x", privacy: "/privacy" } });
  assert.deepEqual([s.support.href, s.links.terms, s.links.refunds, s.links.privacy], [null, null, null, "/privacy"]);
});
test("pictures are names of files here, and colours are colours", () => {
  const pic = (picture) => page([block("a", "picture", { picture })]).blocks[0].v.picture, ink = (v) => cleanDoc("design", { colours: { ink: v } }).colours.ink, was = startOf("design").colours.ink;
  assert.equal(pic("sunset-ab12_1600x900.webp"), "sunset-ab12_1600x900.webp");
  for (const p of ["../secret_1x1.png", "a_1x1.svg", "https://example.com/a_1x1.png", "a.png", "a_1x1.png?x", "A_1x1.png"]) assert.equal(pic(p), "", p);
  assert.equal(ink("#ABCDEF"), "#abcdef");
  for (const c of ["red", "#fff", "#12345g", "#0d0d0f;}body{display:none", "url(https://example.com)", 5]) assert.equal(ink(c), was, String(c));
});
test("a page keeps its sections in order, each once, and not too many", () => {
  const p = page([block("a", "text"), block("a", "text"), block("B!", "text"), block("c", "nothing"), block("d", "text", {}, { on: false }), block("e", "studio"), block("f", "text", {}, { look: { anchor: "one" } }), block("g", "text", {}, { look: { anchor: "one" } })]);
  assert.deepEqual(p.blocks.map((b) => [b.id, b.on, b.look.anchor]), [["a", true, ""], ["d", false, ""], ["f", true, "one"], ["g", true, ""]]);
  assert.equal(page(Array.from({ length: 200 }, (_, i) => block(`b${i}`, "text"))).blocks.length, MOST_BLOCKS);
  assert.deepEqual(cleanDoc("page:side-b", { blocks: [] }).blocks, startOf("page:side-b").blocks, "the music maker can't be lost");
});
test("words are cut to size and lose what can't be seen", () => {
  const v = page([block("a", "text", { title: `One${String.fromCharCode(0, 7, 27)}two`, text: `a\r\nb\u2028c${"x".repeat(20_000)}` })]).blocks[0].v;
  assert.equal(v.title, "Onetwo"); assert.ok(v.text.startsWith("a\nbc") && v.text.length === 12_000);
  assert.deepEqual(cleanDoc("words", { said: { "Pay now": "Buy", Same: "Same", Empty: "  ", Odd: 5, ["x".repeat(700)]: "y" } }), { said: { "Pay now": "Buy" } });
});
test("prices stay whole and the three plans stay three", () => {
  const start = startOf("shop"), price = (USD) => cleanDoc("shop", { ...start, plans: start.plans.map((p, i) => (i ? p : { ...p, price: { ...p.price, USD } })) }).plans[0].price.USD, was = start.plans[0].price.USD;
  assert.equal(price(1999), 1999); assert.equal(price(null), null);
  for (const x of [0, -5, 19.99, "1999", Infinity, NaN, 1e9]) assert.equal(price(x), was, String(x));
  const p = cleanDoc("shop", { ...start, plans: [{ id: "free", months: 99, label: "Mine" }, {}, {}, { id: "x" }] }).plans;
  assert.deepEqual(p.map((x) => [x.id, x.months]), start.plans.map((x) => [x.id, x.months])); assert.equal(p[0].label, "Mine");
});
test("countries without a full code, a name and a price are left out", () => {
  const start = startOf("countries"), row = (code, name = "Somewhere", currency = "EUR", monthly = 5) => ({ code, name, currency, monthly }), got = (rows) => cleanDoc("countries", { ...start, rows }).rows.map((r) => r.code);
  assert.deepEqual(got([row("is"), row("X"), row("DE", " "), row("FR", "France", "EUR", 0.01), row("IS"), row("ES")]), ["IS", "ES"]);
  assert.equal(got([]).length, start.rows.length, "an emptied list falls back");
  assert.ok(cleanDoc("countries", { ...start, rates: [] }).rates.some((r) => r.currency === "INR"), "India's own rate is always there");
  assert.deepEqual(blank(LOOK_FIELDS).back, "none");
});
