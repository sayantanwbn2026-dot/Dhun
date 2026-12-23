// Films the 3D record frame by frame. node plates.mjs <folder> [one frame, or first-last/step]
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { W, H, PLATES, beatOf } from "./time.mjs";
const here = dirname(fileURLToPath(import.meta.url)), dir = process.argv[2], pick = process.argv[3], many = +(process.env.SUB ?? 1), hands = +(process.env.HANDS ?? 4), require = createRequire("/opt/node22/lib/node_modules/"); mkdirSync(dir, { recursive: true });
let chromium; try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch { ({ chromium } = require("playwright")); }
execFileSync(join(here, "../node_modules/.bin/rolldown"), [join(here, "record.mjs"), "--file", join(dir, "record.js"), "--format", "iife", "--platform", "browser"], { stdio: "ignore", cwd: join(here, "..") });
const mono = readFileSync(join(here, "../node_modules/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2"));
const server = createServer((q, a) => {
  if (q.method === "POST") { const all = []; q.on("data", (d) => all.push(d)).on("end", () => {
    // Turned the right way up, and squeezed: most of it is empty.
    const px = Buffer.concat(all), up = Buffer.allocUnsafe(px.length), row = W * 4; for (let y = 0; y < H; y++) px.copy(up, y * row, (H - 1 - y) * row, (H - y) * row); writeFileSync(join(dir, `${q.url.slice(1)}.z`), deflateSync(up, { level: 1 })); a.end(); }); return; }
  if (q.url === "/record.js") return a.setHeader("content-type", "text/javascript").end(readFileSync(join(dir, "record.js")));
  if (q.url === "/mono") return a.end(mono);
  a.setHeader("content-type", "text/html").end(`<!doctype html><style>@font-face{font-family:Mono;src:url(/mono);font-weight:100 900}</style><body><script>document.fonts.load("700 20px Mono").then(()=>{const s=document.createElement("script");s.src="/record.js";document.body.append(s)})</script>`);
}).listen(0), at = `http://localhost:${server.address().port}`;
let list = PLATES.flatMap(([a, z]) => Array.from({ length: z - a }, (_, i) => a + i));
if (pick) { const [, a, z, s] = pick.match(/^(\d+)(?:-(\d+))?(?:\/(\d+))?$/); list = list.filter((f) => f >= +a && f <= +(z ?? a) && (f - a) % (s ?? 1) === 0); }
const t0 = Date.now(), all = list.length;
await Promise.all(Array.from({ length: Math.min(hands, all) }, async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), p = await b.newPage(); p.on("pageerror", (e) => console.log("!", e.message)); p.on("console", (m) => m.type() === "error" && console.log("!", m.text())); await p.goto(at); await p.waitForFunction("window.ready", null, { timeout: 30000 });
  for (let f; (f = list.shift()) !== undefined; ) await p.evaluate(([beats, url]) => window.film(beats, url), [Array.from({ length: many }, (_, i) => beatOf(f + (i / many) * 0.5)), `/${f}`]);
  await b.close();
}));
server.close(); console.log(`${all} frames in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
