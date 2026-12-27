/*
 * The production server: built files, pages and the API, with security headers.
 * Run `npm run build`, then `npm start`. Put it behind a CDN or proxy that does HTTPS.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";

/* On Vercel this file is one function (scripts/vercel.mjs packs it). It fills in what Vercel already knows. */
const VERCEL = !!process.env.VERCEL;
if (VERCEL) {
  if (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL) process.env.SITE_URL ||= `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  process.env.DATA_DIR ||= "/tmp/dhun"; // the only folder that can be written to, and it is emptied often
  process.env.IP_HEADER ||= "x-real-ip"; // Vercel writes this itself
  process.env.DATABASE_POOL ||= "3";
  // Packed along by scripts/vercel.mjs for a practice shop. A real one never uses them.
  const kit = (name) => fileURLToPath(new URL(`./practice/${name}`, import.meta.url));
  if (existsSync(kit("key"))) { process.env.TEST_SECRET ||= readFileSync(kit("key"), "utf8"); process.env.BLANK_DB ||= kit("blank.tar.gz"); }
}

const root = process.env.DIST_DIR ?? fileURLToPath(new URL("./dist", import.meta.url));
const { default: app } = await import(pathToFileURL(join(root, "server/server.js")).href);
const PORT = Number(process.env.PORT ?? 3000), SECURE = VERCEL || (process.env.SITE_URL ?? "").startsWith("https:");
/** Set to the header your proxy writes, such as "cf-connecting-ip". Never trust one that visitors can write themselves. */
const IP_HEADER = process.env.IP_HEADER?.toLowerCase();
/** The payment company's domains, for example { script: "https://js.example.com", frame: "https://js.example.com", connect: "https://api.example.com" }. */
const CSP_PAYMENT = { script: "", frame: "", connect: "" };

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".wasm": "application/wasm", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".ico": "image/x-icon", ".jpg": "image/jpeg", ".webp": "image/webp", ".json": "application/json", ".txt": "text/plain; charset=utf-8", ".ico": "image/x-icon" };
const packs = (type) => /text|json|javascript|svg|wasm/.test(type);
/* The song splitter shares memory between its workers. A browser allows that on a page that is cut off from other sites, and asks the same of the files its workers are made of. */
const ALONE = { "cross-origin-opener-policy": "same-origin", "cross-origin-embedder-policy": "require-corp" }, PART = { "cross-origin-embedder-policy": "require-corp", "cross-origin-resource-policy": "same-origin" };
/* These pages listen, once someone lets them. No other page may ask. */
const LISTENS = ["/studio", "/guitar", "/tuner"];

const inline = (html) => [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`).join(" ");
/* /admin shows the site as it will look in a frame. Only /preview can be framed, and only by this site. */
const policy = (html, path = "") => [
  "default-src 'self'", `script-src 'self' ${inline(html)} ${CSP_PAYMENT.script}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:", "media-src 'self' blob:",
  `connect-src 'self' ${CSP_PAYMENT.connect}`, `frame-src ${path === "/admin" ? "'self'" : CSP_PAYMENT.frame || "'none'"}`, "object-src 'none'", "base-uri 'none'", "form-action 'self'", `frame-ancestors ${path === "/preview" ? "'self'" : "'none'"}`,
].map((l) => l.replace(/\s+/g, " ").trim()).join("; ");
const guard = (path) => ({
  "x-content-type-options": "nosniff", "x-frame-options": path === "/preview" ? "SAMEORIGIN" : "DENY",
  // The key to an order is in its address, so that address is never passed on.
  "referrer-policy": /^\/(order|desk|dashboard|checkout|account|welcome|sign-in|api|admin|preview)/.test(path) ? "no-referrer" : "strict-origin-when-cross-origin",
  "permissions-policy": `camera=(), geolocation=(), microphone=(${LISTENS.includes(path) ? "self" : ""}), payment=(self${CSP_PAYMENT.frame ? ` "${CSP_PAYMENT.frame}"` : ""})`,
  // Other sites can't get hold of this one's windows or read its answers. A bank's own window may still open from here.
  ...(path === "/splitter" ? ALONE : /^\/(assets|split)\//.test(path) ? PART : { "cross-origin-opener-policy": "same-origin-allow-popups", ...(/\.\w+$/.test(path) ? {} : { "cross-origin-resource-policy": "same-origin" }) }),
  ...(SECURE ? { "strict-transport-security": "max-age=31536000; includeSubDomains" } : {}),
});

/* Built files never change while this runs, so they are read and packed once. Only listed files can be asked for. On Vercel its CDN has them, so there may be none here. */
const pack = (f, quality) => { f.br = brotliCompressSync(f.body, { params: { [constants.BROTLI_PARAM_QUALITY]: quality } }); f.gz = gzipSync(f.body); f.big = false; };
const files = new Map(), client = join(root, "client");
if (existsSync(client)) (function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) { walk(full); continue; }
    const at = `/${relative(client, full).split(sep).join("/")}`, type = TYPES[extname(name)] ?? "application/octet-stream", body = readFileSync(full);
    const f = { type, body, csp: type.startsWith("text/html") ? policy(body.toString(), at) : null, etag: `"${createHash("sha256").update(body).digest("base64url").slice(0, 20)}"`, cache: /^\/assets\/|^\/split\/net-/.test(at) ? "public, max-age=31536000, immutable" : type.startsWith("text/html") ? "public, max-age=0, s-maxage=300, stale-while-revalidate=86400" : "public, max-age=3600" };
    // A big one is packed when someone first asks for it, so starting stays quick.
    if (packs(type)) { if (body.length < 1e6) pack(f, 9); else f.big = true; }
    files.set(at.endsWith("/index.html") ? at.slice(0, -11) || "/" : at, f);
  }
})(client);

/* The checkout page is the same for everyone who picks the same plan, so one rendering serves the next few seconds of visitors. */
const kept = new Map();
const accepts = (req) => { if (VERCEL) return null; /* Vercel packs answers itself */ const a = String(req.headers["accept-encoding"] ?? ""); return a.includes("br") ? "br" : a.includes("gzip") ? "gzip" : null; };
/** The whole body, or nothing when it is more than `most`. It is counted as it comes in: what the visitor says about its size may not be true. */
async function take(req, most) {
  if (Number(req.headers["content-length"] ?? 0) > most) return null;
  const parts = []; let n = 0;
  for await (const c of req.iterator({ destroyOnReturn: false })) { if ((n += c.length) > most) return null; parts.push(c); }
  return Buffer.concat(parts);
}
/** Reads a refused body to its end, throws it away and only then says no: an answer in the middle of an upload gets lost. Someone who keeps sending is cut off. */
function runOut(req, no) {
  let n = 0, told = false; const say = () => { clearTimeout(stop); if (!told) { told = true; no(); } }, stop = setTimeout(say, 10_000).unref();
  req.on("data", (c) => { if ((n += c.length) > 20_000_000) say(); }).on("end", say).on("error", () => clearTimeout(stop)).resume();
}
export default async function handle(req, res) {
  let url, host;
  // An address or a host name that isn't one must not get any further, let alone stop the server.
  try { url = new URL(req.url, "http://x"); host = new URL(`http://${req.headers.host ?? "localhost"}`).host; } catch { res.writeHead(400, { ...guard("/api"), "content-type": "text/plain", connection: "close" }).end("Bad request"); return; }
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/$/, "") : "/", how = accepts(req), heads = guard(path);
  // One address for each page: no slash at the end and no capitals. Only plain names, so it can never lead to another site.
  if ((req.method === "GET" || req.method === "HEAD") && /^\/[A-Za-z0-9-]+\/?$/.test(url.pathname) && /[A-Z]|\/$/.test(url.pathname.slice(1))) { res.writeHead(308, { ...heads, location: path.toLowerCase() + url.search }).end(); return; }
  try {
    const f = (req.method === "GET" || req.method === "HEAD") && files.get(path);
    if (f) {
      Object.assign(heads, { "content-type": f.type, "cache-control": f.cache, etag: f.etag, vary: "accept-encoding" });
      if (f.csp) heads["content-security-policy"] = f.csp;
      if (req.headers["if-none-match"] === f.etag) { res.writeHead(304, heads).end(); return; }
      if (how && f.big) pack(f, 5);
      const body = how === "br" && f.br ? f.br : how && f.gz ? f.gz : f.body;
      if (body !== f.body) heads["content-encoding"] = how;
      res.writeHead(200, { ...heads, "content-length": body.length }).end(req.method === "HEAD" ? undefined : body);
      return;
    }
    const same = path === "/checkout" && req.method === "GET" && url.search.length < 60 ? url.search + how : null, old = same !== null && kept.get(same);
    if (old && old.until > Date.now()) { res.writeHead(200, old.heads).end(old.body); return; }
    const h = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (v !== undefined && !k.startsWith(":")) h.set(k, Array.isArray(v) ? v.join(", ") : v);
    h.set("x-client-ip", (IP_HEADER && h.get(IP_HEADER)) || req.socket.remoteAddress || "local");
    const sends = req.method !== "GET" && req.method !== "HEAD", sent = sends ? await take(req, path === "/api/admin/media" ? 4_500_000 : 1_000_000) : null;
    if (sends && !sent) { runOut(req, () => res.writeHead(413, { ...heads, connection: "close" }).end()); return; }
    const answer = await app.fetch(new Request(new URL(url.pathname + url.search, `${SECURE ? "https" : "http"}://${host}`), { method: req.method, headers: h, ...(sent?.length ? { body: sent } : {}) }));
    answer.headers.forEach((v, k) => { if (k !== "set-cookie") heads[k] = v; });
    const cookies = answer.headers.getSetCookie(); if (cookies.length) heads["set-cookie"] = cookies;
    let body = Buffer.from(await answer.arrayBuffer());
    const type = answer.headers.get("content-type") ?? "";
    if (type.startsWith("text/html")) { heads["content-security-policy"] = policy(body.toString(), path); heads["cache-control"] ??= "no-store"; }
    if (how && packs(type) && body.length > 1000) { body = how === "br" ? brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } }) : gzipSync(body); heads["content-encoding"] = how; heads.vary = "accept-encoding"; }
    delete heads["transfer-encoding"]; heads["content-length"] = body.length;
    if (same !== null && answer.status === 200 && !cookies.length) { if (kept.size > 100) kept.clear(); kept.set(same, { heads: { ...heads }, body, until: Date.now() + 10_000 }); }
    if (path === "/api/admin" && sends) kept.clear(); // something may have been published
    res.writeHead(answer.status, heads).end(req.method === "HEAD" ? undefined : body);
  } catch (e) {
    console.error("[server]", e.message);
    if (!res.headersSent) res.writeHead(500, { ...heads, "content-type": "text/plain" });
    res.end("Something went wrong here.");
  }
}
if (!VERCEL) {
  const server = createServer(handle);
  server.requestTimeout = 20_000;
  server.listen(PORT, () => console.log(`Open on http://localhost:${PORT}`));
  /* A deploy lets requests that are already running finish first. */
  for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 10_000).unref(); });
}
