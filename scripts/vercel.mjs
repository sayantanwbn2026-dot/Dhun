/*
 * Packs the build for Vercel: files people download go to its CDN, everything else to one function
 * running server.mjs, so pages, API and security headers are the same as anywhere else.
 * Runs by itself on Vercel. To try it here: VERCEL=1 npm run build
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cpSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { nodeFileTrace } from "@vercel/nft";

if (process.env.VERCEL) {
  const dist = process.env.BUILD_DIR ?? "dist", out = ".vercel/output", fn = `${out}/functions/__shop.func`;
  const all = (dir) => readdirSync(dir).flatMap((n) => { const f = join(dir, n); return statSync(f).isDirectory() ? all(f) : [f]; });
  const copy = (from, to) => { mkdirSync(dirname(to), { recursive: true }); cpSync(from, to, { dereference: true }); };
  rmSync(out, { recursive: true, force: true });

  // Pages stay with the function: it writes the content security policy for each one.
  const client = join(dist, "client");
  for (const f of all(client)) copy(f, join(f.endsWith(".html") ? `${fn}/dist/client` : `${out}/static`, f.slice(client.length)));
  for (const f of all(join(dist, "server"))) copy(f, join(fn, "dist", f.slice(dist.length)));
  copy("server.mjs", `${fn}/server.mjs`);
  writeFileSync(`${fn}/package.json`, '{"type":"module"}');
  const { fileList } = await nodeFileTrace(all(join(dist, "server")).filter((f) => /\.m?js$/.test(f)));
  for (const f of fileList) if (/^node_modules[\\/]/.test(f) && statSync(f).isFile()) copy(f, join(fn, f));
  // The built-in database loads its files by name, which tracing can't see.
  cpSync("node_modules/@electric-sql/pglite", `${fn}/node_modules/@electric-sql/pglite`, { recursive: true, dereference: true, filter: (f) => !/\.(map|d\.c?ts)$/.test(f) });

  // For a practice shop without DATABASE_URL (src/server/practice.server.ts): one key for all its copies, new with every build, and a blank database that starts fast.
  const { PGlite } = await import("@electric-sql/pglite"), blank = new PGlite();
  await blank.waitReady; mkdirSync(`${fn}/practice`);
  writeFileSync(`${fn}/practice/key`, randomBytes(32).toString("hex"));
  writeFileSync(`${fn}/practice/blank.tar.gz`, Buffer.from(await (await blank.dumpDataDir("gzip")).arrayBuffer()));
  await blank.close();

  writeFileSync(`${fn}/.vc-config.json`, JSON.stringify({ runtime: "nodejs22.x", handler: "server.mjs", launcherType: "Nodejs", shouldAddHelpers: false, supportsResponseStreaming: true, maxDuration: 30, memory: 1024, regions: ["bom1"] }));
  writeFileSync(`${out}/config.json`, JSON.stringify({
    version: 3,
    routes: [
      // The song splitter's workers are made of these files, on a page that is cut off from other sites. The headers are the ones server.mjs gives.
      { src: "/(assets|split)/(.*)", headers: { "cross-origin-embedder-policy": "require-corp", "cross-origin-resource-policy": "same-origin" }, continue: true },
      { src: "/(assets/.*|split/net-.*)", headers: { "cache-control": "public, max-age=31536000, immutable" }, continue: true },
      { src: "/(.*)", headers: { "x-content-type-options": "nosniff" }, continue: true },
      { handle: "filesystem" },
      { src: "/(.*)", dest: "/__shop" },
    ],
    crons: [{ path: "/api/jobs", schedule: "0 3 * * *" }],
  }));
  const mb = all(fn).reduce((n, f) => n + statSync(f).size, 0) / 1e6;
  console.log(`[vercel] packed, function ${mb.toFixed(1)} MB`);

  // Starts what was just packed and asks it for a page, and in a practice shop for its database. A build that can't answer must never replace the one that is live.
  const ask = `import { createServer } from "node:http"; const { default: handle } = await import("./server.mjs");
    createServer(handle).listen(0, "127.0.0.1", async function () { const at = "http://127.0.0.1:" + this.address().port, r = await fetch(at + "/"), page = await r.text(); if (!r.ok || !page.includes("<h1")) { console.error("The front page answered " + r.status); process.exit(1); }
      if (!process.env.DATABASE_URL) { const d = await fetch(at + "/api/health"); if (!d.ok) { console.error("The practice database answered " + d.status + " " + await d.text()); process.exit(1); } } process.exit(0); });`;
  if (spawnSync(process.execPath, ["--input-type=module", "-e", ask], { cwd: fn, stdio: "inherit", timeout: 60_000 }).status !== 0) { console.error("[vercel] stopped: the packed site doesn't start"); process.exit(1); }
  console.log("[vercel] the packed site starts and answers");
}
