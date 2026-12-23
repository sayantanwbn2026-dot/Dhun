import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useLook } from "@/content/look";
import { useSay, w } from "@/content/say";
import type { Values } from "@/content/types";
import { useShop } from "@/lib/shop";
import { useScrub } from "@/components/ui/useScrub";
import { tick } from "@/lib/sound";

const DAY = 86_400_000;
const GAP = 1.6;
const never = () => () => {};
const today = () => new Date().toDateString();

/** Same day `n` months on, or the last day of a shorter month. UTC, so no clock changes. */
function monthsOn(start: Date, n: number) {
  const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(start.getUTCDate(), last));
  return d;
}
const long = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
/** Keep "21 December" together; the year may drop to the next line. */
const dayOf = (d: Date) => long.format(d).replace(" ", "\u00a0");
const short = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** The whole term as one waveform, a stretch per month. Drag to read any day. */
export function Term({ v }: { v: Values }) {
  const { quote: { plan } } = useShop(), say = useSay(), look = useLook();
  // The date is only known in the browser; the prerendered page leaves it out.
  const stamp = useSyncExternalStore(never, today, () => null);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => setPicked(null), [plan.id]);

  const { months, days, start } = useMemo(() => {
    const now = stamp ? new Date(stamp) : new Date(2026, 0, 1);
    const start = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const edges = Array.from({ length: plan.months + 1 }, (_, i) => monthsOn(start, i));
    const months = edges.slice(0, -1).map((from, i) => ({ from, days: Math.round((+edges[i + 1] - +from) / DAY) }));
    return { months, days: months.reduce((n, m) => n + m.days, 0), start };
  }, [plan, stamp]);

  const { path, width } = useMemo(() => {
    const perDay = plan.months === 1 ? 4 : plan.months === 3 ? 2 : 0.5;
    let x = 0, k = 0, path = "";
    months.forEach((m, mi) => {
      const n = Math.round(m.days * perDay);
      for (let i = 0; i < n; i++, k++) {
        const swell = Math.sin(((i + 0.5) / n) * Math.PI) ** 0.6;
        const beat = Math.abs(Math.sin(k * 1.7) * 0.55 + Math.sin(k * 0.61 + mi) * 0.45);
        const h = 8 + swell * (24 + beat * 66);
        path += `M${(x + 0.18).toFixed(2)} ${(50 - h / 2).toFixed(1)}h.64v${h.toFixed(1)}h-.64z`;
        x += 1;
      }
      x += GAP;
    });
    return { path, width: x - GAP };
  }, [months, plan]);

  const day = Math.min(picked ?? days, days);
  const date = new Date(+start + (day - 1) * DAY);
  let left = day, month = 0;
  while (left > months[month].days) left -= months[month++].days;

  const go = (d: number) => {
    if (d === day) return;
    tick(1.1);
    setPicked(d);
  };
  const scrub = useScrub((f) => go(Math.floor(f * days) + 1));
  const end = new Date(+start + (days - 1) * DAY);

  return (
    <section className="term" id={look.anchor || undefined} aria-labelledby="term-h">
      <div className="term-top">
        <h2 className="head" id="term-h">{stamp ? say(v.title, { date: dayOf(end) }) : say(v.soon)}</h2>
        <p className="lead">{say(v.text)}</p>
      </div>
      <div className="wave" {...scrub} style={{ "--at": day / days } as React.CSSProperties}>
        <svg viewBox={`0 0 ${width} 100`} preserveAspectRatio="none" aria-hidden="true"><path d={path} /></svg>
        <svg className="wave-lit" viewBox={`0 0 ${width} 100`} preserveAspectRatio="none" aria-hidden="true"><path d={path} /></svg>
        <span className="wave-head" aria-hidden="true" />
        <input type="range" min={1} max={days} value={day} onChange={(e) => go(Number(e.target.value))}
          aria-label={w("Day of the plan")} aria-valuetext={`${say(v.day, { day, days })}, ${dayOf(date)}`} />
      </div>
      <div className="wave-months data" data-long={plan.months > 3 || undefined} aria-hidden="true" style={{ gridTemplateColumns: months.map((m) => `${m.days}fr`).join(" ") }}>
        {months.map((m, i) => <span key={i} data-on={i === month || undefined}>{stamp ? short.format(m.from) : i + 1}</span>)}
      </div>
      <p className="term-read">
        <span className="title">{say(v.day, { day, days })}{stamp && `, ${dayOf(date)}`}</span>
        <span className="quiet">{picked === null ? say(v.hint) : say(v.month, { n: month + 1, months: plan.months })}</span>
      </p>
    </section>
  );
}
