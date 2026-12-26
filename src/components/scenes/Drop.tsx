import { useEffect, useRef } from "react";
import { BuyLink } from "@/components/ui/BuyButton";
import { CountryPick } from "@/components/ui/CountryPick";
import { Frame } from "@/components/ui/Frame";
import { between, useProgress } from "@/components/ui/useProgress";
import { useHeading } from "@/content/look";
import { useSay } from "@/content/say";
import type { Values } from "@/content/types";
import { isWhole } from "@/lib/pricing";
import { useShop } from "@/lib/shop";
import { Roll, inCurrency, type Rolls } from "./Roll";

const FALL = [0.08, 0.74] as const;

/** The price at home fills the screen. Scrolling lets it fall to what it costs here, both drawn to the same scale. */
export function Drop({ v }: { v: Values }) {
  const H = useHeading(), say = useSay(), { plan, region, setRegion, quote: q } = useShop();
  const box = useRef<HTMLDivElement>(null), roll = useRef<Rolls>(null);
  const home = region.monthly, here = q.hereMonth, whole = isWhole(home, region.currency);
  const write = (n: number) => inCurrency(region.currency, whole).format(n).replace("US", "");
  const again = useProgress(box, { draw: (p) => roll.current?.set(home + (here - home) * between(p, ...FALL)) });
  useEffect(again);
  if (!Number.isFinite(here)) return null;
  return (
    <Frame label={say(v.title)} rules="2" className="drop">
      <div ref={box} className="scene drop-in" style={{ "--share": Math.min(1, here / home), "--len": write(home).length } as React.CSSProperties}>
        <div className="scene-stage">
          <div className="cols drop-top">
            <div className="ab"><H className="head">{say(v.title)}</H>{v.text && <p className="lead">{say(v.text)}</p>}</div>
            <div className="d drop-pick"><span id="drop-country" className="quiet">{say(v.pick)}</span><CountryPick className="select" labelledBy="drop-country" value={region.code} onChange={setRegion} /></div>
          </div>
          <p className="sr-only">{say(v.spoken)}</p>
          <div className="drop-graph">
            <p className="drop-was" aria-hidden="true">{say(v.was)}</p>
            <div className="drop-box" aria-hidden="true"><i /></div>
            <div className="drop-num"><Roll ref={roll} from={home} currency={region.currency} whole={whole} /><span className="roll drop-still" aria-hidden="true">{write(here)}</span></div>
            <p className="drop-cap" aria-hidden="true"><span>{say(v.at)}</span><span>{say(v.here)}</span></p>
            <div className="drop-keep"><p className="title">{say(v.keep)}</p>{v.button && <BuyLink plan={plan}>{say(v.button)}</BuyLink>}</div>
          </div>
        </div>
      </div>
    </Frame>
  );
}
