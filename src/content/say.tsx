import { Fragment, useCallback, type ReactNode } from "react";
import { CONFIG, SHOP, takesCards, type PlanId } from "@/config";
import { DEFAULT_REGION, INDIA, PRICES_CHECKED, aMonth, money, percent, quote, regionByCode, usd, yearsFor } from "@/lib/pricing";
import { useShop } from "@/lib/shop";
import { fill } from "@/shop/money";
import { content } from "./store";

export type Fill = Record<string, string | number>;
const swap = (text: string, get: (k: string) => string | number | undefined) => text.replace(/\{([a-z_0-9]+)\}/g, (all, k: string) => { const v = get(k); return v === undefined ? all : String(v); });

/** One of the site's own words, or what the owner changed it to. `with_` fills the parts in curly brackets. */
export function w(text: string, with_?: Fill): string {
  const said = content.words.said[text] ?? text;
  return with_ ? swap(said, (k) => with_[k]) : said;
}
/** Marks words that are kept in a list and drawn later with w(), so /admin can find them. */
export const k = (text: string) => text;

const cost = (id: PlanId) => usd(CONFIG.plans[id].usd);
/** "the United States", but "Denmark". */
export const theCountry = (name: string) => (/^(United|Netherlands|UAE|Philippines|Czech Republic|Dominican Republic|Bahamas|Maldives|Gambia|Seychelles|Marshall|Solomon|Comoros)/.test(name) ? `the ${name}` : name);
type Quote = ReturnType<typeof quote>;
const NUMBERS = [k("zero"), k("one"), k("two"), k("three"), k("four"), k("five"), k("six"), k("seven"), k("eight"), k("nine"), k("ten")];
const about = (money: string) => w("about {money}", { money });
/** We charge dollars, so what that is in another currency is a close figure. */
const near = (q: Quote, n: number) => (q.region.currency === "USD" ? q.fmt(n) : about(q.fmt(n)));
function known(k: string, q: Quote): string | number | undefined {
  switch (k) {
    case "brand": return SHOP.brand;
    case "tier": return fill(SHOP.tier, "plan name");
    case "legal": return SHOP.legalName ?? w("Our team");
    case "support": return fill(SHOP.support.channel, "support contact");
    case "reply": return fill(SHOP.support.replyTime, "reply time");
    case "ways": return !SHOP.crypto ? w("card") : takesCards() ? w("card or crypto") : w("crypto");
    case "delivery": return fill(SHOP.delivery.promise, "delivery promise");
    case "plan": return q.plan.label;
    case "plan_word": return q.plan.adj;
    case "price": return usd(q.plan.usd);
    case "monthly": return usd(q.perMonthUsd);
    case "country": return q.region.name;
    case "the_country": return theCountry(q.region.name);
    case "home": return q.fmt(q.home);
    case "saved": return q.fmt(q.saved);
    case "percent": return percent(q.savedPercent);
    case "checked": return PRICES_CHECKED;
    case "india": return money(INDIA.monthly, "INR");
    case "india_usd": return usd(INDIA.usd);
    case "price_1": return cost("monthly"); case "price_3": return cost("quarterly"); case "price_12": return cost("yearly");
    case "monthly_12": return usd(aMonth(CONFIG.plans.yearly.usd, 12));
    case "home_month": return q.fmt(q.region.monthly);
    case "here_month": return near(q, q.hereMonth);
    case "keep": return near(q, q.region.monthly - q.hereMonth);
    case "india_here": return about(q.fmt(q.indiaMonth));
    case "home_year": return q.fmt(q.region.monthly * 12);
    case "home_usd": return usd(q.region.usd * 12);
    case "years": return yearsFor(q.region).n;
    case "years_word": return w(NUMBERS[yearsFor(q.region).n]);
    case "years_cost": return usd(yearsFor(q.region).cost);
    case "year_price": return cost("yearly");
    case "spare": return usd(yearsFor(q.region).spare);
  }
}
/** Fills the curly brackets for whoever has picked nothing yet. For titles and search engines. */
export const sayPlain = (text: string, extra: Fill = {}) => { const q = quote(SHOP.defaultPlan, regionByCode(DEFAULT_REGION)); return swap(text, (k) => extra[k] ?? known(k, q)); };

/** Fills the curly brackets for the plan and country this visitor has picked. */
export function useSay() {
  const { quote: q } = useShop();
  return useCallback((text: string, extra: Fill = {}) => swap(text, (k) => extra[k] ?? known(k, q)), [q]);
}
/** The same, where a filled part is more than words, such as a list to pick from. */
export function parts(text: string, with_: Record<string, ReactNode>): ReactNode {
  return text.split(/(\{[a-z_0-9]+\})/g).map((t, i) => { const k = t.startsWith("{") ? t.slice(1, -1) : ""; return <Fragment key={i}>{k && k in with_ ? with_[k] : t}</Fragment>; });
}
