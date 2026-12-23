import { CONFIG } from "@/config";
import { w } from "@/content/say";

function drawArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  start: number,
  inward: boolean
) {
  const chars = text.split("");
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const step = (Math.PI * 0.72) / Math.max(chars.length - 1, 1);
  chars.forEach((ch, i) => {
    const a = start + i * step * (inward ? -1 : 1);
    ctx.save();
    ctx.translate(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
    ctx.rotate(a + (inward ? Math.PI / 2 : -Math.PI / 2));
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  });
  ctx.restore();
}

export function createLabelTexture(side = w("SIDE A / PREMIUM")): HTMLCanvasElement {
  const size = 1024;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const cx = size / 2;
  const cy = size / 2;

  const g = ctx.createRadialGradient(cx * 1.18, cy * 0.72, 40, cx, cy, size * 0.5);
  g.addColorStop(0, "#E4C84A");
  g.addColorStop(0.28, "#D6DC3A");
  g.addColorStop(0.7, "#C8CE38");
  g.addColorStop(1, "#A7AD39");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.5 - 2, 0, Math.PI * 2);
  ctx.fill();

  // orange spill from 60° lobe (upper right)
  const spill = ctx.createRadialGradient(
    cx + size * 0.22,
    cy - size * 0.18,
    10,
    cx + size * 0.18,
    cy - size * 0.12,
    size * 0.42
  );
  spill.addColorStop(0, "rgba(247,155,52,0.55)");
  spill.addColorStop(0.45, "rgba(247,155,52,0.18)");
  spill.addColorStop(1, "rgba(247,155,52,0)");
  ctx.fillStyle = spill;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.5 - 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(20,22,8,0.55)";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.5 - 18, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(20,22,8,0.4)";
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.5 * 0.4, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "rgba(18, 20, 8, 0.72)";
  ctx.font = "600 28px 'Geist Mono Variable', monospace";
  drawArcText(
    ctx,
    `${CONFIG.brand}   33 1/3 RPM`,
    cx,
    cy,
    size * 0.5 - 48,
    Math.PI * 0.72,
    false
  );
  ctx.font = "600 24px 'Geist Mono Variable', monospace";
  drawArcText(
    ctx,
    side,
    cx,
    cy,
    size * 0.5 - 48,
    Math.PI * 1.85,
    true
  );

  // spindle hole
  ctx.globalCompositeOperation = "destination-out";
  ctx.beginPath();
  ctx.arc(cx, cy, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = "source-over";

  return c;
}
