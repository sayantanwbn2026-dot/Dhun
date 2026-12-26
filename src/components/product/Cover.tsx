import { useEffect, useRef } from "react";
import type { PlanId } from "@/config";

const N = 200;
const TAU = Math.PI * 2;
const SIN = Float32Array.from({ length: 1024 }, (_, i) => Math.sin((i / 1024) * TAU));
const wave = (turns: number) => SIN[((turns * 1024) | 0) & 1023];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);

const ring = (n: number, r: number, turn = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU - Math.PI / 2 + turn;
    return [0.56 + Math.cos(a) * r, 0.5 + Math.sin(a) * r];
  });

/** One ripple per month: 1, 3 or 12 of them, and how they interfere is the cover. */
const PRESS: Record<PlanId, { from: number[][]; rings: number; light: number[]; mid: number[]; deep: number[] }> = {
  monthly: { from: [[0.56, 0.5]], rings: 13, light: [252, 162, 114], mid: [150, 52, 120], deep: [42, 16, 84] },
  quarterly: { from: ring(3, 0.24), rings: 12, light: [250, 206, 93], mid: [142, 48, 170], deep: [38, 16, 100] },
  yearly: { from: ring(12, 0.36), rings: 9, light: [242, 251, 86], mid: [106, 62, 222], deep: [36, 18, 116] },
};

/** The same cover as a still picture. */
export function press(plan: PlanId) {
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d")!, img = ctx.createImageData(N, N), d = img.data, { from, rings, light, mid, deep } = PRESS[plan], gain = 0.5 / Math.sqrt(from.length);
  canvas.width = canvas.height = N;
  for (let i = 0; i < N * N; i++) {
    const x = i % N, y = (i / N) | 0;
    let v = 0;
    for (const [sx, sy] of from) v += wave(Math.hypot(x / N - sx, y / N - sy) * rings + 8);
    v = 0.5 + v * gain + BAYER[(y & 3) * 4 + (x & 3)] * 0.42;
    d.set(v > 0.62 ? light : v > 0.36 ? mid : deep, i * 4); d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

/** Generated cover in three printed inks. Hover drops one more ripple in. */
export function Cover({ plan, live }: { plan: PlanId; live: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const { from, rings, light, mid, deep } = PRESS[plan];
    const img = ctx.createImageData(N, N);
    const dist = from.map(([sx, sy]) =>
      Float32Array.from({ length: N * N }, (_, i) => Math.hypot((i % N) / N - sx, ((i / N) | 0) / N - sy) * rings + 8));
    const gain = 0.5 / Math.sqrt(from.length);
    const mouse = { x: 0.5, y: 0.5, over: false, power: 0 };
    let raf = 0, last = 0, t = 0;

    const paint = () => {
      const d = img.data;
      for (let i = 0; i < N * N; i++) {
        let v = 0;
        for (const map of dist) v += wave(map[i] - t);
        v = 0.5 + v * gain;
        const x = i % N, y = (i / N) | 0;
        if (mouse.power > 0.01) {
          const r = Math.hypot(x / N - mouse.x, y / N - mouse.y);
          v += wave(r * 14 + 8 - t * 3) * mouse.power * Math.max(0, 1 - r * 2.4);
        }
        v += BAYER[(y & 3) * 4 + (x & 3)] * 0.42;
        const c = v > 0.62 ? light : v > 0.36 ? mid : deep;
        const k = i * 4;
        d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    };
    paint();
    if (!live) return;

    // Runs only while someone is playing with it, then settles and stops.
    const frame = (now: number) => {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      mouse.power += ((mouse.over ? 0.6 : 0) - mouse.power) * Math.min(1, dt * 5);
      t += dt * 0.5 * Math.min(1, mouse.power * 2);
      paint();
      raf = mouse.over || mouse.power > 0.01 ? requestAnimationFrame(frame) : 0;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const r = canvas.getBoundingClientRect();
      mouse.x = (e.clientX - r.left) / r.width;
      mouse.y = (e.clientY - r.top) / r.height;
      mouse.over = true;
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    const out = () => (mouse.over = false);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerleave", out);
    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", out);
    };
  }, [plan, live]);

  return <canvas ref={ref} className="cover" width={N} height={N} aria-hidden="true" />;
}
