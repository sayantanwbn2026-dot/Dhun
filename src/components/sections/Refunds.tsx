import { useState } from "react";
import type { PlanId } from "@/config";
import { Frame } from "@/components/ui/Frame";
import { Odometer } from "@/components/ui/Odometer";
import { usd } from "@/lib/pricing";
import { useHeading } from "@/content/look";
import { k, useSay, w } from "@/content/say";
import type { Values } from "@/content/types";
import { useShop } from "@/lib/shop";
import { tick } from "@/lib/sound";
import { useScrub } from "@/components/ui/useScrub";

const UNITS: Record<PlanId, { n: number; after: string; one: string; all: string }> = {
  monthly: { n: 30, one: k("after 1 day"), after: k("after {n} days"), all: k("{n} days") },
  quarterly: { n: 13, one: k("after 1 week"), after: k("after {n} weeks"), all: k("{n} weeks") },
  yearly: { n: 12, one: k("after 1 month"), after: k("after {n} months"), all: k("{n} months") },
};

/** Refund policy you can try: drag to when it stops, see what comes back. */
export function Refunds({ v }: { v: Values }) {
  const H = useHeading();
  const { plan, quote } = useShop(), say = useSay();
  const { n, one, after, all } = UNITS[plan];
  const [at, setAt] = useState(0.42);
  const used = Math.min(n - 1, Math.round(at * n));
  const back = (quote.plan.usd * (n - used)) / n;
  const when = used === 0 ? w("before it starts") : used === 1 ? w(one) : w(after, { n: used });

  const move = (to: number) => {
    const next = Math.max(0, Math.min(n - 1, to));
    if (next === used) return;
    tick(1.2);
    setAt(next / n);
  };
  const scrub = useScrub((f) => move(Math.round(f * n)));

  return (
    <Frame label={w("Refunds")} rules="" dots className="refunds">
      <div className="cols refunds-top">
        <H className="head ab">{say(v.title)}</H>
        <p className="lead cd">{say(v.text)}</p>
      </div>
      <div className="tape-wrap">
        <div className="tape" {...scrub} style={{ "--n": n } as React.CSSProperties}>
          {Array.from({ length: n }, (_, i) => <i key={i} data-used={i < used || undefined} />)}
          <span className="tape-head" style={{ left: `${(used / n) * 100}%` }} aria-hidden="true" />
          <input
            type="range" min={0} max={n - 1} value={used}
            aria-label={w("When your {plan} plan stops", { plan: quote.plan.adj })}
            aria-valuetext={w("Stops {when}. We refund {money}.", { when, money: usd(back) })}
            onChange={(e) => move(Number(e.target.value))}
          />
        </div>
        <p className="tape-scale data quiet" aria-hidden="true"><span>{say(v.start)}</span><span>{say(v.hint)}</span><span>{quote.plan.label}</span></p>
      </div>
      <div className="cols refunds-sum">
        <p className="title ab">{say(v.stops, { when })}</p>
        <div className="cd refunds-back">
          <p className="title">{say(v.back)}</p>
          <Odometer value={usd(back)} className="price" />
          <p className="quiet">{say(v.left, { left: n - used, all: w(all, { n }) })}</p>
        </div>
      </div>
    </Frame>
  );
}
