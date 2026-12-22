import { GROOVES } from "./data";

type Ctx = CanvasRenderingContext2D;
const rand = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

/** ground, shape, second shape, title */
const INKS = [
  ["#2f1170", "#b9b4cc", "#7a5bc8", "#fcfcfc"], ["#101012", "#eafa42", "#8d923a", "#fcfcfc"], ["#4a2a1a", "#fca272", "#a8562f", "#ffe9dc"], ["#1b4a78", "#beb9cc", "#2565a2", "#fcfcfc"],
  ["#3b1585", "#f79b34", "#6f3bb8", "#ffe7c8"], ["#1d5183", "#eafa42", "#2f74b4", "#fcfcfc"], ["#4d5120", "#fae65d", "#8d923a", "#fff6c4"], ["#7a5526", "#fff3d6", "#b98a48", "#fff3d6"],
];

/** Eight covers from one press: flat ink, one large shape, heavy grain, the title along the foot. */
export function drawCover(c: Ctx, size: number, i: number) {
  const [ground, a, b, ink] = INKS[i], s = size, P = Math.PI;
  c.save(); c.beginPath(); c.rect(0, 0, s, s); c.clip();
  c.fillStyle = ground; c.fillRect(0, 0, s, s);
  const m = s * 0.07;
  if (i === 0) for (let k = 0; k < 3; k++) {
    c.strokeStyle = k === 1 ? a : b; c.lineWidth = s * 0.11; c.lineCap = "round"; c.beginPath();
    for (let y = 0; y <= 40; y++) { const t = y / 40, x = s * (0.26 + k * 0.24) + Math.sin(t * P * 2.4 + k * 0.5) * s * 0.07 * (0.4 + t); const yy = s * (0.72 - t * 0.6); if (y) c.lineTo(x, yy); else c.moveTo(x, yy); }
    c.stroke();
  }
  if (i === 1) for (let k = 0; k < 4; k++) { const w = s * (0.62 - k * 0.12), y = s * (0.57 - k * 0.15), g = c.createLinearGradient(0, y + s * 0.13, 0, y); g.addColorStop(0, a); g.addColorStop(1, k > 1 ? "#26280f" : b); c.fillStyle = g; c.fillRect((s - w) / 2 + (k % 2 ? s * 0.05 : -s * 0.03), y, w, s * 0.13); }
  if (i === 2) { c.fillStyle = a; c.beginPath(); c.arc(s * 0.5, s * 0.5, s * 0.31, 0, P * 2); c.fill(); c.fillStyle = ground; for (let k = 0; k < 7; k++) c.fillRect(0, s * (0.42 + k * 0.06), s, s * (0.008 + k * 0.006)); c.fillStyle = b; c.fillRect(0, s * 0.74, s, s * 0.006); }
  if (i === 3) { c.strokeStyle = b; c.lineWidth = s * 0.012; for (let k = -12; k < 32; k++) { c.beginPath(); for (let t = 0; t <= 30; t++) { const y = (t / 30) * s, x = k * s * 0.05 + y * 0.45, d = Math.hypot(x - s * 0.52, y - s * 0.4), push = d < s * 0.34 ? (s * 0.34 - d) * 0.75 : 0, q = x + Math.sign(x - s * 0.52) * push; if (t) c.lineTo(q, y); else c.moveTo(q, y); } c.stroke(); } c.fillStyle = a; c.beginPath(); c.arc(s * 0.52, s * 0.4, s * 0.21, 0, P * 2); c.fill(); }
  if (i === 4) { const g = c.createLinearGradient(0, 0, 0, s * 0.75); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; for (let k = 0; k < 11; k++) { const w = s * (0.3 + 0.5 * Math.abs(Math.sin(k * 1.7 + 0.8))) * (0.5 + k * 0.06); c.fillRect(s * 0.5 - w / 2 + Math.sin(k * 2.3) * s * 0.06, s * (0.1 + k * 0.058), w, s * 0.034); } }
  if (i === 5) { c.lineWidth = s * 0.12; c.strokeStyle = a; c.beginPath(); c.arc(s * 0.36, s * 0.52, s * 0.25, P, P * 2); c.stroke(); c.strokeStyle = b; c.beginPath(); c.arc(s * 0.655, s * 0.3, s * 0.25, 0, P); c.stroke(); }
  if (i === 6) { for (let k = 7; k > 0; k--) { c.fillStyle = k % 2 ? a : b; c.beginPath(); c.arc(s * (0.5 - (7 - k) * 0.018), s * (0.42 + (7 - k) * 0.012), s * 0.052 * k, 0, P * 2); c.fill(); } }
  if (i === 7) { c.fillStyle = b; c.beginPath(); c.moveTo(s * 0.24, s * 0.5); c.lineTo(s * 0.56, s * 0.5); c.lineTo(s * 0.98, s * 0.8); c.lineTo(s * 0.5, s * 0.8); c.fill(); c.fillStyle = a; c.fillRect(s * 0.24, s * 0.1, s * 0.32, s * 0.4); c.fillStyle = ground; c.fillRect(s * 0.393, s * 0.1, s * 0.012, s * 0.4); }
  // Stipple: dense near the bottom, the way a worn screen prints.
  const r = rand(77 + i * 131), dot = s / 330;
  for (let k = 0; k < 15000; k++) { const y = r() ** 0.7 * s; c.fillStyle = r() < 0.55 ? ground : "rgba(0,0,0,0.4)"; c.fillRect(r() * s, y, dot, dot); }
  for (let k = 0; k < 2600; k++) { c.fillStyle = "rgba(255,255,255,0.14)"; c.fillRect(r() * s, r() * s, dot, dot); }
  c.fillStyle = ground; c.fillRect(0, s * 0.82, s, s * 0.18);
  c.fillStyle = ink; c.textBaseline = "alphabetic"; c.textAlign = "left"; c.font = `700 ${s * 0.088}px "Geist Variable", sans-serif`;
  if ("letterSpacing" in c) (c as Ctx & { letterSpacing: string }).letterSpacing = `${-s * 0.003}px`;
  c.fillText(GROOVES[i].name.toUpperCase(), m, s * 0.935);
  c.restore();
}
