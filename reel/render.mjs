// Draws the film and joins it to the music. node render.mjs <plates> <fonts> <music.wav> <out.mp4>
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BEAT, FPS, FRAMES, H, W } from "./time.mjs";

if (isMainThread) {
  const [, , plates, fonts, music, to] = process.argv, hands = +(process.env.HANDS ?? 4), exposures = +(process.env.SUB ?? 8), dir = mkdtempSync(join(tmpdir(), "reel-")), t0 = Date.now(), size = Math.ceil(FRAMES / (hands * 4)), jobs = [];
  for (let a = 0; a < FRAMES; a += size) jobs.push([a, Math.min(FRAMES, a + size)]); const parts = jobs.map(([a]) => join(dir, `${String(a).padStart(5, "0")}.mkv`)), queue = jobs.map((j, i) => [...j, parts[i]]);
  await Promise.all(Array.from({ length: hands }, () => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { plates, fonts, exposures } }), next = () => { const j = queue.shift(); if (j) w.postMessage(j); else w.terminate().then(ok); }; w.on("message", next); w.on("error", no); next(); })));
  writeFileSync(join(dir, "list"), parts.map((p) => `file '${p}'`).join("\n"));
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(dir, "list"), "-i", music, "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "medium", "-crf", process.env.CRF ?? "15", "-profile:v", "high", "-pix_fmt", "yuv420p", "-g", "60", "-bf", "2", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-c:a", "aac", "-b:a", "320k", "-t", String(FRAMES / FPS), "-movflags", "+faststart", to], { stdio: "inherit" });
  rmSync(dir, { recursive: true }); console.log(`${FRAMES} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
} else {
  const { canvas, draw, fonts, plate } = await import("./scene.mjs"); fonts(workerData.fonts); const n = workerData.exposures;
  // Light adds up in even steps, colours on a screen don't. So each exposure is turned into light, added, and turned back.
  const light = Uint32Array.from({ length: 256 }, (_, i) => Math.round((i / 255) ** 2.2 * 65535)), screen = Uint8Array.from({ length: 65536 }, (_, i) => Math.round((i / 65535) ** (1 / 2.2) * 255)), all = new Uint32Array(W * H * 3), out = Buffer.alloc(W * H * 3);
  parentPort.on("message", async ([a, z, file]) => {
    const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${W}x${H}`, "-r", String(FPS), "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p", "-c:v", "libx264", "-preset", "ultrafast", "-qp", "4", "-threads", "1", file], { stdio: ["pipe", "inherit", "inherit"] });
    for (let f = a; f < z; f++) {
      plate(workerData.plates, f); all.fill(0);
      for (let e = 0; e < n; e++) { draw((f + (e / n) * 0.5) / FPS / BEAT); const px = canvas.data(); for (let i = 0, j = 0; j < all.length; i += 4, j += 3) { all[j] += light[px[i]]; all[j + 1] += light[px[i + 1]]; all[j + 2] += light[px[i + 2]]; } }
      for (let j = 0; j < all.length; j++) out[j] = screen[(all[j] / n) | 0]; if (!ff.stdin.write(Buffer.from(out))) await new Promise((ok) => ff.stdin.once("drain", ok));
    }
    ff.stdin.end(); await new Promise((ok) => ff.on("close", ok)); parentPort.postMessage("done");
  });
}
