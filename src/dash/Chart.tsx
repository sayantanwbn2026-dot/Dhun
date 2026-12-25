import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Point } from "@/server/dash.server";

/*
  One line for these days and a quiet one for the days before, on the same
  scale. The pointer, a finger or the arrow keys read out one moment at a time,
  and the same numbers are there as a table.
*/
const H = 280, TOP = 12, FOOT = 28;
/** Round steps, three or four of them, that reach the highest point. */
export function steps(most: number, whole: boolean) {
  if (most <= 0) return [0, 1];
  const raw = most / 4, p = 10 ** Math.floor(Math.log10(raw)), step = Math.max(whole ? 1 : 0, [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw && (!whole || Number.isInteger(s))) ?? p * 10);
  return Array.from({ length: Math.ceil(most / step - 1e-9) + 1 }, (_, i) => i * step);
}
const date = (k: string) => new Date(`${k}:00Z`);
const said = (k: string, step: string, long: boolean) => date(k).toLocaleString("en", { timeZone: "UTC", ...(step === "hour" ? { ...(long ? { day: "numeric", month: "short" } : {}), hour: "numeric" } : step === "month" ? { month: long ? "long" : "short", ...(long ? { year: "numeric" } : {}) } : { ...(long ? { weekday: "short" } : {}), day: "numeric", month: "short" }) });

export function Chart({ points, step, name, before, value, axis, pick }: { points: Point[]; step: string; name: string; before: string; value: (n: number) => string; axis: (n: number) => string; pick: "money" | "n" }) {
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(0), [at, setAt] = useState<number | null>(null), [table, setTable] = useState(false), id = useId();
  useEffect(() => { const el = box.current; if (!el) return; const o = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width))); o.observe(el); return () => o.disconnect(); }, [table]);
  useEffect(() => setAt(null), [points, pick]);
  const now = points.map((p) => p[pick]), was = points.map((p) => (pick === "money" ? p.wasMoney : p.wasN)), most = Math.max(0, ...was, ...now.map((n) => n ?? 0)), marks = steps(most, pick === "n"), high = marks.at(-1)!;
  const left = Math.max(28, ...marks.map((m) => axis(m).length * 7.5 + 14)), wide = Math.max(0, w - left - 8), n = points.length;
  const x = (i: number) => left + (n > 1 ? (i / (n - 1)) * wide : wide / 2), y = (v: number) => TOP + (1 - v / high) * (H - TOP - FOOT);
  const line = (v: (number | null)[]) => v.map((a, i) => (a === null ? "" : `${i && v[i - 1] !== null ? "L" : "M"}${x(i).toFixed(1)} ${y(a).toFixed(1)}`)).join("");
  const last = now.reduce<number>((l, v, i) => (v === null ? l : i), -1), every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(wide / (step === "hour" ? 62 : 70)))));
  const near = (e: PointerEvent) => { if (!n || !wide) return; const r = e.currentTarget.getBoundingClientRect(); setAt(Math.min(n - 1, Math.max(0, Math.round(((e.clientX - r.left - left) / wide) * (n - 1))))); };
  const key = (e: KeyboardEvent) => {
    const to = { ArrowLeft: (at ?? last) - 1, ArrowRight: (at ?? last - 1) + 1, Home: 0, End: n - 1 }[e.key];
    if (e.key === "Escape") setAt(null);
    if (to === undefined || !n) return;
    e.preventDefault(); setAt(Math.min(n - 1, Math.max(0, to)));
  };
  const p = at === null ? null : points[at], any = most > 0;
  return (
    <figure className="da-chart">
      <figcaption>
        <ul><li><i />{name}</li><li><i data-was="" />{before[0].toUpperCase() + before.slice(1)}</li></ul>
        {n > 0 && <button type="button" className="link" aria-pressed={table} onClick={() => setTable(!table)}>{table ? "Show the chart" : "Show as a table"}</button>}
      </figcaption>
      {table ? (
        <div className="da-table-box" tabIndex={0} role="region" aria-label={`${name}, as a table`}>
          <table className="da-table"><thead><tr><th scope="col">When</th><th scope="col">{name}</th><th scope="col">{before[0].toUpperCase() + before.slice(1)}</th></tr></thead>
            <tbody>{points.map((q, i) => <tr key={q.at}><th scope="row">{said(q.at, step, true)}</th><td>{now[i] === null ? "Still to come" : value(now[i])}</td><td>{value(was[i])}</td></tr>)}</tbody></table>
        </div>
      ) : (
        <div className="da-plot" ref={box} style={{ height: H }} role="group" aria-roledescription="chart" aria-label={`${name} by ${step}. Use the left and right arrow keys to read each one.`} tabIndex={n ? 0 : undefined} onPointerMove={near} onPointerDown={near} onPointerLeave={(e) => { if (e.pointerType === "mouse") setAt(null); }} onKeyDown={key} onBlur={() => setAt(null)}>
          {w > 0 && <svg width={w} height={H} aria-hidden="true">
            {marks.map((m) => <g key={m}><line x1={left} x2={w} y1={Math.round(y(m)) + 0.5} y2={Math.round(y(m)) + 0.5} className={m ? "da-grid" : "da-base"} />{(any || !m) && <text x={left - 10} y={y(m) + 4} textAnchor="end">{axis(m)}</text>}</g>)}
            {points.map((q, i) => (i % every === 0 && (i + every <= n || i === n - 1 || n - 1 - i >= every * 0.6) ? <text key={q.at} x={x(i)} y={H - 6} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}>{said(q.at, step, false)}</text> : null))}
            {any && last >= 0 && <path d={`${line(now)}L${x(last).toFixed(1)} ${y(0)}L${x(0).toFixed(1)} ${y(0)}Z`} className="da-fill" />}
            {any && <path d={line(was)} className="da-was" />}
            {any && <path d={line(now)} className="da-now" />}
            {at !== null && <line x1={x(at)} x2={x(at)} y1={TOP} y2={H - FOOT} className="da-cross" />}
            {any && at !== null && <circle cx={x(at)} cy={y(was[at])} r="4" className="da-dot" data-was="" />}
            {any && (at === null ? last >= 0 : now[at] !== null) && <circle cx={x(at ?? last)} cy={y(now[at ?? last]!)} r="4.5" className="da-dot" />}
          </svg>}
          {!any && <p className="da-empty">{n ? "Nothing was sold in these days." : "The line starts with the first order."}</p>}
          <div className="da-tell" id={id} role="status" data-on={p ? "" : undefined} style={p ? { left: Math.min(Math.max(0, x(at!) + (x(at!) > w * 0.6 ? -196 : 16)), Math.max(0, w - 180)) } : undefined}>
            {p && <><p>{said(p.at, step, true)}</p><dl><div><dd>{now[at!] === null ? "Still to come" : value(now[at!]!)}</dd><dt><i />{name}</dt></div><div><dd>{value(was[at!])}</dd><dt><i data-was="" />{said(p.was, step, true)}</dt></div></dl></>}
          </div>
        </div>
      )}
    </figure>
  );
}
