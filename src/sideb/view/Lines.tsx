import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { BEAT, END, MOST_DOTS, REST, STEP, barOf, barsOf, clamp, lineAt, type Dot } from "../model";
import { effectOf } from "../sound/fx";
import { studio, useStudio, type Strip } from "../studio";
import { sideText, toneText } from "./Sound";
import { Btn, Pick, follow, gesture, pct, sideOf, useFrame } from "./ui";
import { w } from "@/content/say";

/*
  AUTOMATION
  A line over the bars for anything that can be turned. While the piece plays,
  the line turns it. Dots are made and taken away the way notes are.
*/
type Target = { to: string; name: string; group: string; show: (v: number) => string; now: number };
function targets(id: Strip): Target[] {
  const p = studio.s.piece, l = id === null ? null : p.layers.find((x) => x.id === id), own = l ? l.fx ?? [] : p.master?.fx ?? [], mix = w("Mix"), t = (v: number) => { const x = v * 2 - 1; return Math.abs(x) < 0.01 ? 0 : x; };
  const first: Target[] = l ? [{ to: "vol", name: w("Volume"), group: mix, show: pct, now: l.vol }, { to: "pan", name: w("Left and right"), group: mix, show: (v) => sideText(t(v)), now: (l.pan + 1) / 2 }, { to: "tone", name: w("Tone"), group: mix, show: (v) => toneText(t(v)), now: (l.tone + 1) / 2 }, { to: "room", name: w("Room"), group: mix, show: pct, now: l.room }, { to: "echo", name: w("Echo"), group: mix, show: pct, now: l.echo }] : [{ to: "vol", name: w("Volume"), group: mix, show: pct, now: (p.master ?? REST).vol }];
  return [...first, ...own.flatMap((e, n) => { const def = effectOf(e.kind)!, twin = own.filter((x) => x.kind === e.kind).length > 1 ? ` ${own.slice(0, n + 1).filter((x) => x.kind === e.kind).length}` : ""; return def.params.flatMap((q, i): Target[] => (q.fixed ? [] : [{ to: `fx:${e.id}:${i}`, name: w(q.name), group: w(def.name) + twin, show: q.show, now: e.v[i] ?? q.def }])); })];
}
const waves = (n: number) => Array.from({ length: n + 1 }, (_, i) => i);
export function Lines({ id }: { id: Strip }) {
  const s = useStudio(), all = targets(id), { autos } = studio.stripOf(id), [picked, setPicked] = useState<number | null>(null), a = autos.find((x) => x.id === picked) ?? autos[0], t = a && all.find((x) => x.to === a.to), B = barOf(s.piece), end = Math.max(1, barsOf(s.piece)) * B, free = all.filter((x) => !autos.some((y) => y.to === x.to));
  const add = (to: string) => { const x = all.find((q) => q.to === to); if (x) setPicked(studio.addLine(id, to, [{ t: 0, v: Math.round(x.now * 1000) / 1000 }])); }, full = (x: Target) => (x.group === w("Mix") ? x.name : `${x.group}, ${x.name}`);
  const more = <Pick className="ln-add" label="" text={w("Add a line")} value="" options={free.map((x) => [x.to, x.name, x.group] as const)} onPick={add} />;
  if (!a || !t) return <div className="ed-empty"><p>{w("A line turns something while the piece plays: a fade at the end, a filter that slowly opens. Pick what it should move.")}</p><div className="ln-first">{more}</div></div>;
  // The loop that is set, or all of it.
  const [from, to] = s.loop && s.range ? s.range : [0, end], now = Math.max(t.now, a.to === "vol" ? 0.4 : 0), over = (dots: Dot[]) => { const before = lineAt(a.dots, from), after = lineAt(a.dots, to), out = a.dots.filter((d) => d.t < from || d.t > to); if (from > 0 && dots[0].v !== before) dots = [{ t: from - 1, v: before }, ...dots]; if (to < end && dots[dots.length - 1].v !== after) dots = [...dots, { t: to + 1, v: after }]; studio.setLine(id, a.id, { dots: [...out.filter((d) => d.t < from - 1 || d.t > to + 1), ...dots].sort((x, y) => x.t - y.t) }); };
  const span = to - from, SHAPES: [string, () => Dot[]][] = [[w("Fade in"), () => [{ t: from, v: 0 }, { t: from + Math.min(span, B * 4), v: now }]], [w("Fade out"), () => [{ t: Math.max(from, to - B * 4), v: now }, { t: to, v: 0 }]], [w("Rise"), () => [{ t: from, v: 0.1 }, { t: to, v: 1 }]], [w("Up and down"), () => waves(Math.max(2, Math.min(64, Math.round(span / B)))).map((i, _, all) => ({ t: Math.round(from + (span * i) / (all.length - 1)), v: i % 2 ? 0.9 : 0.25 }))]];
  return (
    <div className="ln">
      <div className="ln-side" data-lenis-prevent="">
        <ul className="ln-list">{autos.map((x) => { const q = all.find((y) => y.to === x.to); return q && <li key={x.id} data-on={x === a || undefined} data-off={!x.on || undefined}><button type="button" className="fx-pow" role="switch" aria-checked={x.on} aria-label={w("{name} on", { name: full(q) })} data-tip={x.on ? w("Turn it off") : w("Turn it on")} onClick={() => studio.setLine(id, x.id, { on: !x.on })} /><button type="button" className="fx-name" aria-pressed={x === a} data-tip={full(q)} onClick={() => setPicked(x.id)}>{full(q)}</button><Btn icon="bin" label={w("Delete this line")} onClick={() => studio.dropLine(id, x.id)} /></li>; })}</ul>
        {more}
      </div>
      <div className="ln-main">
        <div className="ln-top"><p>{w("Press to add a dot. Drag it anywhere. Press it again to take it away.")}</p>{SHAPES.map(([name, make]) => <button key={name} type="button" onClick={() => over(make())}>{name}</button>)}<button type="button" disabled={a.dots.length < 2} onClick={() => studio.setLine(id, a.id, { dots: [{ t: 0, v: Math.round(t.now * 1000) / 1000 }] })}>{w("Clear")}</button></div>
        <Graph key={a.id} id={id} line={a.id} dots={a.dots} target={t} B={B} end={end} off={!a.on} />
      </div>
    </div>
  );
}
function Graph({ id, line, dots, target, B, end, off }: { id: Strip; line: number; dots: Dot[]; target: Target; B: number; end: number; off: boolean }) {
  const s = useStudio(), box = useRef<HTMLDivElement>(null), area = useRef<HTMLDivElement>(null), play = useRef<HTMLElement>(null), [[vw, H], setSize] = useState<[number, number]>([0, 0]), hand = useRef(""), skip = useRef(false), [tip, setTip] = useState<Dot | null>(null), now = useRef(dots); now.current = dots;
  useLayoutEffect(() => { const el = box.current!, f = () => setSize([el.clientWidth - sideOf(el), area.current!.clientHeight]); f(); const o = new ResizeObserver(f); o.observe(el); return () => o.disconnect(); }, []);
  const bars = Math.max(4, Math.ceil(end / B) + 1), bw = Math.max(26, vw / bars), k = bw / B, W = bars * bw, grid = bw >= 140 ? STEP : bw >= 60 ? BEAT / 2 : BEAT, y = (v: number) => 8 + (1 - v) * (H - 16), every = bw >= 40 ? 1 : bw >= 22 ? 2 : 4;
  useFrame((t) => { const el = play.current; if (el) el.style.translate = `${(t * k).toFixed(1)}px 0`; const b = box.current!; if (s.playing && b.scrollWidth > b.clientWidth + 2 && !b.matches(":active") && (t * k < b.scrollLeft || t * k > b.scrollLeft + vw - 8)) b.scrollLeft = t * k; });
  const put = (next: Dot[], tag = "") => studio.setLine(id, line, { dots: next.sort((a, b) => a.t - b.t) }, tag), spot = (px: number, py: number): Dot => ({ t: clamp(Math.round(px / k / grid) * grid, 0, Math.min(bars * B, END)), v: Math.round(clamp(1 - (py - 8) / (H - 16), 0, 1) * 1000) / 1000 });
  const drag = (e: React.PointerEvent, was: Dot, fresh: boolean, tag: string) => {
    const el = area.current!, r = el.getBoundingClientRect(), b = box.current!, side = sideOf(b), dx = fresh ? 0 : e.clientX - r.left - was.t * k, dy = fresh ? 0 : e.clientY - r.top - y(was.v); let held = was;
    follow({ ...e, currentTarget: el, pointerId: e.pointerId, clientX: e.clientX, clientY: e.clientY } as React.PointerEvent, b, (px, py) => {
      const list = now.current, i = list.findIndex((d) => d.t === held.t), lo = list[i - 1], hi = list[i + 1], to = spot(px - side - dx, py - el.offsetTop - dy);
      to.t = clamp(to.t, lo ? lo.t + 1 : 0, hi ? hi.t - 1 : Infinity); if (i < 0) return; put(list.map((d, j) => (j === i ? to : d)), tag); held = to; setTip(to);
    }, (moved) => { setTip(null); if (!moved && !fresh && now.current.length > 1) put(now.current.filter((d) => d.t !== was.t)); });
  };
  const down = (e: React.PointerEvent) => {
    hand.current = e.pointerType; skip.current = false; if (e.button) return; const hit = (e.target as Element).closest<HTMLElement>("[data-t]");
    if (hit) { e.preventDefault(); skip.current = true; const d = now.current.find((q) => q.t === +hit.dataset.t!); if (d) drag(e, d, false, gesture()); return; }
    if (e.pointerType === "mouse") { e.preventDefault(); const tag = gesture(), d = add(e, tag); if (d) drag(e, d, true, tag); }
  };
  const add = (e: { clientX: number; clientY: number }, tag = "") => { const r = area.current!.getBoundingClientRect(), d = spot(e.clientX - r.left, e.clientY - r.top); if (now.current.length >= MOST_DOTS) { studio.set({ error: w("This line is full. Take some dots away first.") }); return null; } put([...now.current.filter((q) => q.t !== d.t), d], tag); return d; };
  const nudge = (e: React.KeyboardEvent, d: Dot) => { const m = ({ ArrowUp: [0, 0.02], ArrowDown: [0, -0.02], ArrowRight: [grid, 0], ArrowLeft: [-grid, 0] } as Record<string, [number, number]>)[e.key]; if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); e.stopPropagation(); if (dots.length > 1) put(dots.filter((q) => q !== d)); return; } if (!m) return; e.preventDefault(); e.stopPropagation(); const i = dots.indexOf(d), to = { t: clamp(d.t + m[0], dots[i - 1] ? dots[i - 1].t + 1 : 0, dots[i + 1] ? dots[i + 1].t - 1 : bars * B), v: clamp(d.v + m[1], 0, 1) }; put(dots.map((q) => (q === d ? to : q)), "nudge"); };
  const path = useMemo(() => (H ? [`M0 ${y(dots[0].v).toFixed(1)}`, ...dots.map((d) => `L${(d.t * k).toFixed(1)} ${y(d.v).toFixed(1)}`), `L${W} ${y(dots[dots.length - 1].v).toFixed(1)}`].join("") : ""), [dots, k, H, W]);
  return (
    <div className="gr ln-graph" ref={box} data-lenis-prevent="" data-off={off || undefined}>
      <div className="gr-in" style={{ width: `calc(var(--side) + ${W}px)` }}>
        <div className="gr-row gr-top"><span className="gr-name" data-side="" /><div className="gr-count" aria-hidden="true">{Array.from({ length: Math.ceil(bars / every) }, (_, i) => <span key={i} data-bar="" style={{ left: i * every * bw }}>{i * every + 1}</span>)}</div></div>
        <div className="ln-body"><div className="ln-scale"><span>{target.show(1)}</span><span>{target.show(0.5)}</span><span>{target.show(0)}</span></div>
          <div className="ln-area" ref={area} onPointerDown={down} onClick={(e) => { if (skip.current || hand.current === "mouse") { skip.current = false; return; } if (e.detail) add(e); }} style={{ "--w": `${bw}px`, "--cell": `${grid * k}px` } as CSSProperties}>
            {H > 0 && <svg width={W} height={H} aria-hidden="true"><path className="ln-fill" d={`${path}L${W} ${H}L0 ${H}z`} /><path className="ln-line" d={path} /></svg>}
            {end < bars * B && <i className="ln-end" style={{ left: end * k }} />}
            {dots.map((d) => <button key={d.t} type="button" data-t={d.t} aria-label={w("Dot at bar {bar}, {value}. Arrow keys move it, Delete takes it away.", { bar: Math.floor(d.t / B) + 1, value: target.show(d.v) })} style={{ left: Math.max(6, d.t * k), top: y(d.v) }} onKeyDown={(e) => nudge(e, d)} />)}
            {tip && <output style={{ left: clamp(tip.t * k, 30, W - 30), top: y(tip.v) < 40 ? y(tip.v) + 14 : y(tip.v) - 34 }}>{target.show(tip.v)}</output>}
          </div></div>
        <i className="gr-line ln-play" ref={play} />
      </div>
    </div>
  );
}
