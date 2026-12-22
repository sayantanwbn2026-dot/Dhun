import { useState } from "react";
import type { PlanId } from "@/config";
import { Frame } from "@/components/ui/Frame";
import { Odometer } from "@/components/ui/Odometer";
import { usd } from "@/lib/pricing";
import { useShop } from "@/lib/shop";
import { tick } from "@/lib/sound";
import { useScrub } from "@/components/ui/useScrub";

const UNITS: Record<PlanId, { n: number; one: string }> = {
  monthly: { n: 30, one: "day" },
  quarterly: { n: 13, one: "week" },
  yearly: { n: 12, one: "month" },
};

/** Refund policy you can try: drag to when it stops, see what comes back. */
export function Refunds() {
  const { plan, quote } = useShop();
  const { n, one } = UNITS[plan];
  const [at, setAt] = useState(0.42);
  const used = Math.min(n - 1, Math.round(at * n));
  const back = (quote.plan.usd * (n - used)) / n;
  const when = used === 0 ? "before it starts" : `after ${used} ${one}${used === 1 ? "" : "s"}`;

  const move = (k: number) => {
    const next = Math.max(0, Math.min(n - 1, k));
    if (next === used) return;
    tick(1.2);
    setAt(next / n);
  };
  const scrub = useScrub((f) => move(Math.round(f * n)));

  return (
    <Frame id="refunds" label="Refunds" rules="" dots className="refunds">
      <div className="cols refunds-top">
        <h2 className="head ab">If it stops early, the rest is yours.</h2>
        <p className="lead cd">Buying across borders carries one real risk: Spotify can end the plan. So we carry it. You pay only for the time you got.</p>
      </div>
      <div className="tape-wrap">
        <div className="tape" {...scrub} style={{ "--n": n } as React.CSSProperties}>
          {Array.from({ length: n }, (_, i) => <i key={i} data-used={i < used || undefined} />)}
          <span className="tape-head" style={{ left: `${(used / n) * 100}%` }} aria-hidden="true" />
          <input
            type="range" min={0} max={n - 1} value={used}
            aria-label={`When your ${quote.plan.adj} plan stops`}
            aria-valuetext={`Stops ${when}. We refund ${usd(back)}.`}
            onChange={(e) => move(Number(e.target.value))}
          />
        </div>
        <p className="tape-scale data quiet" aria-hidden="true"><span>Start</span><span>Drag to when it stops</span><span>{quote.plan.label}</span></p>
      </div>
      <div className="cols refunds-sum">
        <p className="title ab">Your {quote.plan.adj} plan stops {when}.</p>
        <div className="cd refunds-back">
          <p className="title">We send back</p>
          <Odometer value={usd(back)} className="price" />
          <p className="quiet">{n - used} of {n} {one}s unused, out of {usd(quote.plan.usd)}</p>
        </div>
      </div>
    </Frame>
  );
}
