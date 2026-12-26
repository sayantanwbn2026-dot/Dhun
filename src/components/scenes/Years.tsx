import { useRef } from "react";
import { Frame } from "@/components/ui/Frame";
import { useProgress } from "@/components/ui/useProgress";
import { useCoverUrl } from "@/components/product/coverUrl";
import { useHeading } from "@/content/look";
import { useSay, w } from "@/content/say";
import type { Values } from "@/content/types";
import { yearsFor } from "@/lib/pricing";
import { useShop } from "@/lib/shop";

/** What a year costs at home, laid out in years here. It counts whole years only, and says what is left over. */
export function Years({ v }: { v: Values }) {
  const H = useHeading(), say = useSay(), { region } = useShop(), box = useRef<HTMLDivElement>(null), cover = useCoverUrl("yearly");
  useProgress(box, { mode: "enter", from: 0.78, to: 0.72 });
  const { n } = yearsFor(region);
  // Where a year here isn't at least twice as cheap there is nothing to lay out.
  if (n < 2) return null;
  const sleeve = (words: string) => <>{cover && <img src={cover} alt="" />}<b>{words}</b></>, dollars = region.currency === "USD";
  return (
    <Frame label={say(v.title)} rules="" className="years">
      <div className="cols years-top"><H className="head ab">{say(v.title)}</H>{v.text && <p className="lead cd">{say(v.text)}</p>}</div>
      <div ref={box} className="scene years-row" style={{ "--n": n } as React.CSSProperties}>
        <div><div className="years-one" aria-hidden="true">{sleeve(say(v.spine))}</div><p><b>{say("{home_year}")}</b><span>{say(v.one)}{!dollars && `, ${w("about {money}", { money: say("{home_usd}") })}`}</span></p></div>
        <div className="years-many"><div className="years-fan" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} style={{ "--i": i } as React.CSSProperties}>{sleeve(say(v.year, { year: i + 1 }))}</i>)}</div><p><b>{say("{years_cost}")}</b><span>{say(v.many)}</span></p></div>
      </div>
    </Frame>
  );
}
