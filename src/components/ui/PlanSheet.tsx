import { CONFIG, PLAN_IDS } from "@/config";
import { parts, w } from "@/content/say";
import { aMonth, percent, usd } from "@/lib/pricing";
import { useShop } from "@/lib/shop";
import { tick } from "@/lib/sound";
import { useLastDay } from "@/lib/term";
import { BuyLink } from "./BuyButton";
import { CountryPick } from "./CountryPick";
import { Pop } from "./Pop";

/** The three lengths, what each saves and when it ends, without leaving the page you are reading. */
export function PlanSheet({ onClose }: { onClose: () => void }) {
  const { plan, region, quote: q, setPlan, setRegion } = useShop(), end = useLastDay(q.plan.months);
  return (
    <Pop className="plan-pop" onClose={onClose} title={<h2 id="pop-title" className="title">{w("Pick how long")}</h2>}>
      <fieldset className="plan-rows">
        <legend className="sr-only">{w("Length of plan")}</legend>
        {PLAN_IDS.map((id) => { const p = CONFIG.plans[id]; return (
          <label key={id} data-on={id === plan || undefined}>
            <input type="radio" name="pop-length" value={id} checked={id === plan} autoFocus={id === plan} onChange={() => { tick(1); setPlan(id); }} />
            <i aria-hidden="true" /><span>{p.label}<small>{w("{price} a month", { price: usd(aMonth(p.usd, p.months)) })}</small></span><b>{usd(p.usd)}</b>
          </label>
        ); })}
      </fieldset>
      <p className="plan-save">{parts(w("You save {saving} against Spotify in {country}"), { saving: <b key="s">{q.fmt(q.saved)} ({percent(q.savedPercent)})</b>, country: <CountryPick key="c" className="order-home" label={w("Your country")} value={region.code} onChange={setRegion} /> })}</p>
      {end && <p className="quiet">{w("If it starts today, it plays until {date}. Then it stops by itself.", { date: end })}</p>}
      {/* Closes first, so the checkout opens over the page and not over this. */}
      <div onClick={onClose}><BuyLink plan={plan}><span>{w("Get {plan}", { plan: q.plan.label })}</span><span>{usd(q.plan.usd)}</span></BuyLink></div>
    </Pop>
  );
}
