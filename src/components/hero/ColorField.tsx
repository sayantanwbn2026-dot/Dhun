import { useEffect, useRef } from "react";

/** From the top left corner to nothing at the halfway line, which joins the other two corners. */
const RAMP: { at: number; color: [number, number, number] }[] = [
  { at: 0, color: [150, 170, 84] },
  { at: 0.1, color: [134, 142, 78] },
  { at: 0.2, color: [124, 108, 68] },
  { at: 0.31, color: [92, 68, 51] },
  { at: 0.41, color: [44, 36, 32] },
  { at: 0.5, color: [17, 17, 18] },
  { at: 1, color: [13, 13, 15] },
];

function hash(i: number, j: number) {
  const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/** x and y run from 0 to 1 over the panel, so the bands lie along its own diagonal. */
function sample(x: number, y: number, t: number): [number, number, number] {
  // A slow drift across the bands keeps them from looking ruled.
  const drift = Math.sin((x - y) * 4.2 + t * 0.12) * 0.022 + Math.sin((x - y) * 9.1 - t * 0.07) * 0.01;
  const at = Math.max(0, Math.min(1, (x + y) / 2 + drift));
  let i = 1;
  while (RAMP[i].at < at) i++;
  const a = RAMP[i - 1], b = RAMP[i], k = (at - a.at) / (b.at - a.at);
  return [0, 1, 2].map((c) => a.color[c] + (b.color[c] - a.color[c]) * k) as [number, number, number];
}

export default function ColorField({ reduced }: { reduced: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const raf = useRef<number>(0);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let alive = true;
    const start = performance.now();
    let lastPaint = 0;

    let onScreen = true;
    const io = new IntersectionObserver((all) => (onScreen = all[all.length - 1].isIntersecting));
    io.observe(canvas);

    const draw = (now: number) => {
      if (!alive) return;
      if (!onScreen && !reduced) {
        raf.current = requestAnimationFrame(draw);
        return;
      }
      if (!reduced && lastPaint && now - lastPaint < 180) {
        raf.current = requestAnimationFrame(draw);
        return;
      }
      lastPaint = now;
      const t = reduced ? 0 : (now - start) / 1000;
      const parent = canvas.parentElement!;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      // In a frame that isn't on show yet there is no room, so no cell size either: wait for some.
      if (!w || !h || !vw || !vh) {
        if (!reduced) raf.current = requestAnimationFrame(draw);
        return;
      }
      const u =
        vw < 1024 || (vh > vw && vw <= 1366) ? Math.min(vw / 390, vh / 844) : Math.min(vw / 1664, vh / 923);
      const cell = 14 * u;
      const tilt = (6 * Math.PI) / 180;

      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      ctx.rotate(tilt);
      ctx.translate(-w * 0.5, -h * 0.5);

      const cols = Math.ceil(w / cell) + 12;
      const rows = Math.ceil(h / cell) + 12;

      for (let i = -10; i < cols; i++) {
        for (let j = -10; j < rows; j++) {
          const x = i * cell;
          const y = j * cell;
          const cx = x + cell * 0.5;
          const cy = y + cell * 0.5;
          const col = sample(cx / w, cy / h, t);
          const vary = 0.94 + hash(i, j) * 0.12;
          const r = Math.min(255, Math.max(0, col[0] * vary));
          const g = Math.min(255, Math.max(0, col[1] * vary));
          const b = Math.min(255, Math.max(0, col[2] * vary));
          ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
          ctx.fillRect(x, y, cell + 0.6, cell + 0.6);
        }
      }
      ctx.restore();

      if (!reduced) raf.current = requestAnimationFrame(draw);
    };

    draw(performance.now());
    const onResize = () => {
      cancelAnimationFrame(raf.current);
      lastPaint = 0;
      draw(performance.now());
    };
    window.addEventListener("resize", onResize);
    return () => {
      alive = false;
      io.disconnect();
      cancelAnimationFrame(raf.current);
      window.removeEventListener("resize", onResize);
    };
  }, [reduced]);

  return (
    <div className="color-field" aria-hidden="true">
      <canvas ref={ref} />
    </div>
  );
}
