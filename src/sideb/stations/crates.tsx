import { useEffect, useRef, useState } from "react";
import { GROOVES } from "../data";
import { drawCover } from "../covers";
import { COMPACT } from "../media";
import { sb, useSideB } from "../engine/engine";
import { Action, Row, Toggle, unit, useCalm } from "../kit";

/** How far each sleeve stands behind the next. */
const gap = () => (matchMedia(COMPACT).matches ? 30 : 40) * unit();

/** Shared with the controls, which describe the sleeve in front. */
let front = 0;
const watchers = new Set<() => void>();
const setFront = (i: number) => { if (i !== front) { front = i; watchers.forEach((f) => f()); void sb.press(i); } };
function useFront() { const [, go] = useState(0); useEffect(() => { const f = () => go((n) => n + 1); watchers.add(f); return () => { watchers.delete(f); }; }, []); return front; }

export function CratesStage() {
  const s = useSideB(), calm = useCalm(), at = useFront();
  const box = useRef<HTMLDivElement>(null), pos = useRef(front), goal = useRef(front), speed = useRef(0), held = useRef<{ y: number; from: number; t: number; v: number; moved: boolean } | null>(null);

  useEffect(() => {
    void sb.press(front);
    box.current!.querySelectorAll("canvas").forEach((c, i) => { const n = Math.round(330 * unit() * Math.min(2, devicePixelRatio)); c.width = c.height = n; void document.fonts.load('700 30px "Geist Variable"').then(() => drawCover(c.getContext("2d")!, n, i)); });
    let last = Math.round(pos.current);
    return sb.onFrame((_, dt) => {
      if (!box.current) return;
      const step = gap(), h = held.current;
      if (!h) {
        // Critically damped: it lands once and stays.
        const k = 190, c = 2 * Math.sqrt(k), x = pos.current - goal.current;
        if (calm) pos.current = goal.current; else { speed.current += (-k * x - c * speed.current) * dt; pos.current += speed.current * dt; }
      }
      const now = Math.round(pos.current);
      if (now !== last) { last = now; sb.knock(900, 0.5, 0.03); }
      [...box.current!.querySelectorAll<HTMLElement>(".sb-sleeve")].forEach((el, i) => {
        const d = i - pos.current, away = Math.max(0, -d);
        el.style.transform = d >= 0 ? `translateY(${-step * d}px) scale(${0.95 ** d})` : `rotateX(${-80 * Math.min(1, away)}deg)`;
        el.style.opacity = away > 1 ? String(Math.max(0, 2 - away)) : "1";
        el.style.filter = d > 0.5 ? `brightness(${Math.max(0.35, 1 - 0.13 * d)})` : "";
        el.style.zIndex = String(20 - i);
      });
    });
  }, [calm]);

  const go = (i: number) => { goal.current = Math.max(0, Math.min(7, i)); setFront(goal.current); };
  const pull = () => { if (sb.s.pulling === null) void sb.pull(front); };
  const drop = () => {
    const h = held.current;
    if (!h) return;
    held.current = null;
    if (!h.moved) return;
    speed.current = h.v; go(Math.round(pos.current + h.v * 0.16));
  };
  return (
    <div className="sb-crate" ref={box} role="group" aria-label="Record crate. Use the arrow keys to flip and Enter to play." tabIndex={0}
      onKeyDown={(e) => {
        const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        if (d) { e.preventDefault(); go(goal.current + d); } else if (e.key === "Enter") { e.preventDefault(); pull(); }
      }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); held.current = { y: e.clientY, from: pos.current, t: e.timeStamp, v: 0, moved: false }; }}
      onPointerMove={(e) => {
        const h = held.current;
        if (!h) return;
        const dy = e.clientY - h.y;
        if (Math.abs(dy) > 5) h.moved = true;
        if (!h.moved) return;
        const next = Math.max(-0.2, Math.min(7.2, h.from + dy / (130 * unit()))), dt = Math.max(1, e.timeStamp - h.t) / 1000;
        h.v = h.v * 0.6 + ((next - pos.current) / dt) * 0.4; h.t = e.timeStamp; pos.current = next; setFront(Math.max(0, Math.min(7, Math.round(next))));
      }}
      onPointerUp={(e) => {
        const tap = held.current && !held.current.moved;
        drop();
        if (!tap) return;
        // A sleeve further back comes forward first; the front one is pulled.
        const r = box.current!.querySelectorAll<HTMLElement>(".sb-sleeve")[front].getBoundingClientRect();
        if (e.clientY < r.top) go(front + Math.max(1, Math.round((r.top - e.clientY) / gap())));
        else if (e.clientX > r.left && e.clientX < r.right) pull();
      }}
      onPointerCancel={drop} onLostPointerCapture={drop}>
      <i className="sb-crate-line" /><i className="sb-crate-line" />
      {GROOVES.map((g, i) => (
        <div key={g.name} className="sb-sleeve" data-pull={s.pulling === i || undefined} data-play={i === at ? "" : undefined} aria-hidden="true">
          <b className="sb-disc" /><canvas />
        </div>
      ))}
      <p className="sr-only" role="status">{GROOVES[at].name}{at === s.groove ? ", playing" : ""}</p>
    </div>
  );
}

export function CratesControls() {
  const s = useSideB(), i = useFront(), g = GROOVES[i];
  return (
    <>
      <Row label="Record">{g.name}</Row>
      <Row label="Tempo">{g.bpm} BPM</Row>
      <Row label="Key">{g.key}</Row>
      <Row label="Feel">{g.swing > 0.51 ? "Swung" : "Straight"}</Row>
      {i === s.groove && !s.track && s.status !== "asleep" ? <Row label="This one">Playing now</Row> : <Action label="Pull this one" disabled={s.pulling !== null} onClick={() => void sb.pull(i)}>{s.pulling === i ? (s.ready[i] ? "Next bar" : "Pressing") : "Play"}</Action>}
      {s.edited && <Toggle label="Keep my beat" on={s.keepBeat} onChange={(keepBeat) => sb.set({ keepBeat })} />}
    </>
  );
}
