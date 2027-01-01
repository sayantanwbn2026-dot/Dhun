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

const { mode: _m, provider: _p, cryptoProvider: _x, accounts: _a, renews: _r, defaultCurrency: _c, ...shop } = SHOP;
export const SHOP_START: ShopDoc = structuredClone(shop);
export const COUNTRIES_START: CountriesDoc = structuredClone(COUNTRY_START);

export const SITE_START: SiteDoc = {
  logo: "", icon: "", share: "",
  notice: { on: false, text: "", to: "" },
  links: [
    { label: "Plans and pricing", to: "/plans", where: "all" },
    { label: "How it works", to: "/how-it-works", where: "all" },
    { label: "What you get", to: "/premium", where: "all" },
    { label: "Refunds", to: "/refunds", where: "all" },
    { label: "Questions", to: "/questions", where: "all" },
    { label: "Side B", to: "/side-b", where: "all" },
    { label: "Prices by country", to: "/prices", where: "menu" },
    { label: "Send a gift", to: "/gift", where: "menu" },
    { label: "Find your order", to: "/orders", where: "menu" },
    { label: "Help", to: "/help", where: "menu" },
  ],
  signin: true, chat: true, player: true, tune: true, search: true,
  foot: {
    line: "Dhun is Hindi for a tune. Keep yours playing for {monthly} a month.", button: "Get {plan}",
    one: [
      { label: "Plans and pricing", to: "/plans" }, { label: "How it works", to: "/how-it-works" }, { label: "What you get", to: "/premium" }, { label: "Prices by country", to: "/prices" }, { label: "Send a gift", to: "/gift" },
      { label: "Refunds", to: "/refunds" }, { label: "Questions", to: "/questions" }, { label: "Side B", to: "/side-b" },
    ],
    two: [
      { label: "Find your order", to: "/orders" }, { label: "Help", to: "/help" }, { label: "Guides", to: "/guides" }, { label: "About", to: "/about" },
      { label: "Terms", to: "/terms" }, { label: "Privacy", to: "/privacy" },
    ],
    account: true, sounds: true, word: true, rise: true,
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

/** The same three plans on the front page and on their own page. /admin changes each on its own. */
const PLANS: Values = {
    title: "Pick how long", pick: "Compare with Spotify in", compare: true,
    listTitle: "In every plan", list: ["Premium Standard for one account", "No ads, and downloads for offline", "One payment. It doesn't renew", "A refund for the rest if it stops early"].map((text) => ({ text })),
    link: "See everything in it", to: "/premium", best: "yearly",
    near: "about {here}", month: "Each month", home: "Spotify at home", save: "You save", button: "Get {plan}",
    note: "We're not Spotify, and Spotify can end plans used outside their country. Home prices are Spotify's one-person plan in {the_country}, from its own website on {checked}, times the number of months. You're charged in US dollars.",
};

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
    block("promises", "promises", {
      title: "What we promise",
      items: [
        { title: "Pay once", text: "By {ways}. It never renews." },
        { title: "Unused time comes back", text: "If it stops early, we refund the rest." },
        { title: "Your password stays yours", text: "We never ask for it." },
        { title: "A person answers", text: "Write to us in the chat." },
      ],
    }),
    block("drop", "drop", {
      title: "Wait for the drop.", text: "One month of Spotify Premium, at home and here.", pick: "Spotify at home in",
      was: "{home_month} at home", at: "a month at home", here: "a month here, on the {plan_word} plan",
      keep: "You keep {keep} every month.", button: "", spoken: "Spotify Premium costs {home_month} a month in {the_country}. Here it is {here_month} a month on the {plan_word} plan.",
    }),
    block("plans", "plans", PLANS, { anchor: "plans" }),
    block("why", "grooves", {
      title: "Same Spotify. Your country sets the price.", text: "Each groove is a country. The closer the needle gets to the label, the less people there pay each month.",
      tour: ["DK", "GB", "DE", "US", "AU", "SG", "AE"].map((code) => ({ code })), yours: "your country", month: "a month", about: "about {usd} a month",
      end: "We buy here, add our margin, and you still pay less than at home.", link: "See every country", to: "/prices",
    }, { anchor: "why" }),
    block("inside", "flip", {
      title: "Flick through what you get.", text: "Same Spotify, same account, for one payment.",
      items: [
        { title: "No ads", text: "Play any song, in any order, with no breaks.", colour: "yellow", art: "grooves" },
        { title: "No signal, no problem", text: "Download your music and play it on a plane, a train or a mountain.", colour: "peach", art: "signal" },
        { title: "Sharper sound", text: "Up to about 320 kbps, Spotify's Very High setting.", colour: "lilac", art: "dots" },
        { title: "Paid once", text: "One payment for the whole term. It doesn't renew.", colour: "white", art: "once" },
        { title: "Unused time comes back", text: "If it stops early, we refund the months you didn't get.", colour: "orange", art: "back" },
      ],
    }),
    block("reviews", "reviews", {
      title: "What buyers say", text: "Only people who bought here can write one. We show the bad ones too.", more: "Show more",
    }, { anchor: "reviews" }),
    block("more", "cards", {
      title: "Before you buy", text: "", columns: 3, ratio: "own", lined: true,
      items: [
        { title: "Will it work for you?", text: "Three questions, and you know.", to: "/premium#fit" },
        { title: "How it works", text: "Four steps from here to your headphones.", to: "/how-it-works" },
        { title: "Refunds", text: "If it stops early, the rest of your money comes back.", to: "/refunds" },
        { title: "Questions", text: "What Spotify allows, what you get, and why it costs less.", to: "/questions" },
      ].map((c) => ({ picture: "", alt: "", label: "", ...c })),
    }),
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
    block("cut", "cut", {
      title: "Cut the ads.", text: "On free Spotify, ads play between songs. With Premium, the music doesn't stop.",
      song: "La la la\nla la la\nla la la", ad: "Ad",
    }),
    block("free", "compare", {
      title: "Free or Premium?", text: "The same songs and the same playlists. This is what changes.", them: "Spotify Free", us: "Premium",
      rows: [
        { q: "Ads", them: "Between songs.", us: "None in music." },
        { q: "Picking a song", them: "Limited on a phone.", us: "Any song, in any order." },
        { q: "No signal", them: "Nothing to play.", us: "Your downloads play on." },
        { q: "Sound", them: "Up to about 160 kbps.", us: "Up to about 320 kbps." },
      ],
    }),
    block("inside", "insert", {
      inTitle: "What you get",
      inside: [
        { title: "Music without ads", text: "Play any song, in any order, with no breaks." },
        { title: "Downloads", text: "Save music to your phone and play it with no signal." },
        { title: "Audio up to about 320 kbps", text: "Spotify's Very High setting." },
        { title: "One account", text: "The one-person plan, for {plan}." },
      ],
      outTitle: "What you don't get",
      outside: [
        { title: "Duo, Family or Platinum", text: "This is the one-person plan, called Premium Standard in India." },
        { title: "A renewal", text: "When the time is up, it stops. Buy again only if you want to." },
        { title: "Spotify's approval", text: "Its terms say a plan is for the country you live in and can't be resold, so it can end the plan early." },
      ],
      end: "If Spotify ends it early, we refund the time you didn't get.", link: "See how much", to: "/refunds",
    }),
    block("fit", "fit", {
      title: "Will it work for you?", text: "Three questions, and you know.",
      items: [
        { q: "What do you have now?", options: [
          { label: "Spotify Free", is: "yes", text: "Good. Your playlists and likes stay where they are." },
          { label: "Premium I pay for", is: "first", text: "Cancel it first. It keeps playing until the day you've paid for, so buy close to that day." },
          { label: "Family, Duo, Student", is: "first", text: "Leave that plan first. This one is for a single account." },
        ] },
        { q: "Who is it for?", options: [
          { label: "Me", is: "yes", text: "One account is what you get." },
          { label: "Someone else", is: "yes", text: "Pay with your own email. Your order page makes a gift link to send them." },
          { label: "Several people", is: "first", text: "Each plan is for one account, so make one order for each person." },
        ] },
        { q: "Spotify can end plans used outside their country. Is that all right?", options: [
          { label: "Yes, if I get the rest back", is: "yes", text: "You do. We refund the time you didn't get." },
          { label: "No", is: "no", text: "Then buy from Spotify itself. That is the safe way, and we'd rather say so now." },
        ] },
      ],
      yes: "Yes, this fits you.", first: "Yes, after one thing.", no: "This one isn't for you.", button: "Get {plan}",
    }, { anchor: "fit" }),
  ],
});

const sideB = page({
  name: "Side B", bar: false, end: false, buy: false,
  title: "Side B: make music in your browser | {brand}",
  text: "A free music maker in your browser. Drums, 18 instruments and your own songs, in layers. Arrange a full piece and download it as WAV, M4A or MIDI.",
  card: { title: "Side B", text: "Make music in your browser.", image: "", note: "" },
  blocks: [block("studio", "studio", { desk: true, title: "Experience Side\u00a0B on desktop", text: "Make beats, record, play guitar and split songs. It's free and runs in your browser.", button: "Send the link", picture: "" })],
});

const privacy = page({
  name: "Privacy", buy: false,
  title: "What we keep and why | {brand}", text: "The personal details {brand} stores, what each is for, and how to remove them.",
  blocks: [block("clauses", "clauses", {
    title: "What we keep and why",
    parts: [
      { title: "When you buy", text: "Your email address, the plan, the price and the country your connection comes from. We need these to deliver the plan, answer you and send money back.\n\nIf your plan is switched on by hand, the email of your Spotify account. We never ask for your Spotify password.\n\nYour card number goes straight to the payment company. It never reaches us. If you pay with crypto, we keep the coin, the amount and the address you paid to, and never ask for your wallet's secret words." },
      { title: "When you make an account", text: "With Google: your name and email address. We don't get your Google password, contacts or files.\n\nWith an email address: that address and a password. The password is stored scrambled, so nobody here can read it.\n\nYour country, city and phone number, which you type yourself. We use the phone number only when something about an order needs a call or a message.\n\nShort notes we make about your orders, so we can help you faster.\n\nPieces you choose to save on Side B. Songs you open there, and anything you record there, stay on your device and are never sent to us." },
      { title: "When you leave a review or send a gift", text: "A review is public: your stars, your words, the plan, the month, and a name if you add one. Change or remove it on your order page.\n\nFor a gift we keep the two names and the note you write, until 30 days after the plan ends. Whoever has the gift link sees them and how to switch the plan on, never your email or what you paid." },
      { title: "When you write to us", text: "What you write in the chat, the page you wrote from, and your email address if you give it. We use them to answer you.\n\nA chat is deleted a year after its last message, or with your account if you delete that sooner. A guest's chat that never got an answer goes after 90 days." },
      { title: "Who can see it", text: "You, and the person who runs this shop. Someone who helps with orders sees the order and its email addresses, never your phone number or your chat.\n\nAccounts and chats are stored with Supabase, in Mumbai, India. The website runs on Vercel. Google handles signing in if you choose it. A payment company handles paying, and an email company sends our emails.\n\nWe don't sell your details or show adverts." },
      { title: "Cookies", text: "One kind keeps you signed in. The other keeps your chat yours, so only this browser can open it. There are no advertising or tracking cookies.\n\nWe count visits to checkout without anything that points to you. To stop abuse, we also count tries per connection for up to a day." },
      { title: "How long, and how to remove it", text: "Your account stays until you delete it. You can do that under Settings on your account page, and it works at once. You can download a copy of everything first.\n\nWe keep records of paid orders after that. Activation codes and Spotify emails are removed from them 30 days after the plan ends. Orders that were never paid are removed after 30 days." },
      { title: "Ask us", text: "{legal} runs this shop. [Write to us](/help) to see, correct or remove what we hold about you." },
    ],
  })],
});

/* ---------- a page for every link in the menu ---------- */
const prices = page({
  name: "Prices by country",
  title: "Spotify Premium prices by country | {brand}",
  text: "What Spotify Premium costs each month in every country we have checked, and what you would pay here instead.",
  blocks: [block("board", "board", {
    title: "Spotify, country by country", text: "One person, one month.", label: "Find your country", dear: "Highest first", az: "A to Z",
    ours: "Here, on the 12-month plan", india: "Where our plans come from", button: "Get {plan}",
    note: "From Spotify's own website on {checked}, turned into US dollars at that day's rate. Spotify can end plans used outside their country. If yours stops early, we refund the rest.",
  })],
});
const gift = page({
  name: "Send a gift", buy: false,
  title: "Send Spotify Premium as a gift | {brand}",
  text: "Write a card, pick 1, 3 or 12 months of Spotify Premium, and send it as a link.",
  blocks: [
    block("make", "gift", {
      title: "Give someone the music", text: "Write the card. You get a link to send them.", length: "How long", button: "Buy this gift",
      small: "The card stays on this device until you've paid. Then your order page turns it into a link.",
    }),
    block("how", "details", {
      title: "How it gets there",
      items: [
        { label: "You pay once", text: "The receipt and any refund stay with you." },
        { label: "You send the link", text: "In a message, or however you like." },
        { label: "They switch it on", text: "On their own Spotify account. They never see your email or the price." },
      ],
    }),
  ],
});
const plansPage = page({
  name: "Plans and pricing",
  title: "Plans and pricing | {brand}",
  text: "Spotify Premium for 1, 3 or 12 months, next to what it costs in your country. One payment, no renewal.",
  blocks: [
    block("plans", "plans", structuredClone(PLANS), { anchor: "plans" }),
    block("years", "years", {
      title: "One year at home pays for {years_word} here.", text: "Every sleeve is 12 months of Spotify Premium.",
      one: "One year in {the_country}", many: "{years} years here, at {year_price} each", spine: "At home", year: "Year {year}",
    }),
    block("receipt", "receipt", {
      title: "Know someone who pays full price?", text: "Send them the receipt.", pick: "At home in",
      what: "Spotify Premium, {plan}", home: "In {the_country}", ours: "From {brand}, paid once", keep: "You keep", nearly: "You keep about", less: "That's {percent} less.",
      small: "Home price from Spotify's website, {checked}.",
      share: "Share it", save: "Save the picture", words: "Spotify Premium for {plan}: {home} at home, {price} from {brand}.",
    }),
    block("covers", "details", {
      title: "What the price covers",
      items: [
        { label: "Payment", text: "One payment for the whole term. Nothing is charged when it ends." },
        { label: "Currency", text: "US dollars. Your bank may turn it into your own currency at its own rate." },
        { label: "Delivery", text: "By email, to the address you give at checkout." },
        { label: "If it stops early", text: "We refund the time you didn't get. [See how much](/refunds)" },
        { label: "What's in the plan", text: "The one-person plan from India. [See what you get](/premium)" },
        { label: "As a gift", text: "Your order page makes a gift link with your note on it. [Write the card](/gift)" },
      ],
    }),
  ],
});

const how = page({
  name: "How it works",
  title: "How it works | {brand}",
  text: "Choose how long, pay once, check your email, press play. What happens after you pay, step by step.",
  blocks: [
    block("how", "steps", {
      title: "From here to your headphones",
      steps: [
        { title: "Choose how long", text: "1, 3 or 12 months. The longer the term, the less each month costs.", art: "months" },
        { title: "Pay once", text: "The full price is on screen before you pay. When your term ends it simply ends. It doesn't renew by itself.", art: "card" },
        { title: "Check your email", text: "We send you the steps to switch Premium on.", art: "letter" },
        { title: "Press play", text: "Music without ads, downloads for offline, and audio up to about 320 kbps.", art: "sound" },
      ],
    }, { anchor: "how" }),
    block("letter", "letter", {
      title: "Then this lands in your inbox.", text: "Press the button in it, and your order page shows you how to switch Premium on.", sample: "An example",
    }),
    block("after", "details", {
      title: "After you pay",
      items: [
        { label: "Your order page", text: "It shows where your order is and how to switch Premium on. The link is in your receipt. [Lost it?](/orders)" },
        { label: "What we ask for", text: "An email address. Never your Spotify password." },
        { label: "When it ends", text: "We email you a week before. It stops by itself, and you buy again only if you want to." },
        { label: "If something is wrong", text: "Ask for your money back on the order page, or [write to us](/help)." },
      ],
    }),
    block("next", "action", { title: "Three lengths, one price each.", text: "", buttons: [{ label: "See the plans", to: "/plans", style: "solid" }], align: "left" }),
  ],
});

const refundsPage = page({
  name: "Refunds",
  title: "Refunds | {brand}",
  text: "If your plan stops early, we refund the time you didn't get. See how much, and how to ask.",
  blocks: [
    block("refunds", "refunds", {
      title: "If it stops early, the rest is yours.", text: "Buying across borders carries one real risk: Spotify can end the plan. So we carry it. You pay only for the time you got.",
      start: "Start", hint: "Drag to when it stops", stops: "Your {plan_word} plan stops {when}.", back: "We send back", left: "{left} of {all} unused, out of {price}",
    }, { anchor: "refunds" }),
    block("policy", "clauses", {
      title: "How refunds work",
      parts: [
        { title: "It stopped early", text: "If Spotify ends your plan before its last day, we send back the part you didn't get. A 12-month plan that stops after 5 months returns 7 months' worth." },
        { title: "It never arrived", text: "If we can't deliver your plan, you get everything back." },
        { title: "It doesn't work", text: "Tell us first. If we can't fix it, we refund the time you couldn't use." },
        { title: "You changed your mind", text: "Before your plan is switched on, you get everything back. After that, ask, and a person will answer you.\n\nYou may have more rights where you live. Nothing here takes them away." },
        { title: "How to ask", text: "1. Open your order page from the link in your receipt. [Lost the link?](/orders)\n2. Press Request a refund and say what went wrong.\n3. A person reads it and answers by email." },
        { title: "How it comes back", text: "To the card or wallet you paid with. Your bank decides how quickly it shows.\n\nIf you paid with crypto, we send back the same value in US dollars, in the same coin, to an address you give us." },
      ],
    }),
    block("ask", "action", { title: "Want your money back?", text: "Open your order and ask from there.", buttons: [{ label: "Find your order", to: "/orders", style: "solid" }], align: "left" }),
  ],
});

const questions = page({
  name: "Questions",
  title: "Questions and straight answers | {brand}",
  text: "What Spotify allows, what you're buying, why it costs less, and what happens if something goes wrong.",
  blocks: [
    block("find", "answers", {
      title: "What do you want to know?", label: "Search the answers", tries: ["refund", "cancel", "gift", "offline"].map((text) => ({ text })), none: "Nothing about that yet.",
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
    block("buying", "questions", {
      title: "Buying", first: false,
      items: [
        { q: "Do I need an account here?", a: "No. An email address is enough. With an [account](/sign-in) you see all your orders in one place and can save what you make on Side B." },
        { q: "Do you need my Spotify password?", a: "No, never. If someone asks for it in our name, it isn't us." },
        { q: "Can I buy it for someone else?", a: "Yes. Pay with your own email address, then press Make it a gift on your order page. You get a link with your note on it to send them. The plan works on one account. [How it works](/guides#gift)" },
        { q: "Can I buy more than one?", a: "Yes, one order at a time. Each is for one account." },
      ],
    }),
    block("having", "questions", {
      title: "Once you have it", first: false,
      items: [
        { q: "Where is my order?", a: "On your order page. The link is in your receipt. If you can't find that email, [we'll send the link again](/orders)." },
        { q: "What happens when it ends?", a: "Your Spotify account stays, with your playlists and likes. It goes back to the free version, with ads. We email you a week before." },
        { q: "Can I add more time before it ends?", a: "Yes. Open your order and press the button to get more. Your plan and email are already filled in." },
        { q: "It stopped working. What now?", a: "Open your order and press Request a refund, or [write to us](/help). If Spotify ended it, we [refund the rest](/refunds)." },
      ],
    }),
    block("ask", "action", { title: "Not answered here?", text: "", buttons: [{ label: "Write to us", to: "/help", style: "solid" }], align: "left" }),
  ],
});

const orders = page({
  name: "Find your order", buy: false,
  title: "Find your order | {brand}",
  text: "Lost the link to your order? Type the email address you paid with and we'll send it again.",
  blocks: [block("lookup", "lookup", {
    title: "Find your order", text: "Type the email address you used. We'll send you a link to each order.",
    label: "Your email", button: "Send me the links",
    done: "If {email} has an order with us, the links are on their way. Look in your spam folder too.",
    account: "Have an account? [Your orders are there too](/account).",
  })],
});

const help = page({
  name: "Help", buy: false,
  title: "Help | {brand}",
  text: "Find your order, ask for a refund, or write to a person.",
  blocks: [
    block("quick", "cards", {
      title: "How can we help?", text: "", columns: 3, ratio: "own", lined: true,
      items: [
        { title: "Find your order", text: "We'll send the link to your order page again.", to: "/orders" },
        { title: "Get your money back", text: "When we refund, how much, and how to ask.", to: "/refunds" },
        { title: "Read the answers", text: "Search them all, or read what people ask most.", to: "/questions" },
        { title: "Follow a guide", text: "Switching over, downloads, better sound and gifts.", to: "/guides" },
      ].map((c) => ({ picture: "", alt: "", label: "", ...c })),
    }),
    block("write", "contact", { title: "Write to us", text: "This chat goes straight to the person who runs the shop. The answer comes back here." }, { anchor: "write" }),
  ],
});

/* What Spotify itself says about each of these is on support.spotify.com. */
const guides = page({
  name: "Guides", buy: false,
  title: "Guides | {brand}",
  text: "How to switch over from the plan you have, download music, get better sound and send Premium as a gift.",
  blocks: [
    block("list", "cards", {
      title: "Guides", text: "Short ones. Each takes a minute.", columns: 3, ratio: "own", lined: true,
      items: [
        { title: "Switch over from the plan you have", text: "Without paying twice.", to: "/guides#switch" },
        { title: "Play without a signal", text: "Download your music to your phone.", to: "/guides#offline" },
        { title: "Get the best sound", text: "One setting, three taps.", to: "/guides#sound" },
        { title: "Send it as a gift", text: "A link with your note on it.", to: "/guides#gift" },
        { title: "If Premium stops", text: "What to check, and how to get your money back.", to: "/guides#stopped" },
      ].map((c) => ({ picture: "", alt: "", label: "", ...c })),
    }),
    block("switch", "numbered", {
      title: "Switch over from the plan you have", numbers: true,
      items: [
        { title: "See when it's paid until", text: "Sign in at [spotify.com/account](https://www.spotify.com/account) and look at your plan." },
        { title: "Cancel it there", text: "Premium keeps playing until that day. If you pay through a phone company, cancel with them." },
        { title: "On Family or Duo? Leave it", text: "Leaving takes only you off it. If you're the one who pays, cancelling ends it for everyone on it." },
        { title: "Buy close to that day", text: "Then you don't pay twice. Your playlists and likes stay, because it's the same account." },
      ],
    }, { anchor: "switch" }),
    block("offline", "numbered", {
      title: "Play without a signal", numbers: true,
      items: [
        { title: "Open a playlist or album", text: "On your phone, while you're on Wi-Fi." },
        { title: "Press the download arrow", text: "Songs that are ready get a small arrow next to them." },
        { title: "Go online once every 30 days", text: "Spotify checks your plan then. If it can't, the downloads go away." },
      ],
    }, { anchor: "offline" }),
    block("sound", "numbered", {
      title: "Get the best sound", numbers: true,
      items: [
        { title: "Open the settings", text: "Press your picture, then Settings and privacy." },
        { title: "Find the quality setting", text: "It's called Media quality or Audio quality, depending on your version." },
        { title: "Pick Very high", text: "That's about 320 kbps. It uses more data, so you can set mobile data lower than Wi-Fi." },
      ],
    }, { anchor: "sound" }),
    block("gift", "numbered", {
      title: "Send it as a gift", numbers: true,
      items: [
        { title: "Write the card", text: "[Add their name and a note](/gift), or do it later on your order page." },
        { title: "Buy it with your own email", text: "The receipt and any refund stay with you." },
        { title: "Send them the link", text: "They see your note and how to switch Premium on. They don't see your email or the price." },
      ],
    }, { anchor: "gift" }),
    block("stopped", "numbered", {
      title: "If Premium stops", numbers: true,
      items: [
        { title: "Check the account", text: "Make sure you're signed in to the one you switched it on with. Then close Spotify and open it again." },
        { title: "Open your order", text: "It shows the day your plan ends. [Lost the link?](/orders)" },
        { title: "Ask for the rest back", text: "Press Request a refund. If it stopped before that day, we [send back the time you didn't get](/refunds)." },
      ],
    }, { anchor: "stopped" }),
    block("ask", "action", { title: "Still stuck?", text: "", buttons: [{ label: "Write to us", to: "/help", style: "solid" }], align: "left" }),
  ],
});

const about = page({
  name: "About",
  title: "About {brand}",
  text: "One small shop that sells one thing: Spotify Premium from India, for people who live elsewhere.",
  blocks: [
    block("world", "world", {
      title: "The price depends on where you stand.", one: "In {the_country}, Spotify Premium is {home_month} a month.", two: "In India it's {india}, {india_here}.",
      three: "We buy there and add our margin. You pay {here_month} a month on the {plan_word} plan.", pick: "You're in",
    }),
    block("who", "lit", {
      title: "One shop.\nOne thing to buy.",
      text: "{brand} buys Spotify Premium in India, where it costs {india_usd} a month, and sells it to people who live elsewhere.\n\nWe aren't Spotify, and we tell you what can go wrong before you pay.",
    }),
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
    block("next", "action", { title: "See if it's worth it where you live.", text: "", buttons: [{ label: "Compare prices", to: "/plans", style: "solid" }], align: "left" }),
  ],
});

const terms = page({
  name: "Terms", buy: false,
  title: "Terms | {brand}", text: "The rules for buying from {brand} and using Side B.",
  blocks: [block("clauses", "clauses", {
    title: "Terms",
    parts: [
      { title: "Who you buy from", text: "{legal} runs {brand}. We're an independent reseller. We aren't Spotify, and Spotify doesn't endorse us." },
      { title: "What you buy", text: "Spotify's one-person plan from India for 1, 3 or 12 months, on one account. [What's in it](/premium)" },
      { title: "What Spotify says", text: "Spotify's terms say a plan is for the country you live in, and that plans can't be resold. It can end a plan bought this way. If that happens, we refund the time you didn't get." },
      { title: "Paying", text: "The price on screen when you pay is the whole price, in US dollars. You pay once. Nothing renews.\n\nThe payment company handles your card. We never see the number.\n\nIf you pay with crypto, send the exact coin on the network shown at checkout. A crypto payment can't be undone once it is sent." },
      { title: "Delivery", text: "We send your plan by email. You can follow it on your order page. Check that your email address is right, because that's where it goes." },
      { title: "Refunds", text: "They're explained on the [refunds page](/refunds), which is part of these terms." },
      { title: "Your side", text: "Use the plan on one account. Don't sell it on. Don't pay with a card that isn't yours." },
      { title: "Reviews", text: "You can write one once your plan has arrived. We publish it as you wrote it, good or bad. We take one down only for abuse, for private details, or because it isn't about this shop, and its stars still count." },
      { title: "Side B", text: "What you make on Side B is yours. If you bring in a song, make sure you're allowed to use it. Songs and recordings stay on your device." },
      { title: "Your rights", text: "You may have rights as a buyer where you live. Nothing here takes them away." },
      { title: "Changes", text: "If these terms change, the ones shown when you paid still apply to that order." },
      { title: "Ask us", text: "[Write to us](/help) if anything here isn't clear." },
    ],
  })],
});

export const PAGES_START: Record<string, PageDoc> = {
  home, plans: plansPage, "how-it-works": how, premium, prices, gift, refunds: refundsPage, questions, "side-b": sideB, orders, help, guides, about, terms, privacy,
};
export const FIXED = Object.keys(PAGES_START);
