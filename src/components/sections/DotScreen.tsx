import { useEffect, useRef } from "react";

const W = 48, H = 40;
type Paint = (c: CanvasRenderingContext2D, t: number) => void;

const play: Paint = (c, t) => {
  for (let i = 0; i < 12; i++) {
    // Whole dots either side of the middle, so it never leans to one side.
    const half = Math.round(2 + Math.abs(Math.sin(t * 2.1 + i * 0.9) * Math.cos(t * 1.3 + i * 0.4)) * 13);
    c.fillRect(1 + i * 4, H / 2 - half, 2, half * 2);
  }
};
const ON = 110;
/** First and last lit dot each way. */
function extent(px: Uint8ClampedArray) {
  const b = { x: W, x2: -1, y: H, y2: -1 };
  for (let i = 0; i < W * H; i++) if (px[i * 4 + 3] > ON) { const x = i % W, y = (i / W) | 0; b.x = Math.min(b.x, x); b.x2 = Math.max(b.x2, x); b.y = Math.min(b.y, y); b.y2 = Math.max(b.y2, y); }
  return b;
}
const shapes = (months: number): Record<string, Paint> => ({
  months: (c) => {
    c.textAlign = "center";
    c.textBaseline = "alphabetic";
    // A digit an odd number of dots wide can't sit in the middle of an even grid, so take the first size that can.
    for (const [size, x] of [34, 35, 33, 36, 32].flatMap((n) => [[n, 0], [n, 0.5]])) {
      c.font = `700 ${size}px "Geist Mono Variable", monospace`;
      const put = (dx: number, dy: number) => { c.clearRect(0, 0, W, H); c.fillText(String(months), W / 2 + x + dx, 32 + dy); return extent(c.getImageData(0, 0, W, H).data); };
      const b = put(0, 0), even = (b.x + b.x2) % 2 === 1 && (b.y + b.y2) % 2 === 1;
      put(Math.round((W - 1 - b.x - b.x2) / 2), Math.round((H - 1 - b.y - b.y2) / 2));
      if (even) break;
    }
  },
  card: (c) => {
    c.fillRect(5, 7, 38, 26);
    c.clearRect(5, 12, 38, 5);
    c.clearRect(9, 23, 11, 5);
    c.clearRect(35, 24, 4, 4);
  },
  letter: (c) => {
    c.lineWidth = 2.4;
    c.strokeStyle = "#fff";
    c.strokeRect(6, 8, 36, 24);
    c.beginPath();
    c.moveTo(6, 9);
    c.lineTo(24, 23);
    c.lineTo(42, 9);
    c.stroke();
  },
  sound: play,
  tick: (c) => { c.lineWidth = 5; c.strokeStyle = "#fff"; c.beginPath(); c.moveTo(10, 21); c.lineTo(20, 31); c.lineTo(39, 9); c.stroke(); },
  phone: (c) => { c.fillRect(15, 4, 18, 32); c.clearRect(17, 8, 14, 21); c.clearRect(22, 31, 4, 3); },
  clock: (c) => { c.lineWidth = 3; c.strokeStyle = "#fff"; c.beginPath(); c.arc(24, 20, 14.5, 0, 7); c.stroke(); c.fillRect(23, 11, 2, 10); c.fillRect(23, 19, 9, 2); },
  world: (c) => { c.lineWidth = 2; c.strokeStyle = "#fff"; c.beginPath(); c.arc(24, 20, 15, 0, 7); c.stroke(); c.beginPath(); c.ellipse(24, 20, 6.5, 15, 0, 0, 7); c.stroke(); c.fillRect(9, 19, 30, 2); },
});

/** The page's dot grid, woken up into a display. Dots swell under the cursor. */
export function DotScreen({ art, months, reduced }: { art: string; months: number; reduced: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({ art, months });
  live.current = { art, months };

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!, look = getComputedStyle(document.documentElement);
    const small = document.createElement("canvas");
    small.width = W;
    small.height = H;
    const s = small.getContext("2d", { willReadFrequently: true })!;
    const val = new Float32Array(W * H);
    const goal = new Float32Array(W * H);
    const pace = Float32Array.from({ length: W * H }, () => 3 + Math.random() * 9);
    const mouse = { x: -99, y: -99 };
    let raf = 0, last = performance.now(), seen = true, painted = "";

    const move = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect(), cell = Math.min(r.width / W, r.height / (H - 6));
      mouse.x = (e.clientX - r.left - r.width / 2) / cell + W / 2;
      mouse.y = (e.clientY - r.top - r.height / 2) / cell + H / 2;
    };
    const out = () => (mouse.x = mouse.y = -99);
    const io = new IntersectionObserver((all) => (seen = all[all.length - 1].isIntersecting));
    io.observe(canvas);

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); // the first frame can predate `last`
      last = now;
      if (!seen) return;
      const { art: st, months: mo } = live.current;
      const key = `${st}-${mo}`;
      if (key !== painted || (st === "sound" && !reduced)) {
        s.clearRect(0, 0, W, H);
        s.fillStyle = "#fff";
        (shapes(mo)[st] ?? play)(s, reduced ? 1 : now / 1000);
        const px = s.getImageData(0, 0, W, H).data;
        for (let i = 0; i < goal.length; i++) goal[i] = px[i * 4 + 3] > ON ? 1 : 0;
        painted = key;
      }
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const cw = Math.round(canvas.clientWidth * dpr), ch = Math.round(canvas.clientHeight * dpr);
      if (!cw || !ch) return; // nowhere to draw yet, and the dots would have no size
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      ctx.clearRect(0, 0, cw, ch);
      // The grid is centred both ways. When there isn't room for all of it, every side gives up the same.
      const cell = Math.min(cw / W, ch / (H - 6)), ox = (cw - cell * W) / 2, oy = (ch - cell * H) / 2;
      const g = ctx.createLinearGradient(0, ch, 0, 0);
      [[0.08, "--peach"], [0.32, "--amber"], [0.5, "--yellow"], [0.8, "--yellow"], [1, "--lilac"]].forEach(([at, name]) => g.addColorStop(at as number, look.getPropertyValue(name as string).trim() || "#f2fb56"));
      const lit = new Path2D(), dim = new Path2D();
      for (let i = 0; i < val.length; i++) {
        val[i] = reduced ? goal[i] : val[i] + (goal[i] - val[i]) * Math.min(1, dt * pace[i]);
        const cx = i % W, cy = (i / W) | 0;
        const near = Math.max(0, 1 - Math.hypot(cx + 0.5 - mouse.x, cy + 0.5 - mouse.y) / 5);
        const v = Math.min(1, val[i] + near * 0.45);
        const rad = cell * (0.07 + v * 0.37);
        const x = ox + (cx + 0.5) * cell, y = oy + (cy + 0.5) * cell;
        const p = v > 0.06 ? lit : dim;
        p.moveTo(x + rad, y);
        p.arc(x, y, rad, 0, 6.2832);
      }
      // Quiet dots carry on into any space beside the grid.
      for (let k = 1; ox - (k - 0.5) * cell > 0; k++) for (let j = 0; j < H; j++) for (const x of [ox - (k - 0.5) * cell, cw - ox + (k - 0.5) * cell]) {
        const y = oy + (j + 0.5) * cell, rad = cell * 0.07;
        dim.moveTo(x + rad, y); dim.arc(x, y, rad, 0, 6.2832);
      }
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.fill(dim);
      ctx.fillStyle = g;
      ctx.fill(lit);
    };
    raf = requestAnimationFrame(frame);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerleave", out);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", out);
    };
  }, [reduced]);

  return <canvas ref={ref} className="dotscreen" aria-hidden="true" />;
}
