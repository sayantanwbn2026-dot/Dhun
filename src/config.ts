/**
 * THE SHOP'S STARTING VALUES
 *
 * The owner changes these at /admin, and what is saved there wins (src/content).
 * `mode` and the two providers are only here: whether money can move is never a setting
 * on a screen.
 *
 * Prices are whole numbers in the smallest unit (cents), set by hand for each
 * currency and never converted. In test mode anything still null shows in
 * square brackets. In live mode one null anywhere keeps payments off, and the
 * server log lists what is missing.
 */
export type PlanId = "monthly" | "quarterly" | "yearly";
export const PLAN_IDS = ["monthly", "quarterly", "yearly"] as const;
export type CurrencyCode = "USD" | "EUR" | "GBP";
export type PlanDef = { id: PlanId; months: 1 | 3 | 12; label: string; adj: string; price: Record<CurrencyCode, number | null> };

export type Shop = {
  mode: "test" | "live";
  brand: string;
  legalName: string | null;
  provider: "mock" | "live";
  cryptoProvider: "mock" | "live";
  crypto: boolean;
  pricesConfirmed: boolean;
  defaultPlan: PlanId;
  defaultCurrency: CurrencyCode;
  plans: PlanDef[];
  tier: string | null;
  accounts: number;
  renews: boolean;
  delivery: { method: "code" | "link" | "manual" | null; promise: string | null; promiseHours: number | null };
  refundShort: string | null;
  refundLine: string | null;
  earlyEndLine: string | null;
  support: { channel: string | null; href: string | null; replyTime: string | null };
  links: { terms: string | null; refunds: string | null; privacy: string | null };
};

export const SHOP: Shop = {
  mode: "test",
  brand: "Dhun", // working name
  legalName: null, // the registered business, as it appears on bank statements
  provider: "mock", // "live" once a payment company has approved the business
  cryptoProvider: "mock", // "live" once NOWPayments has approved the business and its keys are set
  crypto: true, // the choice at checkout. The owner switches it at /admin
  pricesConfirmed: false, // the prices below are drafts. Set to true once they are yours
  defaultPlan: "yearly",
  defaultCurrency: "USD",
  plans: [
    { id: "monthly", months: 1, label: "1 month", adj: "1-month", price: { USD: 349, EUR: null, GBP: null } },
    { id: "quarterly", months: 3, label: "3 months", adj: "3-month", price: { USD: 899, EUR: null, GBP: null } },
    { id: "yearly", months: 12, label: "12 months", adj: "12-month", price: { USD: 2499, EUR: null, GBP: null } },
  ],
  tier: "Premium Standard",
  accounts: 1,
  renews: false,
  delivery: { method: null, promise: null, promiseHours: null }, // promise: "Within 2 hours". promiseHours: 2
  refundShort: null, // up to 24 characters, for phones
  refundLine: null, // one plain sentence, for desktop
  earlyEndLine: null, // what the buyer gets if Spotify ends the plan early
  support: { channel: null, href: null, replyTime: null }, // the Help page always works. These are for an address or a chat of your own
  links: { terms: "/terms", refunds: "/refunds", privacy: "/privacy" },
};

/** Cards are on offer in a practice shop, and for real once a card company is connected. Until then no page speaks of them. */
export const takesCards = () => SHOP.mode === "test" || SHOP.provider === "live";

/** Accounts. Both values are public by design: the database rules decide who sees what. */
export const SUPABASE = {
  url: "https://tqjkqhgzcxggsxnumlox.supabase.co",
  key: "sb_publishable_PrPLRTc1pCXUNQwEEKwlrw_O35mTzyw",
};

export type Plan = Omit<PlanDef, "price"> & { usd: number };
const plan = (id: PlanId): Plan => { const { price, ...p } = SHOP.plans.find((x) => x.id === id)!; return { ...p, usd: price.USD === null ? NaN : price.USD / 100 }; };

const read = () => ({
  brand: SHOP.brand,
  plans: { monthly: plan("monthly"), quarterly: plan("quarterly"), yearly: plan("yearly") } as Record<PlanId, Plan>,
  supportEmail: SHOP.support.href?.startsWith("mailto:") ? SHOP.support.href.slice(7) : null,
});
/** What the pages read. All of it comes from SHOP, so a price exists once. */
export const CONFIG = read();
/** Takes in what the owner saved. Every part of the site reads these two objects when it draws. */
export const setShop = (s: Omit<Shop, "mode" | "provider" | "cryptoProvider" | "accounts" | "renews" | "defaultCurrency">) => { Object.assign(SHOP, s); Object.assign(CONFIG, read()); };
