// The pages of a running site: every link in the menu and the footer opens a page of its own.
import assert from "node:assert/strict";
import test from "node:test";
import { schema } from "../scripts/schema.mjs";
import { unusedPart } from "../src/shop/unused.ts";
import { BASE } from "./lib.mjs";

const { FIXED, startOf } = await schema(), path = (n) => (n === "home" ? "/" : `/${n}`);
test("pages", { skip: process.env.BASE ? false : "Set BASE to a running site" }, async (t) => {
  const got = new Map(await Promise.all(FIXED.map(async (n) => { const r = await fetch(BASE + path(n)); return [n, { status: r.status, html: await r.text() }]; })));
  await t.test("each answers, with one heading and a title of its own", () => {
    const titles = new Set();
    for (const [n, { status, html }] of got) {
      assert.equal(status, 200, n); assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1, `${n} needs one main heading`);
      titles.add(/<title>([^<]*)/.exec(html)[1]);
    }
    assert.equal(titles.size, FIXED.length);
  });
  await t.test("the studio, the guitar and the tuner may ask for the microphone, and no other page may", async () => {
    for (const u of [...FIXED.map(path), "/studio", "/guitar", "/tuner", "/splitter", "/checkout", "/sign-in", "/admin", "/dashboard"]) { const rule = (await fetch(BASE + u)).headers.get("permissions-policy"); assert.match(rule, ["/studio", "/guitar", "/tuner"].includes(u) ? /microphone=\(self\)/ : /microphone=\(\)/, u); assert.match(rule, /camera=\(\), geolocation=\(\)/, u); }
  });
  await t.test("every address has one spelling, the ones people guess lead somewhere, and a wrong one says so", async () => {
    const to = async (u) => { const r = await fetch(BASE + u, { redirect: "manual" }); return [r.status, r.headers.get("location")]; };
    for (const [u, at] of [["/Plans", "/plans"], ["/plans/", "/plans"], ["/PLANS/?plan=monthly", "/plans?plan=monthly"], ["/pricing", "/plans"], ["/login", "/sign-in"], ["/faq", "/questions"], ["/contact", "/help"]]) assert.deepEqual(await to(u), [308, at], u);
    for (const u of ["/nope", "/a/b", "/constructor"]) assert.equal((await to(u))[0], 404, u);
    for (const u of ["//evil.example/", "/%5Cevil.example/", "//evil.example/A"]) assert.doesNotMatch((await to(u))[1] ?? "/", /^(?!\/)|^\/[\/\\]/, u);
  });
  await t.test("the icons, the sharing picture and the home screen card are there", async () => {
    for (const [u, type] of [["/favicon.ico", /image/], ["/apple-touch-icon.png", /png/], ["/share.jpg", /jpeg/], ["/manifest.webmanifest", /manifest/]]) { const r = await fetch(BASE + u); assert.equal(r.status, 200, u); assert.match(r.headers.get("content-type"), type, u); }
    const m = await (await fetch(BASE + "/manifest.webmanifest")).json(); assert.ok(m.name && m.start_url === "/"); for (const i of m.icons) assert.equal((await fetch(BASE + i.src)).status, 200, i.src);
  });
  await t.test("no visitor reads a gap that was left for the owner to fill in", () => { for (const [n, { html }] of got) assert.doesNotMatch(html.replace(/<script[^]*?<\/script>/g, ""), /\[(business name|support contact|reply time|delivery promise|plan name)\]/, n); });
  await t.test("Side B's tools answer, and the start page leads to each of them", async () => {
    const start = got.get("side-b").html;
    for (const u of ["/studio", "/guitar", "/splitter", "/tuner"]) { const r = await fetch(BASE + u), html = await r.text(); assert.equal(r.status, 200, u); assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1, `${u} needs one main heading`); assert.ok(start.includes(`href="${u}"`), u); }
  });
  await t.test("the splitter's page is closed off from other sites, so it may use every core, and no other page changes", async () => {
    const of = async (u) => { const h = (await fetch(BASE + u)).headers; return [h.get("cross-origin-opener-policy"), h.get("cross-origin-embedder-policy")]; };
    assert.equal((await of("/splitter"))[0], "same-origin"); assert.match((await of("/splitter"))[1] ?? "", /require-corp|credentialless/); for (const u of ["/", "/checkout", "/studio"]) assert.equal((await of(u))[1], null, u);
    const n = await fetch(BASE + "/split/licences.txt"); assert.equal(n.status, 200); assert.match(await n.text(), /FFmpeg[^]*LESSER GENERAL PUBLIC LICENSE/);
  });
  await t.test("no link in the menu or footer jumps to a part of the front page, and all of them work", async () => {
    const s = startOf("site"), links = [...s.links, ...s.foot.one, ...s.foot.two].map((l) => l.to);
    for (const to of links) { assert.ok(!to.includes("#"), to); assert.ok(FIXED.includes(to.slice(1)), to); }
    assert.equal(new Set(s.links.map((l) => l.to)).size, s.links.length);
  });
  await t.test("the sections that move with the page are there before any script runs, finished and with the right prices", async () => {
    const text = (html, part) => { const at = html.indexOf(`class="frame ${part}"`); assert.ok(at > 0, `no ${part} section. Start the site with SUPABASE_URL=http://127.0.0.1:9, so it shows what it ships with and not what the owner has published`); return html.slice(at, html.indexOf("</section>", at)).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " "); };
    const shop = startOf("shop").plans.find((p) => p.months === 12).price.USD, rows = startOf("countries"), $ = (cents) => `$${(cents / 100).toFixed(2)}`;
    for (const code of ["US", "GB"]) {
      const c = rows.rows.find((r) => r.code === code), rate = rows.rates.find((r) => r.currency === c.currency)?.rate ?? 1, year = (c.monthly * 12) / rate, n = Math.floor(year / (shop / 100)), words = ["", "", "two", "three", "four", "five", "six", "seven", "eight"];
      const page = async (p) => (await fetch(`${BASE}${p}?from=${code}`)).text(), [home, plans, about] = await Promise.all(["/", "/plans", "/about"].map(page));
      const drop = text(home, "drop"), here = code === "US" ? $(Math.ceil(shop / 12)) : `£${((shop / 1200) * rate).toFixed(2)}`;
      assert.ok(drop.includes(`${here} a month`) && drop.includes(`${code === "US" ? "$" : "£"}${c.monthly} at home`), `${code}: ${drop}`);
      const years = text(plans, "years"); assert.ok(years.includes(`pays for ${words[n]} here`) && years.includes(`${$(n * shop)} ${n} years here`), `${code}: ${years}`);
      assert.ok(text(plans, "till").includes((c.monthly * 12).toFixed(2)), code); assert.ok(text(about, "world").includes(c.name), code);
    }
    text(got.get("home").html, "flip"); text(got.get("premium").html, "cut"); text(got.get("how-it-works").html, "post"); text(got.get("about").html, "lit");
  });
  await t.test("no page links to somewhere that isn't there", async () => {
    const all = new Set([...got.values()].flatMap(({ html }) => [...html.matchAll(/<a [^>]*href="(\/[^"#?]*)/g)].map((m) => m[1])));
    for (const to of all) assert.ok((await fetch(BASE + to, { redirect: "manual" })).status < 400, to);
  });
  await t.test("search engines get a list of the pages, and nothing private", async () => {
    const map = await (await fetch(`${BASE}/sitemap.xml`)).text(), rules = await (await fetch(`${BASE}/robots.txt`)).text();
    for (const n of FIXED) assert.ok(map.includes(`${path(n)}</loc>`), n);
    assert.ok(!/\/(admin|dashboard|desk|account|order)\b(?!s)/.test(map)); assert.match(rules, /Disallow: \/admin/); assert.match(rules, /Disallow: \/dashboard/); assert.match(rules, /Sitemap: http/);
  });
});
test("the refund for unused time", () => {
  const day = 86_400_000, year = [2499, 0, 365 * day];
  assert.equal(unusedPart(...year, 0), null); assert.equal(unusedPart(...year, 365 * day), null); assert.equal(unusedPart(...year, 400 * day), null);
  assert.equal(unusedPart(...year, 73 * day), Math.ceil(2499 * 0.8)); assert.equal(unusedPart(...year, 364.5 * day), 7);
  assert.equal(unusedPart(349, 0, 30 * day, 15 * day), 175);
});
