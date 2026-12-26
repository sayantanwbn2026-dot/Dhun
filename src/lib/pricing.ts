import { CONFIG, type PlanId } from "@/config";

/**
 * Spotify's one-person plan in each country, read from
 * spotify.com/<country>/premium on 22 December 2026.
 * Exchange rates: open.er-api.com, same day.
 */
export let PRICES_CHECKED = "22 December 2026";

export const PER_USD: Record<string, number> = {
  USD: 1, GBP: 0.782516, EUR: 0.934632, CHF: 0.866399, DKK: 6.985288, SEK: 10.504915,
  NOK: 9.953319, AUD: 1.541426, NZD: 1.862517, CAD: 1.438659, SGD: 1.301263, AED: 3.6725,
  JPY: 161.686261, KRW: 1333.076404, PLN: 4.135826, BRL: 5.674338, MXN: 19.968167, INR: 92.496665,
};
type Currency = string;

export type Region = {
  code: string;
  name: string;
  currency: Currency;
  /** Spotify's monthly price in local currency. */
  monthly: number;
  usd: number;
};

type RegionRow = [code: string, name: string, currency: Currency, monthly: number];
const raw: RegionRow[] = [
  ["DK", "Denmark", "DKK", 129],
  ["CH", "Switzerland", "CHF", 15.95],
  ["GB", "United Kingdom", "GBP", 12.99],
  ["NL", "Netherlands", "EUR", 13.99],
  ["BE", "Belgium", "EUR", 13.99],
  ["SE", "Sweden", "SEK", 149],
  ["NO", "Norway", "NOK", 139],
  ["DE", "Germany", "EUR", 12.99],
  ["IE", "Ireland", "EUR", 12.99],
  ["AT", "Austria", "EUR", 12.99],
  ["FI", "Finland", "EUR", 12.99],
  ["US", "United States", "USD", 12.99],
  ["FR", "France", "EUR", 12.14],
  ["ES", "Spain", "EUR", 11.99],
  ["IT", "Italy", "EUR", 11.99],
  ["NZ", "New Zealand", "NZD", 20.99],
  ["AU", "Australia", "AUD", 15.99],
  ["CA", "Canada", "CAD", 13.99],
  ["PT", "Portugal", "EUR", 8.99],
  ["SG", "Singapore", "SGD", 11.98],
  ["KR", "South Korea", "KRW", 11990],
  ["MX", "Mexico", "MXN", 139],
  ["JP", "Japan", "JPY", 1080],
  ["AE", "UAE", "AED", 23.99],
  ["PL", "Poland", "PLN", 26.99],
  ["BR", "Brazil", "BRL", 23.9],
];

const toRegion = ([code, name, currency, monthly]: RegionRow): Region => ({
  code, name, currency, monthly, usd: monthly / PER_USD[currency],
});

/** Dearest first. India is separate: it is where the plans come from. */
export const REGIONS = raw.map(toRegion).sort((a, b) => b.usd - a.usd);
export const INDIA = toRegion(["IN", "India", "INR", 139]);
export let DEFAULT_REGION = "US";
type Row = { code: string; name: string; currency: Currency; monthly: number };
export const COUNTRY_START = {
  checked: PRICES_CHECKED, first: DEFAULT_REGION, india: INDIA.monthly,
  rows: raw.map(([code, name, currency, monthly]): Row => ({ code, name, currency, monthly })),
  rates: Object.entries(PER_USD).filter(([c]) => c !== "USD").map(([currency, rate]) => ({ currency, rate })),
};
/** Takes in what the owner saved. The lists are changed in place, so everything that holds one stays right. */
export function setCountries(c: typeof COUNTRY_START) {
  PRICES_CHECKED = c.checked; DEFAULT_REGION = c.first;
  for (const k of Object.keys(PER_USD)) delete PER_USD[k];
  Object.assign(PER_USD, { USD: 1 }, Object.fromEntries(c.rates.map((r) => [r.currency, r.rate])));
  const known = (x: Region) => Number.isFinite(x.usd);
  // A country whose currency has no rate can't be compared, so it is left out until it has one.
  REGIONS.splice(0, REGIONS.length, ...c.rows.map((r) => toRegion([r.code, r.name, r.currency, r.monthly])).filter(known).sort((a, b) => b.usd - a.usd));
  Object.assign(INDIA, toRegion(["IN", "India", "INR", c.india]));
}

export const regionByCode = (code: string) =>
  REGIONS.find((r) => r.code === code) ?? REGIONS.find((r) => r.code === DEFAULT_REGION) ?? REGIONS[0];

const WHOLE = new Set<Currency>(["JPY", "KRW", "INR"]);
/** Whether a price is written without cents, as it is in the shops there. */
export const isWhole = (amount: number, currency: Currency) => WHOLE.has(currency) || (Number.isInteger(amount) && ["DKK", "SEK", "NOK", "MXN"].includes(currency));
export function money(amount: number, currency: Currency) {
  if (!Number.isFinite(amount)) return "[price]"; // not set yet
  const whole = isWhole(amount, currency);
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(amount);
}
/** Rounded up to the next cent, never down. */
export const aMonth = (total: number, months: number) => Math.ceil(Math.round(total * 100) / months) / 100;
export const percent = (n: number) => (Number.isFinite(n) ? `${n}%` : "[saving]");
export const usd = (n: number) => money(n, "USD").replace("US", "");

export function quote(planId: PlanId, region: Region) {
  const plan = CONFIG.plans[planId];
  const home = region.monthly * plan.months;
  const here = plan.usd * PER_USD[region.currency];
  const share = here / home;
  // Written like the price they know, without cents where theirs has none.
  const unit = isWhole(region.monthly, region.currency) ? 1 : 100;
  return {
    plan,
    region,
    home,
    here,
    share,
    saved: home - here,
    savedPercent: Math.round((1 - share) * 100),
    perMonthUsd: aMonth(plan.usd, plan.months),
    /** A month here in their money. Rounded up, never down, so it never looks smaller than it is. */
    hereMonth: Math.ceil((here / plan.months) * unit - 1e-6) / unit,
    /** What India charges a month, in their money. */
    indiaMonth: Math.round(INDIA.usd * PER_USD[region.currency] * unit) / unit,
    fmt: (n: number) => money(n, region.currency),
  };
}

/** How many whole years here one year at home pays for, ten at most, and what is left over. */
export function yearsFor(region: Region) {
  const each = CONFIG.plans.yearly.usd, home = region.usd * 12, n = Math.min(10, Math.floor(home / each + 1e-9)) || 0;
  return { n, each, home, cost: n * each, spare: home - n * each };
}

const ZONES: Record<string, string> = {
  "Europe/Copenhagen": "DK", "Europe/Zurich": "CH", "Europe/London": "GB", "Europe/Amsterdam": "NL",
  "Europe/Brussels": "BE", "Europe/Stockholm": "SE", "Europe/Oslo": "NO", "Europe/Berlin": "DE",
  "Europe/Dublin": "IE", "Europe/Vienna": "AT", "Europe/Helsinki": "FI", "Europe/Paris": "FR",
  "Europe/Madrid": "ES", "Europe/Rome": "IT", "Pacific/Auckland": "NZ", "Europe/Lisbon": "PT",
  "Asia/Singapore": "SG", "Asia/Seoul": "KR", "Asia/Tokyo": "JP", "Asia/Dubai": "AE",
  "Europe/Warsaw": "PL", "America/Sao_Paulo": "BR", "America/Mexico_City": "MX",
  "America/Toronto": "CA", "America/Vancouver": "CA", "America/Edmonton": "CA", "America/Halifax": "CA", "America/Winnipeg": "CA",
};
/** Guess from the clock's time zone. Nothing is sent anywhere. */
export function guessRegion(): string {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  if (ZONES[tz]) return ZONES[tz];
  if (tz.startsWith("Australia/")) return "AU";
  return DEFAULT_REGION;
}
