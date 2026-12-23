import { useEffect, useMemo, useRef } from "react";
import { useMotionValueEvent, useReducedMotion, useSpring } from "framer-motion";
import { Frame } from "@/components/ui/Frame";
import { useActiveStep } from "@/components/ui/useActiveStep";
import { INDIA, REGIONS, money, usd } from "@/lib/pricing";
import { Go } from "@/content/Go";
import { useHeading } from "@/content/look";
import { useSay, w } from "@/content/say";
import type { Values } from "@/content/types";
import { useShop } from "@/lib/shop";

const C = { x: 440, y: 500 };
const PIVOT = { x: 905, y: 120 };
const ARM = 560;
const D = Math.hypot(PIVOT.x - C.x, PIVOT.y - C.y);
const TOWARD = (Math.atan2(C.y - PIVOT.y, C.x - PIVOT.x) * 180) / Math.PI;

/** Distance from the label edge is the price: $0 at the label, $20 at the rim. */
const radius = (usdPrice: number) => 120 + 280 * (usdPrice / 20);
/** Arm angle that puts the needle on a groove of radius r (law of cosines). */
const armAngle = (r: number) => TOWARD - (Math.acos((D * D + ARM * ARM - r * r) / (2 * D * ARM)) * 180) / Math.PI;

/** A mono decimal point takes a full cell; pull it in for display sizes. */
function Tight({ children }: { children: string }) {
  const [whole, cents] = children.split(".");
  return cents ? <>{whole}<span className="dot">.</span>{cents}</> : <>{whole}</>;
}

export function Grooves({ v }: { v: Values }) {
  const H = useHeading();
  const { region } = useShop(), say = useSay(), tour = v.tour.map((t: { code: string }) => t.code).join();
  const reduced = useReducedMotion();
  const stops = useMemo(
    () => [...REGIONS.filter((r) => tour.split(",").includes(r.code) || r.code === region.code), INDIA],
    [region, tour],
  );
  const [listRef, activeRaw] = useActiveStep<HTMLOListElement>(56);
  const active = Math.min(activeRaw, stops.length - 1);
  const stop = stops[active];
  const isIndia = stop.code === "IN";

  const arm = useRef<SVGGElement>(null);
  const r = useSpring(radius(stops[0].usd), { stiffness: 60, damping: 16 });
  const place = (v: number) => arm.current?.setAttribute("transform", `translate(${PIVOT.x} ${PIVOT.y}) rotate(${armAngle(v)})`);
  useMotionValueEvent(r, "change", place);
  useEffect(() => {
    if (reduced) r.jump(radius(stop.usd));
    else r.set(radius(stop.usd));
    place(r.get());
  }, [stop.usd, r, reduced]);

  return (
    <Frame label={w("Why it costs less")} rules="2" dots className="grooves">
      <div className="grooves-in">
        <div className="grooves-stage">
          <div className="platter" data-india={isIndia || undefined}>
            <div className="platter-vinyl" aria-hidden="true" />
            <svg viewBox="0 0 1000 1000" role="img" aria-label={w("Record with one groove per country. The needle is on {country}, {money} a month.", { country: stop.name, money: usd(stop.usd) })}>
              <defs>
                <linearGradient id="chrome" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#f4f4fa" /><stop offset="0.45" stopColor="#8c8c98" /><stop offset="0.55" stopColor="#3a3a42" /><stop offset="1" stopColor="#c9c9d6" />
                </linearGradient>
              </defs>
              {REGIONS.map((g) => (
                <circle key={g.code} cx={C.x} cy={C.y} r={radius(g.usd)} className={`groove${g.usd >= stop.usd ? " played" : ""}`} />
              ))}
              <circle cx={C.x} cy={C.y} r={radius(stop.usd)} className="groove on" />
              <circle cx={C.x} cy={C.y} r={112} className="platter-label" />
              <text x={C.x} y={C.y - 4} className="platter-price">{usd(stop.usd)}</text>
              <text x={C.x} y={C.y + 38} className="platter-unit">{say(v.month)}</text>
              <circle cx={PIVOT.x} cy={PIVOT.y} r="46" fill="#1b1b1f" stroke="#55555e" strokeWidth="2" />
              <circle cx={PIVOT.x} cy={PIVOT.y} r="24" fill="url(#chrome)" />
              <g ref={arm} transform={`translate(${PIVOT.x} ${PIVOT.y}) rotate(${armAngle(radius(stops[0].usd))})`}>
                <rect x="-92" y="-17" width="58" height="34" fill="#26262b" stroke="#6a6a74" strokeWidth="1.5" />
                <rect x="-40" y="-6" width={ARM - 40} height="12" fill="url(#chrome)" />
                <rect x={ARM - 86} y="-15" width="80" height="30" fill="#131316" stroke="#8c8c98" strokeWidth="1.5" />
                <rect x={ARM - 14} y="-15" width="10" height="30" className="needle-face" />
                <circle cx={ARM} cy="0" r="7" className="needle" />
              </g>
            </svg>
          </div>
        </div>
        <div className="grooves-text">
          <div className="grooves-intro">
            <H className="head">{say(v.title)}</H>
            <p className="lead">{say(v.text)}</p>
          </div>
          <ol ref={listRef} className="stops">
            {stops.map((s, i) => (
              <li key={s.code} data-step data-on={i === active || undefined} className={s.code === "IN" ? "stop-india" : undefined}>
                <p className="stop-name">{s.name}{s.code === region.code && <span className="data"> {say(v.yours)}</span>}</p>
                <p className="stop-price">
                  <span className={s.code === "IN" ? "sunrise" : ""}><Tight>{money(s.monthly, s.currency)}</Tight></span>
                  <span className="data quiet">{s.currency === "USD" ? say(v.month) : say(v.about, { usd: usd(s.usd) })}</span>
                </p>
                {s.code === "IN" && (
                  <p className="lead">{say(v.end)}{v.link && <> <Go className="link" to={v.to}>{say(v.link)}</Go></>}</p>
                )}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Frame>
  );
}
