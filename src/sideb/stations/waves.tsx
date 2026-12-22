import { useEffect, useRef } from "react";
import { noteName } from "../data";
import { sb, useSideB, type PathPoint } from "../engine/engine";
import { Action, Canvas, Choice, Toggle, useCalm, useCompact, type Scene } from "../kit";

type Finger = { x: number; y: number; note: number; phase: number; trail: PathPoint[] };

/** A real water surface under the fingers. Pitch is height, brightness is right. */
export function WavesStage() {
  const compact = useCompact(), calm = useCalm();
  const W = compact ? 24 : 58, H = compact ? 26 : 38;
  const canvas = useRef<HTMLCanvasElement>(null), fingers = useRef(new Map<number, Finger>());
  const water = useRef({ W: 0, now: new Float32Array(0), old: new Float32Array(0), due: 0 });
  if (water.current.W !== W) water.current = { W, now: new Float32Array(W * H), old: new Float32Array(W * H), due: 0 };

  useEffect(() => {
    const el = canvas.current!;
    const read = (e: PointerEvent) => { const r = el.getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height)); return { x, note: Math.min(10, Math.floor(y * 11)), y }; };
    const near = (e: PointerEvent) => {
      const { x, y } = read(e);
      return sb.s.paths.find((p) => p.pts.some((q) => Math.hypot(q.x - x, (q.y + 0.5) / 11 - y) < 0.035));
    };
    let tap: { id: number; path: number; x: number; y: number; at: number } | null = null;
    const down = (e: PointerEvent) => {
      const on = near(e), p = read(e);
      tap = on ? { id: e.pointerId, path: on.id, x: e.clientX, y: e.clientY, at: e.timeStamp } : null;
      el.setPointerCapture(e.pointerId);
      sb.waveDown(e.pointerId, p.note, p.x);
      fingers.current.set(e.pointerId, { ...p, phase: 0, trail: [{ s: 0, x: p.x, y: p.y }] });
    };
    const move = (e: PointerEvent) => {
      const f = fingers.current.get(e.pointerId);
      if (!f) return;
      const p = read(e), turned = p.note !== f.note;
      sb.waveMove(e.pointerId, p.note, p.x, turned);
      Object.assign(f, p); f.trail.push({ s: 0, x: p.x, y: p.y });
      if (f.trail.length > 400) f.trail.shift();
    };
    const up = (e: PointerEvent) => {
      if (!fingers.current.delete(e.pointerId)) return;
      const made = sb.waveUp(e.pointerId);
      if (tap?.id === e.pointerId && e.timeStamp - tap.at < 260 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 8) { if (made) sb.dropPath(made.id); sb.dropPath(tap.path); }
    };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move);
    for (const n of ["pointerup", "pointercancel", "lostpointercapture"] as const) el.addEventListener(n, up);
    return () => { el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); for (const n of ["pointerup", "pointercancel", "lostpointercapture"] as const) el.removeEventListener(n, up); };
  }, []);

  const draw = ({ ctx, w, h, u }: Scene, heard: number, dt: number) => {
    const q = water.current, song = sb.songAt(heard), two = ((song % 32) + 32) % 32;
    // Where every sounding voice touches the water: fingers, and the heads of loops.
    const pushes: { x: number; y: number; note: number; f: { phase: number } }[] = [...fingers.current.values()].map((f) => ({ x: f.x, y: f.y, note: f.note, f }));
    const heads = sb.s.paths.map((p) => {
      const rel = (((two - p.start) % 32) + 32) % 32;
      if (song < p.born || rel > p.len || !sb.on) return null;
      let i = 0;
      while (i < p.pts.length - 1 && p.pts[i + 1].s <= rel) i++;
      const a = p.pts[i], b = p.pts[Math.min(i + 1, p.pts.length - 1)], t = b.s > a.s ? Math.min(1, (rel - a.s) / (b.s - a.s)) : 0;
      const head = { x: a.x + (b.x - a.x) * t, y: (a.y + (b.y - a.y) * t + 0.5) / 11, note: a.y, f: phases(p.id) };
      pushes.push(head);
      return head;
    });
    q.due = Math.min(4, q.due + dt * 60);
    for (; q.due >= 1; q.due--) {
      const { now, old } = q;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = y * W + x, v = now[i], n = 2 * v - old[i] + 0.2 * (now[i - 1] + now[i + 1] + now[i - W] + now[i + W] - 4 * v);
        old[i] = v + (n - v) * 0.985;
      }
      q.now = old; q.old = now;
      for (const p of pushes) {
        p.f.phase += (3 + p.note * 0.5) / 60;
        const i = Math.max(1, Math.min(H - 2, Math.round((1 - p.y) * (H - 1)))) * W + Math.max(1, Math.min(W - 2, Math.round(p.x * (W - 1))));
        q.now[i] = Math.sin(p.f.phase * Math.PI * 2) * 1.5;
      }
    }
    const sx = w / W, sy = h / H, dot = Math.max(1.5, 2 * u);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = Math.max(-1, Math.min(1, q.now[y * W + x] * 1.6)), a = Math.abs(v);
      ctx.fillStyle = a < 0.05 ? "rgba(255,255,255,0.2)" : v > 0.55 ? `rgb(247,${Math.round(250 - 95 * ((v - 0.55) / 0.45))},58)` : `rgba(${Math.round(255 - 21 * a)},${Math.round(255 - 5 * a)},${Math.round(255 - 189 * a)},${0.2 + a * 0.8})`;
      const d = dot * (1 + a * 0.8);
      ctx.fillRect((x + 0.5) * sx - d / 2, (y + 0.5) * sy - d / 2 - (calm ? 0 : v * 14 * u), d, d);
    }
    const grad = ctx.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0, "#fca272"); grad.addColorStop(0.35, "#fae65d"); grad.addColorStop(0.7, "#f2fb56"); grad.addColorStop(1, "#b9b4cc");
    const stroke = (pts: PathPoint[], y: (q: PathPoint) => number, alpha: number) => {
      if (pts.length < 2) return;
      ctx.globalAlpha = alpha; ctx.strokeStyle = grad; ctx.lineWidth = 2; ctx.lineJoin = "round"; ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x * w, y(p)) : ctx.moveTo(p.x * w, y(p)))); ctx.stroke(); ctx.globalAlpha = 1;
    };
    // Before anything is drawn, a slow line shows what the surface is for.
    if (!sb.s.paths.length && !fingers.current.size) {
      const t = calm ? 1 : Math.min(1, ((performance.now() / 4200) % 1.35)), n = Math.round(60 * t);
      const line = Array.from({ length: n }, (_, i) => ({ s: 0, x: 0.14 + (0.72 * i) / 59, y: 0.5 + 0.2 * Math.sin((i / 59) * Math.PI * 2.6) }));
      stroke(line, (k) => h * (1 - k.y), 0.55);
    }
    for (const p of sb.s.paths) stroke(p.pts, (k) => h * (1 - (k.y + 0.5) / 11), song < p.born ? 0.45 : 0.8);
    for (const f of fingers.current.values()) {
      stroke(f.trail, (k) => h * (1 - k.y), 1);
      const y = Math.round(h * (1 - (f.note + 0.5) / 11)) + 0.5;
      ctx.fillStyle = "rgba(255,255,255,0.3)"; ctx.fillRect(0, y, w, 1);
      ctx.fillStyle = "#fcfcfc"; ctx.font = `${Math.max(13, 15 * u)}px "Geist Variable", sans-serif`; ctx.textAlign = "right"; ctx.fillText(noteName(sb.waveMidi(f.note)), w - 8, y - 7);
    }
    for (const p of heads) if (p) { ctx.fillStyle = "#fcfcfc"; ctx.fillRect(p.x * w - 4 * u, h * (1 - p.y) - 4 * u, 8 * u, 8 * u); }
  };
  return <Canvas draw={draw} canvasRef={canvas} className="sb-water" />;
}
const store = new Map<number, { phase: number }>();
const phases = (id: number) => { let p = store.get(id); if (!p) store.set(id, (p = { phase: 0 })); return p; };

export function WavesControls() {
  const s = useSideB();
  return (
    <>
      <Choice label="Voice" value={s.lead} options={[[0, "Silk"], [1, "Reed"], [2, "Bell"]]} onPick={(lead) => sb.set({ lead })} />
      <Choice label="Echo" value={s.echo} options={[[0, "Off"], [1, "1/8"], [2, "3/16"]]} onPick={(echo) => { sb.set({ echo }); sb.setEcho(); }} />
      <Toggle label="Loop" on={s.waveLoop} onChange={(waveLoop) => sb.set({ waveLoop })} />
      <Action label="Clear" disabled={!s.paths.length} onClick={() => sb.clearPaths()}>Wipe {s.paths.length || ""}</Action>
    </>
  );
}
