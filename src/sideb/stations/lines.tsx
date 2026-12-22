import { useEffect, useRef } from "react";
import { sb, useSideB } from "../engine/engine";
import { Action, Canvas, Choice, Toggle, aim, useCalm, useCompact, type Scene } from "../kit";

type Swing = { amp: number; pick: number; at: number };
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
const HOT = [234, 250, 66], WARM = [252, 162, 114], REST = [84, 84, 88];
const BLEED = 40;

/** The rules that hold the page together, strung and tuned. */
export function LinesStage() {
  const compact = useCompact(), calm = useCalm();
  const count = compact ? 8 : 13, canvas = useRef<HTMLCanvasElement>(null);
  const strings = useRef<Swing[]>(Array.from({ length: 13 }, () => ({ amp: 0, pick: 0.5, at: 0 })));
  const ghosts = useRef<{ i: number; p: number; at: number }[]>([]);
  const size = useRef({ w: 1, h: 1, u: 1 });
  /** Strings 0, 6 and 12 are the page's own three rules. */
  const xOf = (i: number) => {
    const w = size.current.w - BLEED * 2;
    if (compact) return BLEED + ((i + 0.5) / 8) * w;
    const mid = 0.4983;
    return BLEED + w * (i <= 6 ? (i / 6) * mid : mid + ((i - 6) / 6) * (1 - mid));
  };

  useEffect(() => {
    sb.warmStrings();
    return sb.onSound((e) => {
      if (e.kind !== "string") return;
      const now = performance.now(), hit = strings.current[e.i];
      Object.assign(hit, { amp: e.v, pick: e.p, at: now });
      // An octave away, the related string trembles in sympathy.
      for (const j of [e.i - 5, e.i + 5]) { const n = strings.current[j]; if (n && now - n.at > 700) Object.assign(n, { amp: 0.09, pick: 0.5, at: now }); }
      if (e.auto) ghosts.current.push({ i: e.i, p: e.p, at: now });
    });
  }, []);

  useEffect(() => {
    const el = canvas.current!, last = new Map<number, { x: number; y: number; t: number }>();
    const local = (e: PointerEvent) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp }; };
    const pick = (y: number) => 0.08 + 0.42 * (1 - Math.abs(y / size.current.h - 0.5) * 2);
    const down = (e: PointerEvent) => {
      const p = local(e);
      last.set(e.pointerId, p);
      for (let i = 0; i < count; i++) if (Math.abs(p.x - xOf(i)) < (compact ? 14 : 8)) sb.pluckString(i, 0.6, pick(p.y));
      if (!sb.on) sb.power();
    };
    const move = (e: PointerEvent) => {
      for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
        const p = local(c), q = last.get(e.pointerId);
        last.set(e.pointerId, p);
        if (!q || p.x === q.x || !sb.ctx) continue;
        const speed = Math.hypot(p.x - q.x, p.y - q.y) / Math.max(4, p.t - q.t), v = Math.max(0.25, Math.min(1, 0.25 + speed / size.current.u / 4.5));
        const crossed = [];
        for (let i = 0; i < count; i++) { const x = xOf(i); if ((x > q.x) !== (x > p.x)) crossed.push(i); }
        if (p.x < q.x) crossed.reverse();
        for (const i of crossed) sb.pluckString(i, v, pick(q.y + ((xOf(i) - q.x) / (p.x - q.x)) * (p.y - q.y)));
      }
    };
    // A fast swipe can end past the edge. Count the strings it crossed on the way out.
    const gone = (e: PointerEvent) => { if (e.type === "pointerleave" && last.has(e.pointerId)) move(e); last.delete(e.pointerId); };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move);
    for (const n of ["pointerup", "pointercancel", "pointerleave"] as const) el.addEventListener(n, gone);
    aim.at = (x) => { for (let i = 0; i < count; i++) { const sx = xOf(i) - BLEED; if (Math.abs(x - sx) < 12) return { x: sx - 5, y: 0, w: 10, h: size.current.h }; } return null; };
    return () => {
      aim.at = null; el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move);
      for (const n of ["pointerup", "pointercancel", "pointerleave"] as const) el.removeEventListener(n, gone);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, compact]);

  const draw = ({ ctx, w, h, u }: Scene) => {
    size.current = { w, h, u };
    const now = performance.now();
    for (let i = 0; i < count; i++) {
      const s = strings.current[i], x = xOf(i), age = (now - s.at) / 1000, live = s.at && age < 1.2 ? (1 - age / 1.2) ** 2 : 0;
      const a = live * s.amp, c = a ? (age < 0.25 ? mix(HOT, WARM, age / 0.25) : mix(WARM, REST, Math.min(1, (age - 0.25) / 0.95))) : REST;
      ctx.strokeStyle = `rgb(${c.map(Math.round).join()})`;
      ctx.lineWidth = i < 5 ? 2 : i < 9 ? 1.5 : 1;
      ctx.beginPath(); ctx.moveTo(x, 0);
      if (a > 0.002 && !calm) {
        const f = 5 + (6 * i) / 12, amp = 22 * u * a;
        for (let k = 1; k <= 40; k++) {
          let d = 0;
          for (let n = 1; n <= 3; n++) d += Math.sin((n * Math.PI * k) / 40) * (Math.sin(n * Math.PI * s.pick) / n) * Math.cos(2 * Math.PI * f * n * age);
          ctx.lineTo(x + d * amp, (k / 40) * h);
        }
      } else ctx.lineTo(x, h);
      ctx.stroke();
      ctx.fillStyle = "#fcfcfc"; ctx.fillRect(x - 3, 0, 6, 6); ctx.fillRect(x - 3, h - 6, 6, 6);
    }
    // The hand that plays the loop back.
    ghosts.current = ghosts.current.filter((g) => now - g.at < 260);
    for (const g of ghosts.current) {
      const x = xOf(g.i), y = h * (0.5 - (0.5 - g.p) * 0.9), k = 12 * u;
      ctx.strokeStyle = `rgba(234,250,66,${0.7 * (1 - (now - g.at) / 260)})`; ctx.lineWidth = 1.5; ctx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.moveTo(x + sx * k, y + sy * k * 0.4); ctx.lineTo(x + sx * k, y + sy * k); ctx.lineTo(x + sx * k * 0.4, y + sy * k); }
      ctx.stroke();
    }
  };
  return <Canvas draw={draw} canvasRef={canvas} className="sb-strings" />;
}

export function LinesControls() {
  const s = useSideB(), tune = (p: Parameters<typeof sb.set>[0]) => { sb.set(p); sb.warmStrings(); };
  return (
    <>
      <Choice label="Tone" value={s.tone} options={[[0, "Nylon"], [1, "Steel"], [2, "Glass"]]} onPick={(tone) => tune({ tone })} />
      <Choice label="Octave" value={s.octave} options={[[-1, "Low"], [0, "Mid"], [1, "High"]]} onPick={(octave) => tune({ octave })} />
      {!s.track && <Toggle label="Follow chords" on={s.follow} onChange={(follow) => tune({ follow })} />}
      <Toggle label="Loop" on={s.lineLoop} onChange={(lineLoop) => sb.set({ lineLoop })} />
      <Action label="Clear" disabled={!s.lines.length} onClick={() => sb.set({ lines: [] })}>Wipe {s.lines.length || ""}</Action>
    </>
  );
}
