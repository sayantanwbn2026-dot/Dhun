import { SHOP } from "@/config";
import { COUNTRY_START } from "@/lib/pricing";
import type { Block, CountriesDoc, DesignDoc, Look, PageDoc, ShopDoc, SiteDoc, Values, WordsDoc } from "./types";

/*
  What the site says before anyone changes anything. /admin starts from this,
  the database was filled from it, and any part missing from a saved version
  falls back to it. Words in {curly brackets} are filled in when a page is drawn.
*/
export const LOOK: Look = { back: "none", picture: "", above: "own", below: "own", lines: "own", dots: "own", show: "all", anchor: "" };
const block = (id: string, type: string, v: Values, look: Partial<Look> = {}): Block => ({ id, type, on: true, look: { ...LOOK, ...look }, v });

const { mode: _m, provider: _p, accounts: _a, renews: _r, defaultCurrency: _c, ...shop } = SHOP;
export const SHOP_START: ShopDoc = structuredClone(shop);
export const COUNTRIES_START: CountriesDoc = structuredClone(COUNTRY_START);

export const SITE_START: SiteDoc = {
  logo: "", icon: "", share: "",
  links: [
    { label: "Plans and pricing", to: "/#plans", where: "menu" },
    { label: "How it works", to: "/#how", where: "all" },
    { label: "Refunds", to: "/#refunds", where: "all" },
    { label: "Questions", to: "/#questions", where: "all" },
    { label: "What you get", to: "/premium", where: "all" },
    { label: "Side B", to: "/side-b", where: "all" },
  ],
  signin: true,
  foot: {
    line: "Dhun is Hindi for a tune. Keep yours playing for {monthly} a month.", button: "Get {plan}",
    one: [
      { label: "Plans and pricing", to: "/#plans" }, { label: "How it works", to: "/#how" }, { label: "Refunds", to: "/#refunds" },
      { label: "Questions", to: "/#questions" }, { label: "What you get", to: "/premium" },
    ],
    two: [{ label: "Side B", to: "/side-b" }, { label: "Privacy", to: "/privacy" }],
    account: true, sounds: true, word: true,
    legal: "{brand} is an independent reseller. It is not affiliated with, endorsed by or sponsored by Spotify AB. Spotify is a trademark of Spotify AB. Other names belong to their owners.",
  },
  lost: { title: "This page isn't here.", link: "Go to the front page" },
};

export const DESIGN_START: DesignDoc = {
  colours: { ink: "#0d0d0f", ink2: "#151517", paper: "#fcfcfc", signal: "#eafa42", yellow: "#f2fb56", amber: "#fae65d", peach: "#fca272", orange: "#f79b34", lilac: "#b9b4cc", muted: "#a3a3a8", track: "#3a3a3d" },
  plans: { monthly: "#fca272", quarterly: "#fcc457", yearly: "#f2fb56" },
  text: 100, heads: 100, weight: 300, room: 100, motion: true,
};
export const WORDS_START: WordsDoc = { said: {} };

const page = (p: Partial<PageDoc> & Pick<PageDoc, "name" | "title" | "text" | "blocks">): PageDoc => ({ kind: "page", image: "", find: true, card: { title: "", text: "", image: "", note: "" }, bar: true, end: true, buy: true, ...p });

const home = page({
  name: "Front page",
  title: "{brand}: Spotify Premium from India, for less than you pay at home",
  text: "Compare what Spotify Premium costs in your country with our price for 1, 3 or 12 months. Independent reseller, not affiliated with Spotify.",
  blocks: [
    block("hero", "hero", {
      thin: "less", word: "Pricey", spoken: "Less pricey Spotify Premium, from India",
      line: "Spotify Premium at India's price, wherever you live.", small: "Independent reseller. Not affiliated with Spotify.",
      art: "record", picture: "", alt: "", glow: true, prices: true, button: "Get {plan}",
    }),
    block("plans", "plans", {
      title: "Pick how long", pick: "Compare with Spotify in", compare: true,
      listTitle: "In every plan", list: ["Premium Standard for one account", "No ads, and downloads for offline", "One payment. It doesn't renew", "A refund for the rest if it stops early"].map((text) => ({ text })),
      link: "See everything in it", to: "/premium", best: "yearly",
      month: "Each month", home: "Spotify at home", save: "You save", button: "Get {plan}",
      note: "We're not Spotify, and Spotify can end plans used outside their country. Home prices are Spotify's one-person plan in {country}, from its own website on {checked}, times the number of months. You're charged in US dollars.",
    }, { anchor: "plans" }),
    block("how", "steps", {
      title: "From here to your headphones",
      steps: [
        { title: "Choose how long", text: "1, 3 or 12 months. The longer the term, the less each month costs.", art: "months" },
        { title: "Pay once", text: "The full price is on screen before you pay. When your term ends it simply ends. It doesn't renew by itself.", art: "card" },
        { title: "Check your email", text: "We send you the steps to switch Premium on.", art: "letter" },
        { title: "Press play", text: "Music without ads, downloads for offline, and audio up to about 320 kbps.", art: "sound" },
      ],
    }, { anchor: "how" }),
    block("why", "grooves", {
      title: "Same Spotify. Your country sets the price.", text: "Each groove is a country. The closer the needle gets to the label, the less people there pay each month.",
      tour: ["DK", "GB", "DE", "US", "AU", "SG", "AE"].map((code) => ({ code })), yours: "your country", month: "a month", about: "about {usd} a month",
      end: "We buy here, add our margin, and you still pay less than at home.", link: "See your price", to: "/#plans",
    }, { anchor: "why" }),
    block("refunds", "refunds", {
      title: "If it stops early, the rest is yours.", text: "Buying across borders carries one real risk: Spotify can end the plan. So we carry it. You pay only for the time you got.",
      start: "Start", hint: "Drag to when it stops", stops: "Your {plan_word} plan stops {when}.", back: "We send back", left: "{left} of {all} unused, out of {price}",
    }, { anchor: "refunds" }),
    block("shop", "compare", {
      title: "A shop, not a marketplace", text: "Eldorado, G2G and PlayerAuctions connect you with sellers. That works for many things. Here is what changes when you buy from the shop itself.",
      them: "Marketplace", us: "{brand}",
      rows: [
        { q: "Who sells it", them: "One of many independent sellers. You pick from a list.", us: "We do. One shop, and the same name on every order." },
        { q: "The price", them: "Each seller sets their own, so it depends on the listing.", us: "One price per plan, the same for everyone." },
        { q: "What's in it", them: "Whatever the listing says. Check it closely.", us: "Premium Standard from India: one account, no ads in music, offline downloads." },
        { q: "If something breaks", them: "You open a dispute and the site reviews both sides.", us: "You tell us. We sold it, so we refund the unused time." },
      ],
    }),
    block("questions", "questions", {
      title: "Straight answers", first: true,
      items: [
        { q: "Is this allowed by Spotify?", a: "No, not under its terms. Spotify says a plan is for the country you live in, and that plans can't be resold. It can end a plan bought this way. We're an independent reseller and we'd rather you know that before you pay. If it happens to you, we refund the time you didn't get." },
        { q: "What exactly am I buying?", a: "Spotify's one-person plan from India, called Premium Standard there. You get music without ads, downloads for offline listening and audio up to about 320 kbps, on one account. It isn't Duo, Family or Platinum." },
        { q: "Why does it cost less?", a: "Spotify sets a different price in each country. In India the plan is {india} a month, about {india_usd}. We buy at that level and add our margin. In most countries the total is still well under the local price." },
        { q: "Will I be charged again?", a: "No. You pay once for 1, 3 or 12 months. When the term ends, it ends. To carry on, you buy another." },
        { q: "Which currency do you charge in?", a: "US dollars. The amounts in your own currency are estimates using the exchange rate on {checked}, and your bank may use a slightly different one." },
      ],
    }, { anchor: "questions" }),
  ],
});

const premium = page({
  name: "Premium", kind: "project",
  title: "Spotify Premium for 1, 3 or 12 months | {brand}",
  text: "What's in it, what isn't, and the day it ends. Independent reseller, not affiliated with Spotify.",
  card: { title: "Spotify Premium", text: "1, 3 or 12 months, paid once.", image: "", note: "" },
  blocks: [
    block("buy", "buy", {
      title: "Spotify Premium, {plan}", month: "{monthly} a month", save: "You save {saving} against Spotify's price in {country}", button: "Get {plan} for {price}",
      small: "We're an independent reseller, not Spotify. Spotify can end plans used outside their country. If yours stops early, we refund the rest.",
      art: "sleeves", pictures: { monthly: "", quarterly: "", yearly: "" }, alt: "", side: "left",
      strip: "Premium from India", back: ["Music without ads", "Downloads for offline", "Audio up to about 320 kbps", "One account"].map((text) => ({ text })),
      backNote: "Sold by {brand}, an independent reseller. Not made or endorsed by Spotify.", turn: "Turn it over", unturn: "Show the front",
    }, { anchor: "buy" }),
    block("term", "term", {
      title: "It plays until {date}", soon: "It plays for {plan}", text: "That's if it starts today. You pay once, and nothing renews when it ends.", hint: "Drag across to see any day", day: "Day {day} of {days}", month: "Month {n} of {months}",
    }),
    block("inside", "insert", {
      inTitle: "In the sleeve",
      inside: [
        { title: "Music without ads", text: "Play any song, in any order, with no breaks." },
        { title: "Downloads", text: "Save music to your phone and play it with no signal." },
        { title: "Audio up to about 320 kbps", text: "Spotify's Very High setting." },
        { title: "One account", text: "The one-person plan, for {plan}." },
      ],
      outTitle: "Not in the sleeve",
      outside: [
        { title: "Duo, Family or Platinum", text: "This is the one-person plan, called Premium Standard in India." },
        { title: "A renewal", text: "When the time is up, it stops. Buy again only if you want to." },
        { title: "Spotify's approval", text: "Its terms say a plan is for the country you live in and can't be resold, so it can end the plan early." },
      ],
      end: "If Spotify ends it early, we refund the time you didn't get.", link: "See how much", to: "/#refunds",
    }),
  ],
});

const sideB = page({
  name: "Side B", bar: false, end: false, buy: false,
  title: "Side B: make music in your browser | {brand}",
  text: "A free music maker in your browser. Drums, 18 instruments and your own songs, in layers. Arrange a full piece and download it as WAV, M4A or MIDI.",
  card: { title: "Side B", text: "Make music in your browser.", image: "", note: "" },
  blocks: [block("studio", "studio", {})],
});

const privacy = page({
  name: "Privacy", buy: false,
  title: "What we keep and why | {brand}", text: "The personal details {brand} stores, what each is for, and how to remove them.",
  blocks: [block("clauses", "clauses", {
    title: "What we keep and why",
    parts: [
      { title: "When you buy", text: "Your email address, the plan, the price and the country your connection comes from. We need these to deliver the plan, answer you and send money back.\n\nIf your plan is switched on by hand, the email of your Spotify account. We never ask for your Spotify password.\n\nYour card number goes straight to the payment company. It never reaches us." },
      { title: "When you make an account", text: "With Google: your name and email address. We don't get your Google password, contacts or files.\n\nWith an email address: that address and a password. The password is stored scrambled, so nobody here can read it.\n\nYour country, city and phone number, which you type yourself. We use the phone number only when something about an order needs a call or a message.\n\nPieces you choose to save on Side B. Songs you open there stay on your device and are never sent to us." },
      { title: "Who can see it", text: "You, and the people who run this shop. Only the shop's owner can see phone numbers.\n\nAccounts are stored with Supabase, in Mumbai, India. Google handles signing in if you choose it. A payment company handles paying.\n\nWe don't sell your details or show adverts." },
      { title: "Cookies", text: "Cookies that keep you signed in, and nothing else. There are no advertising or tracking cookies.\n\nWe count visits to checkout without cookies or anything that points to you." },
      { title: "How long, and how to remove it", text: "Your account stays until you delete it. You can do that under Settings on your account page, and it works at once. You can download a copy of everything first.\n\nWe keep records of paid orders after that. Orders that were never paid are removed after 30 days." },
      { title: "Ask us", text: "{legal} runs this shop. Write to {support} to see, correct or remove what we hold about you." },
    ],
  })],
});

export const PAGES_START: Record<string, PageDoc> = { home, premium, "side-b": sideB, privacy };
export const FIXED = Object.keys(PAGES_START);
