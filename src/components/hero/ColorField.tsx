import { useEffect, useRef } from "react";

const STOPS: { x: number; y: number; color: [number, number, number]; w: number }[] = [
  { x: 0.0, y: 150, color: [135, 153, 78], w: 1.4 },
  { x: 0.0, y: 0, color: [122, 134, 76], w: 1.2 },
  { x: 180, y: 150, color: [132, 122, 75], w: 1.6 },
  { x: 300, y: 60, color: [111, 81, 59], w: 1.3 },
  { x: 360, y: 80, color: [70, 51, 41], w: 1.5 },
  { x: 40, y: 480, color: [46, 49, 36], w: 1.4 },
  { x: 180, y: 880, color: [20, 20, 21], w: 2.0 },
  { x: 0, y: 880, color: [18, 18, 19], w: 1.6 },
  { x: 360, y: 700, color: [16, 16, 17], w: 1.8 },
];

function hash(i: number, j: number) {
  const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function sample(x: number, y: number, t: number): [number, number, number] {
  const yy = y + Math.sin(t * 0.03 + x * 0.01) * 8;
  let r = 0,
    g = 0,
    b = 0,
    wsum = 0;
  for (const s of STOPS) {
    const dx = x - s.x;
    const dy = yy - s.y;
    const d2 = dx * dx + dy * dy * 0.65 + 40;
    const w = s.w / d2;
    r += s.color[0] * w;
    g += s.color[1] * w;
    b += s.color[2] * w;
    wsum += w;
  }
  return [r / wsum, g / wsum, b / wsum];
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
    const io = new IntersectionObserver(([e]) => (onScreen = e.isIntersecting));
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
      const sx = 360 / w;
      const sy = 923 / h;

      for (let i = -10; i < cols; i++) {
        for (let j = -10; j < rows; j++) {
          const x = i * cell;
          const y = j * cell;
          const cx = x + cell * 0.5;
          const cy = y + cell * 0.5;
          const col = sample(cx * sx, cy * sy, t);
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
