// The figures in the film, worked out by the shop's own code from the shop's own prices.
import { rolldown } from "rolldown";
import { writeFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)), src = join(here, "../src"), tmp = join(here, ".facts.mjs");
const b = await rolldown({ input: join(src, "lib/pricing.ts"), resolve: { alias: { "@": src } } }); await b.write({ file: tmp, format: "esm" });
const p = await import(pathToFileURL(tmp).href); rmSync(tmp);
const code = "US", codes = ["DK", "CH", "GB", "NL", "SE", "DE", "US", "AU", "CA", "JP"], home = p.regionByCode(code), q = p.quote("yearly", home), n = (v) => Math.round(v * 100) / 100, plan = (id) => p.quote(id, home).plan;
const facts = { checked: p.PRICES_CHECKED, rows: [...codes.map((c) => p.REGIONS.find((r) => r.code === c)), p.INDIA].map((r) => ({ code: r.code, name: r.name, usd: n(r.usd) })), month: home.monthly, months: q.plan.months, home: n(q.home), here: n(q.here), saved: n(q.saved), percent: q.savedPercent, plans: ["monthly", "quarterly", "yearly"].map((id) => ({ label: plan(id).label, usd: plan(id).usd })) };
writeFileSync(join(here, "facts.json"), JSON.stringify(facts, null, 1) + "\n"); console.log(JSON.stringify(facts));
