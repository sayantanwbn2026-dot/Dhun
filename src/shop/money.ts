import { SHOP, type CurrencyCode, type PlanId } from "@/config";

export const planOf = (id: PlanId) => SHOP.plans.find((p) => p.id === id)!;
const digits = (currency: string) => new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;

/** A price in minor units, written out. A price nobody has set never looks like a free one. */
export function price(minor: number | null, currency: string, locale = "en") {
  if (minor === null) return "[price]";
  const d = digits(currency);
  return new Intl.NumberFormat(locale, { style: "currency", currency, currencyDisplay: "narrowSymbol", minimumFractionDigits: d }).format(minor / 10 ** d);
}
/** Rounded up to the next cent, never down. */
export const perMonth = (minor: number, months: number) => Math.ceil(minor / months);
/** Against this shop's own one-month price. */
export function saving(id: PlanId, currency: CurrencyCode) {
  const one = planOf("monthly").price[currency], p = planOf(id), own = p.price[currency];
  return one && own ? Math.max(0, one * p.months - own) : 0;
}
/** Only currencies with a price for every plan can be bought in. */
export const currencies = () => (Object.keys(SHOP.plans[0].price) as CurrencyCode[]).filter((c) => SHOP.plans.every((p) => p.price[c] !== null));
export const fill = (value: string | null, name: string) => value ?? `[${name}]`;
