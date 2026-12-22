import { Link } from "@tanstack/react-router";
import { BuyLink } from "@/components/ui/BuyButton";
import { useEffect, useRef, useState } from "react";
import { CONFIG } from "@/config";
import { INDIA, REGIONS, money, usd } from "@/lib/pricing";
import { SIDE_B } from "../data";
import { sb } from "../engine/engine";
import { Action, Canvas, Meter, Row, unit, useCalm, useCompact, type Scene } from "../kit";

const STOPS = SIDE_B.markets.map((code) => (code === "IN" ? INDIA : REGIONS.find((r) => r.code === code)!)), LAST = STOPS.length - 1;
const lockAt = (p: number) => Math.exp(-(((p - Math.round(p)) / 0.17) ** 2));
const dial = { pos: 0, set: false, scan: null as null | { from: number; t0: number; bar: number } };

function home() {
  const region = /-([A-Z]{2})\b/.exec(navigator.language)?.[1], i = STOPS.findIndex((s) => s.code === region);
  return i >= 0 && i < LAST ? i : 0;
}

/** The same record through eight countries' radios. Only India's comes in clear. */
export function IndiaStage() {
  const compact = useCompact(), calm = useCalm(), [at, setAt] = useState(0);
  const speed = useRef(0), held = useRef<{ x: number; t: number } | null>(null), name = useRef<HTMLParagraphElement>(null), knob = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!dial.set) { dial.pos = home(); dial.set = true; }
    setAt(Math.round(dial.pos));
    let last = -1, shown = "", clear = dial.pos === LAST ? 1 : 0, shuffle = 0;
    const off = sb.onFrame((t, dt) => {
      const sc = dial.scan;
      if (sc) {
        const bars = Math.max(0, (t - sc.t0) / sc.bar), beats = Math.min(1, bars / 4), n = LAST - sc.from, k = beats * n, i = Math.floor(k), f = k - i;
        // Rest on each station, then move to the next in time with the music.
        dial.pos = Math.min(LAST, sc.from + i + (f < 0.5 ? 0 : ((f - 0.5) * 2) ** 2 * (3 - 4 * (f - 0.5))));
        if (beats >= 1) { dial.pos = LAST; dial.scan = null; }
      } else if (!held.current) {
        const near = Math.round(dial.pos), pull = near - dial.pos;
        if (calm) dial.pos = near;
        else { speed.current *= Math.exp(-dt * 3.2); if (Math.abs(speed.current) < 1.4) speed.current += (pull * 60 - speed.current * 13) * dt; dial.pos += speed.current * dt; }
        if (dial.pos < 0 || dial.pos > LAST) { dial.pos = Math.max(0, Math.min(LAST, dial.pos)); speed.current = 0; }
      }
      const i = Math.round(dial.pos), lock = lockAt(dial.pos), india = i === LAST ? lock : 0;
      // The clear signal arrives over about 400 ms.
      clear += (india * india - clear) * Math.min(1, dt * 7);
      sb.tune(lock, clear, Math.abs(dial.pos - i) * 2);
      sb.light.power = Math.min(sb.light.power, 0.45 + 0.55 * clear);
      if (i !== last) { last = i; setAt(i); if (sb.on) sb.touch("india"); }
      if (t - shuffle > 0.05 || lock > 0.9) {
        shuffle = t;
        const text = [...STOPS[i].name].map((c, k) => (c === " " || lock > 0.55 + (k / 20) * 0.4 ? c : String.fromCharCode(97 + Math.floor(Math.random() * 26)))).join("");
        if (text !== shown && name.current) name.current.textContent = shown = text;
      }
      knob.current?.setAttribute("aria-valuenow", String(i + 1));
      knob.current?.setAttribute("aria-valuetext", STOPS[i].name);
    });
    return () => { off(); dial.scan = null; };
  }, [calm]);

  const per = () => (compact ? Math.max(110, 150 * unit()) : 118 * unit());
  const draw = ({ ctx, w, h, u }: Scene) => {
    const y = Math.round(h * (compact ? 0.52 : 0.5)) + 0.5, gap = per(), mid = w / 2;
    // Desktop: the needle travels. Phone: the scale does.
    const x0 = compact ? mid - dial.pos * gap : mid - (LAST / 2) * gap, xn = compact ? mid : x0 + dial.pos * gap;
    ctx.fillStyle = "rgba(255,255,255,0.4)"; ctx.fillRect(0, y, w, 1);
    for (let k = -12; k <= LAST * 10 + 12; k++) { const x = Math.round(x0 + (k * gap) / 10); if (x < 0 || x > w) continue; const tall = k % 10 === 0 && k >= 0 && k <= LAST * 10; ctx.fillStyle = tall ? "#fcfcfc" : "rgba(255,255,255,0.35)"; ctx.fillRect(x, y - (tall ? 17 : 7) * u, 1, (tall ? 34 : 14) * u); }
    ctx.font = `${Math.max(13, 14 * u)}px "Geist Variable", sans-serif`; ctx.textAlign = "center";
    STOPS.forEach((s, i) => { const x = x0 + i * gap; ctx.fillStyle = i === Math.round(dial.pos) ? "#eafa42" : "#a3a3a8"; if (x > 24 && x < w - 24) ctx.fillText(s.name, x, y - 30 * u); });
    ctx.fillStyle = "#eafa42"; ctx.fillRect(xn - 1, y - 24 * u, 2, 90 * u);
    // The wheel: brushed dark metal, half of it below the edge.
    const R = (compact ? 190 : 210) * u, cy = h + R * (compact ? 0.38 : 0.12), turn = dial.pos * 0.85;
    ctx.save(); ctx.translate(mid, cy);
    const g = ctx.createConicGradient(turn * 0.12 + 0.6, 0, 0);
    [0, 0.12, 0.25, 0.4, 0.5, 0.62, 0.75, 0.9, 1].forEach((k, i) => g.addColorStop(k, i % 2 ? "#3f3f45" : "#1b1b1e"));
    ctx.fillStyle = "#121214"; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.fill();
    ctx.strokeStyle = "#5a5a61"; ctx.lineWidth = 1.5;
    for (let k = 0; k < 120; k++) { const a = (k / 120) * Math.PI * 2 + turn; ctx.beginPath(); ctx.moveTo(Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95); ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R); ctx.stroke(); }
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R * 0.92, 0, 7); ctx.fill();
    ctx.rotate(turn - (LAST / 2) * 0.12 * 0); ctx.fillStyle = "#fcfcfc"; const a = -Math.PI / 2; ctx.rotate(a - turn + (dial.pos - LAST / 2) * 0.22); ctx.fillRect(R * 0.66, -1.5, R * 0.2, 3);
    ctx.restore();
  };

  const down = (e: React.PointerEvent) => { if ((e.target as Element).closest("a")) return; e.currentTarget.setPointerCapture(e.pointerId); held.current = { x: e.clientX, t: e.timeStamp }; dial.scan = null; speed.current = 0; if (!sb.on) sb.power(); };
  const move = (e: React.PointerEvent) => {
    const h = held.current;
    if (!h) return;
    const d = ((e.clientX - h.x) / per()) * (compact ? -1 : 1), dt = Math.max(1, e.timeStamp - h.t) / 1000;
    dial.pos = Math.max(0, Math.min(LAST, dial.pos + d)); speed.current = speed.current * 0.5 + (d / dt) * 0.5; held.current = { x: e.clientX, t: e.timeStamp };
  };
  const up = () => { held.current = null; speed.current = Math.max(-9, Math.min(9, speed.current)); };
  const step = (d: number) => { dial.scan = null; speed.current = 0; const from = Math.round(dial.pos), to = Math.max(0, Math.min(LAST, from + d)); dial.pos = to - (to - from) * 0.45; };
  const s = STOPS[at], india = at === LAST;
  return (
    <div className="sb-india" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
      <Canvas draw={draw} className="sb-fill" />
      <div ref={knob} className="sb-knob" role="slider" tabIndex={0} aria-label="Tuning dial" aria-valuemin={1} aria-valuemax={LAST + 1} aria-valuenow={at + 1} aria-valuetext={s.name}
        onKeyDown={(e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); step(d); } }} />
      <div className="sb-reading">
        <p className="sb-country sunrise" ref={name} aria-hidden="true">{s.name}</p>
        <p className="sb-home">{india ? <><b>{usd(CONFIG.plans.yearly.usd)}</b> for 12 months with us</> : <><b>{money(s.monthly, s.currency)}</b> a month at home</>}</p>
        {india && <BuyLink plan="yearly">Get Premium</BuyLink>}
      </div>
    </div>
  );
}

export function IndiaControls() {
  const [name, setName] = useState(STOPS[Math.round(dial.pos)].name);
  useEffect(() => { let last = -1; return sb.onFrame(() => { const i = Math.round(dial.pos); if (i !== last) { last = i; setName(STOPS[i].name); } }); }, []);
  const scan = () => { if (!sb.on) { sb.power(); return; } dial.scan = { from: name === "India" ? 0 : Math.round(dial.pos), t0: sb.nextBar(), bar: sb.stepDur * 16 }; };
  return (
    <>
      <Row label="Station">{name}</Row>
      <Row label="Signal"><Meter n={16} read={() => lockAt(dial.pos)} /></Row>
      <Action label="Scan" onClick={scan}>Find India</Action>
      <Row label="How it works"><Link className="sb-act" to="/" hash="how">Read</Link></Row>
    </>
  );
}
