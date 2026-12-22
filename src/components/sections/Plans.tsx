import { Link } from "@tanstack/react-router";
import { CONFIG, PLAN_IDS } from "@/config";
import { BuyLink } from "@/components/ui/BuyButton";
import { CountryPick } from "@/components/ui/CountryPick";
import { Frame } from "@/components/ui/Frame";
import { Swap } from "@/components/ui/Odometer";
import { PRICES_CHECKED, quote, usd, percent } from "@/lib/pricing";
import { useShop } from "@/lib/shop";

const EVERY = ["Premium Standard for one account", "No ads, and downloads for offline", "One payment. It doesn't renew", "A refund for the rest if it stops early"];

/** Three terms side by side, each with its own button. Nothing to work out first. */
export function Plans() {
  const { region, setRegion } = useShop();
  return (
    <Frame id="plans" label="Plans and pricing" rules="" className="plans">
      <div className="cols plans-top">
        <h2 className="head abc">Pick how long</h2>
        <div className="d plans-pick">
          <span id="country" className="quiet">Compare with Spotify in</span>
          <CountryPick className="select" labelledBy="country" value={region.code} onChange={setRegion} />
        </div>
      </div>

      <div className="cols terms">
        <div className="a terms-all">
          <h3 className="title">In every plan</h3>
          <ul>{EVERY.map((t) => <li key={t}>{t}</li>)}</ul>
          <Link className="link" to="/premium" search={(prev) => prev}>See everything in it</Link>
        </div>
        {PLAN_IDS.map((id) => {
          const p = CONFIG.plans[id], q = quote(id, region), best = id === "yearly";
          return (
            <article key={id} className="term-card" data-best={best || undefined} aria-label={p.label}>
              <h3 className="title">{p.label}</h3>
              <div className="term-months" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} data-on={i < p.months || undefined} />)}</div>
              <p className="term-price">{usd(p.usd)}</p>
              <dl>
                <div><dt>Each month</dt><dd>{usd(q.perMonthUsd)}</dd></div>
                <div><dt>Spotify at home</dt><dd><Swap>{q.fmt(q.home)}</Swap></dd></div>
                <div className="term-save"><dt>You save</dt><dd><Swap>{`${percent(q.savedPercent)}`}</Swap></dd></div>
              </dl>
              <BuyLink plan={id} className={best ? "btn" : "btn btn-line"}>Get {p.label}</BuyLink>
            </article>
          );
        })}
      </div>
      <p className="plans-source quiet">
        We're not Spotify, and Spotify can end plans used outside their country. Home prices are Spotify's one-person plan in {region.name}, from its own website on {PRICES_CHECKED}, times the number of months. You're charged in US dollars.
      </p>
    </Frame>
  );
}
