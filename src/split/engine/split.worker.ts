/// <reference lib="webworker" />
import type { InferenceSession } from "onnxruntime-web";
import cpuGlue from "onnxruntime-web/ort-wasm-simd-threaded.mjs?url";
import cpuWasm from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import gpuGlue from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url";
import gpuWasm from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";
import { KEPT, NET, SHARE, STEP, Seams, blockAt, peaks, spanOf } from "./blocks";
import net from "./net.json";
import { BINS, FRAMES, LONG, back, forth } from "./spectrum";
import { unpack, type Plan } from "./weights";

/*
  Takes a song apart, here in the browser. On the graphics card where there is
  one that works, else on the processor. It begins where someone is listening.
*/
export type Job = { do: "get" } | { do: "song"; id: number; mix: SharedArrayBuffer; parts: SharedArrayBuffer[]; ready: SharedArrayBuffer; frames: number; loud: number; at: number } | { do: "at"; at: number } | { do: "drop" };
export type Told = { is: "net"; share: number } | { is: "how"; gpu: boolean } | { is: "part"; id: number; k: number; first: number; peaks: Uint8Array[]; ms: number } | { is: "done"; id: number } | { is: "wrong"; why: "net" | "room" | "run" };
const say = (m: Told, move: Transferable[] = []) => postMessage(m, move), plan = net as unknown as Plan & { graph: string };
type Ort = typeof import("onnxruntime-web");
type Net = { gpu: boolean; ort: Ort; run: InferenceSession };

/** Fetches the network once. The browser keeps it, so next time it is here at once. */
async function fetchAll() {
  const out = new Uint8Array(plan.bytes); let at = 0, last = 0;
  const graph = fetch(`/split/${plan.graph}`).then((r) => { if (!r.ok) throw new Error("graph"); return r.arrayBuffer(); }); graph.catch(() => {});
  for (const name of plan.parts) {
    for (let go = 0, from = at; ; go++) {
      try {
        const r = await fetch(`/split/${name}`); if (!r.ok || !r.body) throw new Error(name);
        at = from; const rd = r.body.getReader(); for (let x = await rd.read(); !x.done; x = await rd.read()) { out.set(x.value, at); at += x.value.length; const now = performance.now(); if (now - last > 90) { last = now; say({ is: "net", share: at / plan.bytes }); } }
        break;
      } catch (e) { if (go > 2) throw e; await new Promise((ok) => setTimeout(ok, 600 * 2 ** go)); }
    }
  }
  if (at !== plan.bytes) throw new Error("short");
  return { graph: await graph, bytes: out };
}
const files = () => (fetched ??= fetchAll().catch((e) => { fetched = null; throw e; }));
let fetched: ReturnType<typeof fetchAll> | null = null, made: Promise<Net> | null = null, noGpu = false;

async function start(gpu: boolean): Promise<Net> {
  const { graph, bytes } = await files(), ort: Ort = gpu ? ((await import("onnxruntime-web/webgpu")) as unknown as Ort) : ((await import("onnxruntime-web/wasm")) as unknown as Ort);
  ort.env.logLevel = "error"; ort.env.wasm.wasmPaths = gpu ? { mjs: gpuGlue, wasm: gpuWasm } : { mjs: cpuGlue, wasm: cpuWasm };
  // One is left for the page and the sound, so nothing stutters while a song is taken apart.
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - (gpu ? 0 : 1), gpu ? 2 : 8)) : 1;
  const run = await ort.InferenceSession.create(graph.slice(0), { executionProviders: [gpu ? "webgpu" : "wasm"], graphOptimizationLevel: "all", externalData: [{ path: "w", data: new Uint8Array(unpack(plan, bytes).buffer) }], enableCpuMemArena: false });
  return { gpu, ort, run };
}
async function hasGpu() { try { const g = (navigator as unknown as { gpu?: { requestAdapter(o: object): Promise<{ info?: { isFallbackAdapter?: boolean }; isFallbackAdapter?: boolean; limits: { maxStorageBufferBindingSize: number; maxBufferSize: number } } | null> } }).gpu, a = await g?.requestAdapter({ powerPreference: "high-performance" }); return !!a && !(a.info?.isFallbackAdapter ?? a.isFallbackAdapter) && Math.min(a.limits.maxStorageBufferBindingSize, a.limits.maxBufferSize) >= 134217728; } catch { return false; } }
const ready = () => (made ??= (async () => {
  if (!noGpu && (await hasGpu())) try { const n = await start(true); say({ is: "how", gpu: true }); return n; } catch (e) { if (!fetched) throw e; noGpu = true; }
  const n = await start(false); say({ is: "how", gpu: false }); return n;
})().catch((e) => { made = null; throw e; }));

const mag = new Float32Array(4 * BINS * FRAMES), wave = new Float32Array(2 * LONG);
/** One piece of 7.8 seconds. The result has left and right of the five instruments that are kept. */
async function take(n: Net, mix: Int16Array, frames: number, from: number) {
  const l = wave.subarray(0, LONG), r = wave.subarray(LONG), size = Math.min(LONG, frames - from); wave.fill(0);
  for (let i = 0, o = from * 2; i < size; i++) { l[i] = mix[o++] / 32767; r[i] = mix[o++] / 32767; }
  let loud = 0; for (let i = 0; i < size; i++) loud += l[i] * l[i] + r[i] * r[i];
  const out = KEPT.flatMap(() => [new Float32Array(LONG), new Float32Array(LONG)]); if (loud / size < 1e-9) return out; // silence stays silence
  forth(l, r, mag);
  const T = n.ort.Tensor, feeds = { mag: new T("float32", mag, [1, 4, BINS, FRAMES]), mix: new T("float32", wave, [1, 2, LONG]) }, said = await n.run.run(feeds), spec = (await said.spec.getData()) as Float32Array, own = (await said.wave.getData()) as Float32Array;
  KEPT.forEach((name, p) => { const s = NET.indexOf(name), a = out[p * 2], b = out[p * 2 + 1]; back(spec, s * 4 * BINS * FRAMES, a, b); const w = s * 2 * LONG; for (let i = 0; i < LONG; i++) { a[i] += own[w + i]; b[i] += own[w + LONG + i]; } });
  // All six together should come close to the song. A graphics card that gets it wrong shows here.
  const o = NET.indexOf("other"), a = new Float32Array(LONG), b = new Float32Array(LONG); back(spec, o * 4 * BINS * FRAMES, a, b);
  let off = 0; for (let i = 0; i < size; i++) { let x = l[i] - a[i] - own[o * 2 * LONG + i], y = r[i] - b[i] - own[(o * 2 + 1) * LONG + i]; for (let p = 0; p < KEPT.length; p++) { x -= out[p * 2][i]; y -= out[p * 2 + 1][i]; } off += x * x + y * y; }
  for (const t of Object.values(said)) t.dispose();
  if (!(off < loud * 0.5)) throw new Error("wrong sum");
  return out;
}

let job: Extract<Job, { do: "song" }> | null = null, at = 0, busy = false;
async function work() {
  if (busy) return; busy = true;
  try {
    while (job) {
      const j = job, mix = new Int16Array(j.mix), parts = j.parts.map((b) => new Int16Array(b)), seams = new Seams(parts, j.frames), flags = new Int32Array(j.ready); at = j.at;
      for (let k = seams.next(blockAt(at, j.frames)); k >= 0 && job === j; k = seams.next(blockAt(at, j.frames))) {
        let x: Float32Array[]; const t = performance.now(), n = await ready(); if (job !== j) break;
        try { x = await take(n, mix, j.frames, k * STEP); }
        catch (e) { if (!n.gpu) throw e; noGpu = true; made = null; void n.run.release().catch(() => {}); continue; } // the processor does it over
        if (job !== j) break;
        // What was mastered hotter than full is worked on at full, and kept that way: the player makes it louder again.
        seams.put(k, x); Atomics.store(flags, k, 1);
        const [a, z] = spanOf(k, j.frames), p = peaks(mix, parts, 1, a, Math.min(z + SHARE, j.frames)); say({ is: "part", id: j.id, k, first: p.first, peaks: p.out, ms: performance.now() - t }, p.out.map((v) => v.buffer));
      }
      if (job === j) { job = null; say({ is: "done", id: j.id }); }
    }
  } catch (e) { job = null; console.warn("[split]", e); say({ is: "wrong", why: !fetched ? "net" : /memory|alloc|range/i.test(String(e)) ? "room" : "run" }); }
  busy = false;
}
onmessage = ({ data }: MessageEvent<Job>) => {
  if (data.do === "get") void ready().catch(() => {});
  else if (data.do === "at") at = data.at;
  else if (data.do === "drop") job = null;
  else { job = data; void work(); }
};
