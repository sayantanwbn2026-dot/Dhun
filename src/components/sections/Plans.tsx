import { CONFIG, PLAN_IDS } from "@/config";
import { Go } from "@/content/Go";
import { useHeading, useSubheading } from "@/content/look";
import { useSay, w } from "@/content/say";
import type { Values } from "@/content/types";
import { BuyLink } from "@/components/ui/BuyButton";
import { CountryPick } from "@/components/ui/CountryPick";
import { Frame } from "@/components/ui/Frame";
import { Swap } from "@/components/ui/Odometer";
import { quote, usd, percent } from "@/lib/pricing";
import { useShop } from "@/lib/shop";
import { tick } from "@/lib/sound";

/** Three terms side by side, each with its own button. Nothing to work out first. On a phone: three rows, one of them open. */
export function Plans({ v }: { v: Values }) {
  const H = useHeading(), S = useSubheading();
  const { region, setRegion, plan, setPlan } = useShop(), say = useSay();
  return (
    <Frame label={w("Plans and pricing")} rules="" className="plans">
      <div className="cols plans-top">
        <H className="head abc">{say(v.title)}</H>
        {v.compare && <div className="d plans-pick">
          <span id="country" className="quiet">{say(v.pick)}</span>
          <CountryPick className="select" labelledBy="country" value={region.code} onChange={setRegion} />
        </div>}
      </div>

      <div className="cols terms">
        <div className="a terms-all">
          <S className="title">{say(v.listTitle)}</S>
          <ul>{v.list.map((t: { text: string }, i: number) => <li key={i}>{say(t.text)}</li>)}</ul>
          {v.link && <Go className="link" to={v.to}>{say(v.link)}</Go>}
        </div>
        {PLAN_IDS.map((id) => {
          const p = CONFIG.plans[id], q = quote(id, region), best = id === v.best;
          return (
            <article key={id} className="term-card" data-best={best || undefined} data-open={id === plan || undefined} aria-label={p.label}>
              {/* On a phone the three are rows, and the one you press opens. The bar at the bottom follows it. */}
              <button type="button" className="term-pick" aria-expanded={id === plan} onClick={() => { tick(1); setPlan(id); }}><span className="sr-only">{w("Show {plan}", { plan: p.label })}</span></button>
              <S className="title">{p.label}</S>
              <div className="term-months" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} data-on={i < p.months || undefined} />)}</div>
              <p className="term-price">{usd(p.usd)}</p>
              {v.compare && v.near && region.currency !== "USD" && <p className="term-near quiet"><Swap>{say(v.near, { here: q.fmt(q.here) })}</Swap></p>}
              <dl>
                <div><dt>{say(v.month)}</dt><dd>{usd(q.perMonthUsd)}</dd></div>
                {v.compare && <div><dt>{say(v.home)}</dt><dd><Swap>{q.fmt(q.home)}</Swap></dd></div>}
                {v.compare && <div className="term-save"><dt>{say(v.save)}</dt><dd><Swap>{percent(q.savedPercent)}</Swap></dd></div>}
              </dl>
              <BuyLink plan={id} className={best ? "btn" : "btn btn-line"}>{say(v.button, { plan: p.label, price: usd(p.usd) })}</BuyLink>
            </article>
          );
        })}
      </div>
      <p className="plans-source quiet">
        {say(v.note)}
      </p>
    </Frame>
  );
}
