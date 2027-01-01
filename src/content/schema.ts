import { COUNTRIES_START, DESIGN_START, FIXED, LOOK, PAGES_START, SHOP_START, SITE_START } from "./defaults";
import { blank, clean, type Field, type Fields } from "./fields";
import type { Block, Docs, Look, PageCard, PageDoc, Values } from "./types";
export { VALUES, VALUE_NAMES } from "./values";

/* ---------- parts used in many places ---------- */
type Of<T extends Field["t"]> = Field & { t: T };
const RATIO: Of<"pick"> = { t: "pick", label: "Picture shape", of: [["own", "As it is"], ["1:1", "Square"], ["4:3", "4:3"], ["3:2", "3:2"], ["16:9", "Wide"], ["3:4", "Tall"]] };
const COLUMNS: Of<"pick"> = { t: "pick", label: "Side by side", tip: "On a computer. Phones show one or two.", of: [[2, "2"], [3, "3"], [4, "4"]] };
const alt: Of<"line"> = { t: "line", label: "What the picture shows", tip: "Read aloud to people who can't see it, and by search engines." };
const BUTTONS: Of<"list"> = {
  t: "list", label: "Buttons", one: "button", max: 3, head: "label",
  of: { label: { t: "line", label: "Words", max: 60 }, to: { t: "link", label: "Opens" }, style: { t: "pick", label: "Look", of: [["solid", "Filled"], ["line", "Outline"], ["link", "Text link"]] } },
};
const title: Of<"area"> = { t: "area", label: "Heading", max: 300 }, intro: Of<"rich"> = { t: "rich", label: "Text under the heading", max: 2000 };
const rows = (label: string, one: string, max: number, of: Fields, head = "title"): Of<"list"> => ({ t: "list", label, one, max, of, head });

/* ---------- how any section looks ---------- */
export const LOOK_FIELDS: Fields = {
  back: { t: "pick", label: "Background", of: [["none", "Black"], ["soft", "Dark grey"], ["yellow", "Yellow"], ["peach", "Peach"], ["lilac", "Lilac"], ["paper", "White"], ["picture", "Picture"]] },
  picture: { t: "picture", label: "Background picture", when: ["back", "picture"] },
  above: { t: "pick", label: "Space above", of: [["own", "Standard"], ["none", "None"], ["small", "Small"], ["large", "Large"]] },
  below: { t: "pick", label: "Space below", of: [["own", "Standard"], ["none", "None"], ["small", "Small"], ["large", "Large"]] },
  lines: { t: "pick", label: "Lines down the page", of: [["own", "Standard"], ["none", "None"], ["middle", "Middle one"], ["all", "All three"]] },
  dots: { t: "pick", label: "Dot pattern", of: [["own", "Standard"], ["on", "On"], ["off", "Off"]] },
  show: { t: "pick", label: "Show on", of: [["all", "Every screen"], ["wide", "Computers and tablets"], ["phone", "Phones only"]] },
  anchor: { t: "anchor", label: "Name for links", tip: "Give it a short name, such as prices, and any link can jump here with #prices." },
};

/* ---------- every kind of section ---------- */
export type Kind = { name: string; tip: string; group: "Build your own" | "From the shop"; fields: Fields; make: () => Values; /** Has its own full look, so lines and spacing don't apply. */ whole?: true; /** Part of the page itself. Can't be added, copied or removed. */ built?: true };
const shopStart = (page: string, type: string) => () => structuredClone(PAGES_START[page].blocks.find((b) => b.type === type)!.v);
export const KINDS: Record<string, Kind> = {
  cover: {
    name: "Opening", tip: "The first thing on a page: a big heading, with or without a picture.", group: "Build your own",
    fields: {
      layout: { t: "pick", label: "Layout", of: [["words", "Words only"], ["behind", "Picture behind"], ["below", "Picture below"], ["beside", "Picture beside"]] },
      note: { t: "line", label: "Small line above", max: 120 }, title, size: { t: "pick", label: "Heading size", of: [["big", "Big"], ["normal", "Normal"]] },
      text: { ...intro, label: "Text" }, buttons: BUTTONS,
      picture: { t: "picture", label: "Picture" }, alt, tall: { t: "switch", label: "Fill the screen" },
    },
    make: () => ({ layout: "words", note: "", title: "A new page", size: "big", text: "", buttons: [], picture: "", alt: "", tall: false }),
  },
  text: {
    name: "Text", tip: "Paragraphs, small headings and lists.", group: "Build your own",
    fields: { layout: { t: "pick", label: "Layout", of: [["halves", "Heading left, text right"], ["left", "One column"], ["middle", "Centred column"]] }, title, text: { t: "rich", label: "Text" }, size: { t: "pick", label: "Text size", of: [["normal", "Normal"], ["large", "Large"]] }, buttons: BUTTONS },
    make: () => ({ layout: "halves", title: "Heading", text: "Write here.", size: "normal", buttons: [] }),
  },
  picture: {
    name: "Picture", tip: "One picture, as wide as you like.", group: "Build your own",
    fields: { picture: { t: "picture", label: "Picture" }, alt, width: { t: "pick", label: "Width", of: [["full", "Edge to edge"], ["page", "Page width"], ["right", "Right half"], ["narrow", "Centred, narrow"]] }, ratio: RATIO, caption: { t: "line", label: "Caption" } },
    make: () => ({ picture: "", alt: "", width: "page", ratio: "own", caption: "" }),
  },
  split: {
    name: "Picture and text", tip: "A picture on one side, words on the other.", group: "Build your own",
    fields: { side: { t: "pick", label: "Picture on the", of: [["left", "Left"], ["right", "Right"]] }, picture: { t: "picture", label: "Picture" }, alt, ratio: RATIO, edge: { t: "switch", label: "Run the picture to the edge" }, align: { t: "pick", label: "Text sits", of: [["middle", "In the middle"], ["top", "At the top"]] }, title, text: { t: "rich", label: "Text" }, buttons: BUTTONS },
    make: () => ({ side: "left", picture: "", alt: "", ratio: "4:3", edge: false, align: "middle", title: "Heading", text: "Write here.", buttons: [] }),
  },
  gallery: {
    name: "Gallery", tip: "Several pictures in a grid.", group: "Build your own",
    fields: { title, text: intro, columns: COLUMNS, ratio: RATIO, tight: { t: "switch", label: "Close together" }, items: rows("Pictures", "picture", 40, { picture: { t: "picture", label: "Picture" }, alt, caption: { t: "line", label: "Caption" } }, "alt") },
    make: () => ({ title: "", text: "", columns: 3, ratio: "4:3", tight: false, items: [] }),
  },
  cards: {
    name: "Cards", tip: "A grid of short pieces, each with a heading, text, picture and link.", group: "Build your own",
    fields: { title, text: intro, lined: { t: "switch", label: "A list instead of cards", tip: "One row each, to the right of the heading." }, columns: { ...COLUMNS, when: ["lined", false] }, ratio: RATIO, items: rows("Cards", "card", 24, { picture: { t: "picture", label: "Picture" }, alt, title: { t: "line", label: "Heading" }, text: { t: "area", label: "Text" }, label: { t: "line", label: "Link words", tip: "Leave empty to make the whole card the link." }, to: { t: "link", label: "Opens" } }) },
    make: () => ({ title: "Heading", text: "", columns: 3, ratio: "4:3", lined: false, items: ["First", "Second", "Third"].map((t) => ({ picture: "", alt: "", title: t, text: "Say something about it.", label: "", to: "" })) }),
  },
  pages: {
    name: "Projects", tip: "Links to your project pages, with their pictures. New projects appear by themselves.", group: "Build your own",
    fields: { title, text: intro, which: { t: "pick", label: "Show", of: [["all", "Every project"], ["picked", "Ones I pick"]] }, items: { ...rows("Pages", "page", 24, { page: { t: "page", label: "Page" } }, "page"), when: ["which", "picked"] }, columns: COLUMNS, ratio: RATIO },
    make: () => ({ title: "Projects", text: "", which: "all", items: [], columns: 3, ratio: "4:3" }),
  },
  facts: {
    name: "Big figures", tip: "Up to eight numbers with a short label each.", group: "Build your own",
    fields: { title, text: intro, items: rows("Figures", "figure", 8, { figure: { t: "line", label: "Figure", max: 24 }, label: { t: "line", label: "Label" } }, "figure") },
    make: () => ({ title: "", text: "", items: [{ figure: "3", label: "lengths to choose from" }, { figure: "1", label: "payment" }] }),
  },
  details: {
    name: "Details list", tip: "Labels and answers in rows, such as client, year and role.", group: "Build your own",
    fields: { title, items: rows("Rows", "row", 30, { label: { t: "line", label: "Label" }, text: { t: "area", label: "Answer" } }, "label") },
    make: () => ({ title: "Details", items: [{ label: "Year", text: "2026" }, { label: "Made by", text: "{brand}" }] }),
  },
  line: {
    name: "Big line", tip: "One sentence or quote, set large.", group: "Build your own",
    fields: { text: { t: "area", label: "Words", max: 500 }, by: { t: "line", label: "Who said it" }, align: { t: "pick", label: "Sits", of: [["left", "Left"], ["middle", "Middle"]] } },
    make: () => ({ text: "One sentence worth stopping for.", by: "", align: "left" }),
  },
  numbered: {
    name: "Steps list", tip: "Things to do in order.", group: "Build your own",
    fields: { title, numbers: { t: "switch", label: "Show numbers" }, items: rows("Steps", "step", 20, { title: { t: "line", label: "Heading" }, text: { t: "area", label: "Text" } }) },
    make: () => ({ title: "How it goes", numbers: true, items: ["First", "Then", "Last"].map((t) => ({ title: t, text: "What happens here." })) }),
  },
  action: {
    name: "Call to action", tip: "A heading and a button, to end a page or part of one.", group: "Build your own",
    fields: { title, text: { ...intro, label: "Text" }, buttons: BUTTONS, align: { t: "pick", label: "Sits", of: [["left", "Left"], ["middle", "Middle"]] } },
    make: () => ({ title: "Ready when you are", text: "", buttons: [{ label: "Get {plan}", to: "/checkout", style: "solid" }], align: "left" }),
  },
  gap: {
    name: "Space", tip: "Empty room between two sections.", group: "Build your own",
    fields: { size: { t: "pick", label: "Height", of: [["small", "Small"], ["medium", "Medium"], ["large", "Large"]] }, line: { t: "switch", label: "With a line" } },
    make: () => ({ size: "medium", line: false }),
  },

  hero: {
    name: "Front poster", tip: "The big word, the record and the three prices. Works best first on a page.", group: "From the shop", whole: true,
    fields: {
      thin: { t: "line", label: "Small word", max: 24 }, word: { t: "line", label: "Big word", max: 14, tip: "Six letters or so looks best. Longer words shrink to fit." }, spoken: { t: "line", label: "Read aloud as", tip: "What search engines and screen readers get instead of the two words." },
      line: { t: "line", label: "Sentence" }, small: { t: "line", label: "Small print" },
      art: { t: "pick", label: "In the middle", of: [["record", "The spinning record"], ["picture", "A picture"], ["none", "Nothing"]] }, picture: { t: "picture", label: "Picture", when: ["art", "picture"] }, alt: { ...alt, when: ["art", "picture"] },
      glow: { t: "switch", label: "Colour glow in the corner" }, prices: { t: "switch", label: "Show the three prices" }, button: { t: "line", label: "Button", max: 60 },
    },
    make: shopStart("home", "hero"),
  },
  plans: {
    name: "Plans and prices", tip: "The three plans next to what Spotify costs at home.", group: "From the shop",
    fields: {
      title, compare: { t: "switch", label: "Compare with the visitor's country" }, pick: { t: "line", label: "Words above the country list", when: ["compare", true] },
      best: { t: "pick", label: "Plan in yellow", of: [["monthly", "1 month"], ["quarterly", "3 months"], ["yearly", "12 months"], ["", "None"]] },
      listTitle: { t: "line", label: "List heading" }, list: rows("In every plan", "line", 10, { text: { t: "line", label: "Text" } }, "text"), link: { t: "line", label: "Link words" }, to: { t: "link", label: "Link opens" },
      near: { t: "line", label: "Under the price", tip: "Hidden for people who pay in US dollars at home. Leave empty for none.", max: 40, fill: ["here"], when: ["compare", true] }, month: { t: "line", label: "Label: price a month" }, home: { t: "line", label: "Label: price at home", when: ["compare", true] }, save: { t: "line", label: "Label: saving", when: ["compare", true] }, button: { t: "line", label: "Button", max: 60 },
      note: { t: "area", label: "Note at the bottom", tip: "Says where the prices come from and what Spotify can do. Keep both true." },
    },
    make: shopStart("home", "plans"),
  },
  promises: {
    name: "Promises in a row", tip: "Two to four short promises next to each other. Keep every one true.", group: "From the shop",
    fields: { title: { t: "line", label: "Read aloud as", tip: "What the row is called for people who listen to the page." }, items: rows("Promises", "promise", 4, { title: { t: "line", label: "Promise", max: 40 }, text: { t: "area", label: "Small line", max: 120 } }) },
    make: shopStart("home", "promises"),
  },
  reviews: {
    name: "Reviews from buyers", tip: "Real ones only: buyers write them on their order page. The section stays hidden until there is one. You see them all in the dashboard.", group: "From the shop",
    fields: { title, text: { ...intro, label: "Text under the heading", tip: "Says how reviews are handled. Keep it true." }, more: { t: "line", label: "Button for more", max: 40 } },
    make: shopStart("home", "reviews"),
  },
  fit: {
    name: "Will it work for you?", tip: "A few questions with buttons. Each answer says what to do, and together they say yes, almost or no.", group: "From the shop",
    fields: {
      title, text: { ...intro, label: "Text under the heading" },
      items: rows("Questions", "question", 5, { q: { t: "line", label: "Question", max: 80 }, options: rows("Answers", "answer", 4, { label: { t: "line", label: "Answer", max: 40 }, is: { t: "pick", label: "Means", of: [["yes", "Fine"], ["first", "Something to do first"], ["no", "Not for them"]] }, text: { t: "area", label: "What it says then", max: 300 } }, "label") }, "q"),
      yes: { t: "line", label: "When all is fine", max: 80 }, first: { t: "line", label: "When there is something to do first", max: 80 }, no: { t: "line", label: "When it isn't for them", max: 80 }, button: { t: "line", label: "Button", max: 60 },
    },
    make: shopStart("premium", "fit"),
  },
  answers: {
    name: "Search the answers", tip: "Looks through the questions, rules and guides on all of the shop's own pages while people type.", group: "From the shop",
    fields: { title, label: { t: "line", label: "In the search box", max: 40 }, tries: rows("Suggestions", "suggestion", 8, { text: { t: "line", label: "Word", max: 24 } }, "text"), none: { t: "line", label: "When nothing fits", max: 120, tip: "A link to write to you stands behind it." } },
    make: shopStart("questions", "answers"),
  },
  steps: {
    name: "How it works", tip: "Steps that scroll past a picture made of dots.", group: "From the shop",
    fields: { title, steps: rows("Steps", "step", 8, { title: { t: "line", label: "Heading" }, text: { t: "area", label: "Text" }, art: { t: "pick", label: "Dot picture", of: [["months", "Number of months"], ["card", "Bank card"], ["letter", "Letter"], ["sound", "Sound bars"], ["tick", "Tick"], ["phone", "Phone"], ["clock", "Clock"], ["world", "Globe"]] } }) },
    make: shopStart("how-it-works", "steps"),
  },
  drop: {
    name: "Falling price", tip: "The price at home falls to yours as people scroll. The numbers come from Countries and Plans.", group: "From the shop",
    fields: {
      title, text: { ...intro, label: "Text under the heading" }, pick: { t: "line", label: "Above the country list", max: 60 },
      was: { t: "line", label: "On the line at the top", max: 60, fill: ["home_month", "country"] }, at: { t: "line", label: "Under the price at home", max: 60, fill: ["country"] }, here: { t: "line", label: "Under your price", max: 60, fill: ["plan", "plan_word"] },
      keep: { t: "line", label: "What they keep", max: 90, fill: ["keep", "country"] }, button: { t: "line", label: "Button", max: 40, fill: ["plan", "price"], tip: "Leave empty for none. The buying bar already shows one on this screen." }, spoken: { t: "area", label: "Read aloud", tip: "For people who listen to the page instead of looking at it.", max: 200, fill: ["home_month", "here_month", "the_country", "plan_word"] },
    },
    make: shopStart("home", "drop"),
  },
  flip: {
    name: "Crate of sleeves", tip: "One promise on each record sleeve. Scrolling flicks through them.", group: "From the shop",
    fields: { title, text: { ...intro, label: "Text under the heading" }, items: rows("Sleeves", "sleeve", 8, {
      title: { t: "line", label: "Promise", max: 40 }, text: { t: "area", label: "Small print on the sleeve", max: 160 },
      colour: { t: "pick", label: "Colour", of: [["yellow", "Yellow"], ["peach", "Peach"], ["lilac", "Lilac"], ["amber", "Amber"], ["orange", "Orange"], ["white", "White"]] },
      art: { t: "pick", label: "Drawing", of: [["grooves", "Grooves with no gaps"], ["signal", "No signal, still playing"], ["dots", "Finer and finer dots"], ["once", "One coin"], ["back", "Months that come back"], ["none", "No drawing"]] },
    }) },
    make: shopStart("home", "flip"),
  },
  years: {
    name: "Years for the same money", tip: "What one year costs at home, laid out in years here. The site does the sum for each country.", group: "From the shop",
    fields: { title: { ...title, fill: ["years_word", "years", "country"] }, text: { ...intro, fill: ["years_word", "years", "years_cost", "year_price", "home_year", "home_usd", "spare", "the_country"] }, one: { t: "line", label: "Under the year at home", max: 80, fill: ["country", "the_country"] }, many: { t: "line", label: "Under the years here", max: 80, fill: ["years", "years_word", "year_price"] }, spine: { t: "line", label: "On the sleeve at home", max: 20 }, year: { t: "line", label: "On each sleeve here", max: 20, fill: ["year"] } },
    make: shopStart("plans", "years"),
  },
  receipt: {
    name: "Receipt to share", tip: "What people save, printed as they scroll. They can save it as a picture or send it to a friend.", group: "From the shop",
    fields: {
      title, text: { ...intro, label: "Text under the heading" }, pick: { t: "line", label: "Above the country list", max: 60 },
      what: { t: "line", label: "What was bought", max: 60, fill: ["plan"] }, home: { t: "line", label: "Line for the price at home", max: 60, fill: ["the_country", "country"] }, ours: { t: "line", label: "Line for your price", max: 60, fill: ["brand"] },
      keep: { t: "line", label: "Above what they keep", max: 40 }, nearly: { t: "line", label: "The same, for other currencies", max: 40, tip: "Your price is in dollars, so what people keep in another currency is a close figure." }, less: { t: "line", label: "Under what they keep", max: 60, fill: ["percent"] }, small: { t: "area", label: "Small print", max: 160, fill: ["checked"] },
      share: { t: "line", label: "Share button", max: 30 }, save: { t: "line", label: "Save button", max: 30 }, words: { t: "area", label: "Message that goes with it", max: 200, fill: ["home", "price", "plan", "the_country"] },
    },
    make: shopStart("plans", "receipt"),
  },
  cut: {
    name: "Ads cut out", tip: "One big line of a song with ads in it. Scrolling squeezes the ads out.", group: "From the shop",
    fields: { title, text: { ...intro, label: "Text beside the heading" }, song: { t: "area", label: "The song", max: 120, tip: "One part on each line. An ad sits between two parts." }, ad: { t: "line", label: "Word on an ad", max: 16 } },
    make: shopStart("premium", "cut"),
  },
  letter: {
    name: "The email they get", tip: "An envelope opens and the delivery email comes out. Its words are the real ones, under Other words.", group: "From the shop",
    fields: { title, text: { ...intro, label: "Text under the heading" }, sample: { t: "line", label: "Note that it's an example", max: 40 } },
    make: shopStart("how-it-works", "letter"),
  },
  lit: {
    name: "Words that light up", tip: "A few large sentences. Each word lights up as people scroll past it.", group: "From the shop",
    fields: { title, text: { t: "area", label: "Sentences", max: 600, tip: "Anything in curly brackets lights up yellow.", fill: ["brand", "india", "india_usd", "monthly", "country", "the_country", "percent"] } },
    make: shopStart("about", "lit"),
  },
  world: {
    name: "Prices on a map", tip: "From the visitor's country to India and back, with the price in each place.", group: "From the shop",
    fields: {
      title, one: { t: "area", label: "First, in their country", max: 160, fill: ["the_country", "home_month"] }, two: { t: "area", label: "Then, in India", max: 160, fill: ["india", "india_here"] },
      three: { t: "area", label: "And back", max: 160, fill: ["here_month", "plan_word", "brand"] }, pick: { t: "line", label: "Above the country list", max: 60 },
    },
    make: shopStart("about", "world"),
  },
  grooves: {
    name: "Price by country", tip: "The record with a groove for each country.", group: "From the shop",
    fields: { title, text: { ...intro, t: "area" }, tour: rows("Countries on the way", "country", 14, { code: { t: "country", label: "Country" } }, "code"), yours: { t: "line", label: "Label: the visitor's country" }, month: { t: "line", label: "Label: a month" }, about: { t: "line", label: "Label: in dollars", fill: ["usd"] }, end: { t: "line", label: "Last line" }, link: { t: "line", label: "Link words" }, to: { t: "link", label: "Link opens" } },
    make: shopStart("home", "grooves"),
  },
  board: {
    name: "Price board", tip: "Every country in Countries, with what Spotify costs there. People search it, and press one to see what they'd save.", group: "From the shop",
    fields: {
      title, text: { ...intro, t: "area" }, label: { t: "line", label: "In the search box", max: 40 }, dear: { t: "line", label: "Button: highest price first", max: 24 }, az: { t: "line", label: "Button: by name", max: 24 },
      ours: { t: "line", label: "Line for your price", max: 60, tip: "It shows your 12-month plan for one month." }, india: { t: "line", label: "Under India", max: 60 }, button: { t: "line", label: "Button under a country", max: 60 },
      note: { t: "area", label: "Note at the bottom", tip: "Says where the prices come from. Keep it true.", max: 400 },
    },
    make: shopStart("prices", "board"),
  },
  gift: {
    name: "Gift maker", tip: "People write a card, see it, and buy it. Their order page turns it into a link.", group: "From the shop",
    fields: { title, text: { ...intro, t: "area" }, length: { t: "line", label: "Above the three plans", max: 40 }, button: { t: "line", label: "Button", max: 40 }, small: { t: "area", label: "Small print", max: 200 } },
    make: shopStart("gift", "gift"),
  },
  refunds: {
    name: "Refund slider", tip: "Drag to any point in the plan and see what comes back.", group: "From the shop",
    fields: { title, text: { ...intro, t: "area" }, start: { t: "line", label: "Label: start" }, hint: { t: "line", label: "Label: what to do" }, stops: { t: "line", label: "Line under it", fill: ["when"] }, back: { t: "line", label: "Label: refund" }, left: { t: "line", label: "Line under the refund", fill: ["left", "all"] } },
    make: shopStart("refunds", "refunds"),
  },
  compare: {
    name: "Comparison", tip: "Two ways side by side, line by line.", group: "From the shop",
    fields: { title, text: { ...intro, t: "area" }, them: { t: "line", label: "Left column" }, us: { t: "line", label: "Right column" }, rows: rows("Rows", "row", 16, { q: { t: "line", label: "About" }, them: { t: "area", label: "Left" }, us: { t: "area", label: "Right" } }, "q") },
    make: shopStart("about", "compare"),
  },
  questions: {
    name: "Questions", tip: "Questions that open to show the answer.", group: "From the shop",
    fields: { title, first: { t: "switch", label: "Start with the first one open" }, items: rows("Questions", "question", 40, { q: { t: "line", label: "Question" }, a: { t: "rich", label: "Answer", max: 4000 } }, "q") },
    make: shopStart("questions", "questions"),
  },
  buy: {
    name: "Order box", tip: "Choose a length, see the price, buy.", group: "From the shop", whole: true,
    fields: {
      title: { ...title, t: "line" }, month: { t: "line", label: "Label: price a month", tip: "{monthly} is that plan's price for one month." }, save: { t: "line", label: "Saving line", tip: "{saving} is the amount, {country} is a list to pick from. Leave empty to hide it.", fill: ["saving"] }, button: { t: "line", label: "Button", max: 60 }, small: { t: "area", label: "Small print" },
      side: { t: "pick", label: "Order box on the", of: [["left", "Right"], ["right", "Left"]] },
      art: { t: "pick", label: "Beside it", of: [["sleeves", "The record sleeves"], ["picture", "Your own picture"], ["none", "Nothing"]] },
      pictures: { t: "group", label: "Your pictures", tip: "On the sleeves these replace the covers. With one picture, every plan shares it.", of: { monthly: { t: "picture", label: "1 month" }, quarterly: { t: "picture", label: "3 months" }, yearly: { t: "picture", label: "12 months" } } }, alt: { ...alt, when: ["art", "picture"] },
      strip: { t: "line", label: "Words down the sleeve's edge", max: 60, when: ["art", "sleeves"] }, back: { ...rows("On the back of the sleeve", "line", 8, { text: { t: "line", label: "Text", max: 80 } }, "text"), when: ["art", "sleeves"] }, backNote: { t: "area", label: "Note on the back", when: ["art", "sleeves"] }, turn: { t: "line", label: "Button: turn it over", when: ["art", "sleeves"] }, unturn: { t: "line", label: "Button: turn it back", when: ["art", "sleeves"] },
    },
    make: shopStart("premium", "buy"),
  },
  term: {
    name: "When it ends", tip: "A wave to drag across, with the date of any day in the plan.", group: "From the shop",
    fields: { title: { ...title, fill: ["date"] }, soon: { t: "line", label: "Heading while loading" }, text: { ...intro, t: "area" }, hint: { t: "line", label: "What to do" }, day: { t: "line", label: "Label: day", fill: ["day", "days"] }, month: { t: "line", label: "Label: month", fill: ["n", "months"] } },
    make: shopStart("premium", "term"),
  },
  insert: {
    name: "What's in it", tip: "Two lists on white: what the buyer gets and what they don't.", group: "From the shop", whole: true,
    fields: { inTitle: { t: "line", label: "First heading" }, inside: rows("First list", "line", 16, { title: { t: "line", label: "Heading" }, text: { t: "area", label: "Text" } }), outTitle: { t: "line", label: "Second heading" }, outside: rows("Second list", "line", 16, { title: { t: "line", label: "Heading" }, text: { t: "area", label: "Text" } }), end: { t: "line", label: "Last line" }, link: { t: "line", label: "Link words" }, to: { t: "link", label: "Link opens" } },
    make: shopStart("premium", "insert"),
  },
  clauses: {
    name: "Rules and terms", tip: "Headings on the left, plain text on the right. For policies.", group: "From the shop",
    fields: { title, parts: rows("Parts", "part", 40, { title: { t: "line", label: "Heading" }, text: { t: "rich", label: "Text" } }) },
    make: () => ({ title: "Terms", parts: [{ title: "First part", text: "Write here." }] }),
  },
  lookup: {
    name: "Find an order", tip: "Buyers type their email and get the links to their orders again.", group: "From the shop",
    fields: { title, text: { ...intro, t: "area" }, label: { t: "line", label: "Label: email" }, button: { t: "line", label: "Button", max: 60 }, done: { t: "area", label: "What it says after", tip: "The same whether or not there is an order, so nobody can find out who bought here.", fill: ["email"] }, account: { t: "line", label: "Line under it" } },
    make: shopStart("orders", "lookup"),
  },
  contact: {
    name: "The chat", tip: "The same chat as the button on every page, open from the start. You answer it under Chats.", group: "From the shop",
    fields: { title, text: { ...intro, t: "area" } },
    make: shopStart("help", "contact"),
  },
  studio: { name: "The music maker", tip: "Side B itself. It fills the page.", group: "From the shop", whole: true, built: true, fields: {
    desk: { t: "switch", label: "Only on computers", tip: "On: phones and tablets get a page that says to open Side B on a computer. Off: Side B opens on them too." },
    title: { t: "area", label: "Heading on phones", max: 80, when: ["desk", true] }, text: { t: "area", label: "Text", max: 240, when: ["desk", true] },
    button: { t: "line", label: "Button", max: 40, tip: "Opens the phone's share menu, so people can send the address to themselves. Leave empty to hide it.", when: ["desk", true] },
    picture: { t: "picture", label: "Picture", tip: "Leave empty to show the studio.", when: ["desk", true] },
  }, make: () => ({ desk: true, title: "Experience Side\u00a0B on desktop", text: "Make beats, record, play guitar and split songs. It's free and runs in your browser.", button: "Send the link", picture: "" }) },
};

/* ---------- a page ---------- */
export const PAGE_FIELDS: Fields = {
  name: { t: "line", label: "Name in this list", max: 60 },
  kind: { t: "pick", label: "What it is", tip: "Projects appear by themselves in a Projects section.", of: [["page", "Page"], ["project", "Project"]] },
  bar: { t: "switch", label: "Menu bar at the top" }, end: { t: "switch", label: "Footer at the bottom" }, buy: { t: "switch", label: "Price bar while scrolling" },
  title: { t: "line", label: "Title in search results and browser tabs", tip: "About 60 characters show.", max: 200 }, text: { t: "area", label: "Description in search results", tip: "About 155 characters show.", max: 400 },
  image: { t: "picture", label: "Picture when the link is shared" }, find: { t: "switch", label: "Let search engines list it" },
  card: { t: "group", label: "In the Projects section", of: { image: { t: "picture", label: "Picture" }, title: { t: "line", label: "Heading", tip: "Leave empty to use the page's name." }, note: { t: "line", label: "Small line" }, text: { t: "area", label: "Text", max: 400 } } },
};
const PAGE_BLANK: PageCard = { name: "New page", kind: "page", title: "", text: "", image: "", find: true, card: { title: "", text: "", image: "", note: "" }, bar: true, end: true, buy: false };
export const SLUG = /^[a-z0-9]([a-z0-9-]{0,58}[a-z0-9])?$/;
/** Addresses the site already uses for something else. */
export const TAKEN = [...FIXED, "account", "admin", "api", "assets", "checkout", "dashboard", "desk", "favicon", "gift", "guitar", "index", "media", "order", "preview", "sign-in", "welcome", "robots", "sitemap", "splitter", "studio", "tuner"];
export const MOST_BLOCKS = 60;

function cleanBlock(v: unknown, seen: Set<string>, names: Set<string>, start?: Block): Block | null {
  const b = (v ?? {}) as Partial<Block>, kind = KINDS[String(b.type)];
  if (!kind || typeof b.id !== "string" || !/^[a-z0-9-]{1,24}$/.test(b.id) || seen.has(b.id)) return null;
  seen.add(b.id);
  const look = clean(LOOK_FIELDS, b.look, LOOK as unknown as Values) as Look;
  if (look.anchor && names.has(look.anchor)) look.anchor = ""; // two places can't share a name
  names.add(look.anchor);
  return { id: b.id, type: b.type!, on: b.on !== false, look, v: clean(kind.fields, b.v, start?.type === b.type ? start!.v : kind.make()) };
}
export function cleanPage(name: string, v: unknown): PageDoc {
  const start = PAGES_START[name], from = (v ?? {}) as Partial<PageDoc>, seen = new Set<string>(), names = new Set<string>();
  const { blocks: _, ...head } = start ?? { ...PAGE_BLANK, blocks: [] };
  const blocks = Array.isArray(from.blocks) ? from.blocks.slice(0, MOST_BLOCKS).flatMap((b) => cleanBlock(b, seen, names, start?.blocks.find((s) => s.id === (b as Block)?.id)) ?? []) : structuredClone(start?.blocks ?? []);
  return { ...(clean(PAGE_FIELDS, from, head as unknown as Values) as PageCard), blocks: name === "side-b" ? start.blocks.map((b) => ({ ...structuredClone(b), v: clean(KINDS.studio.fields, Array.isArray(from.blocks) ? from.blocks[0]?.v : null, KINDS.studio.make()) })) : blocks.filter((b) => !KINDS[b.type].built) };
}

/* ---------- the rest ---------- */
const LINKS = (label: string, all?: true) => rows(label, "link", 14, { label: { t: "line", label: "Words", max: 60 }, to: { t: "link", label: "Opens" }, ...(all && { where: { t: "pick", label: "Show in", of: [["all", "Top bar and menu"], ["menu", "Menu only"]] } as const }) }, "label");
export const SITE_FIELDS: Fields = {
  logo: { t: "picture", label: "Logo", tip: "Shown instead of the name. A light logo on a clear background works best. Leave empty to show the name." },
  icon: { t: "picture", label: "Icon in browser tabs", tip: "A small square." },
  share: { t: "picture", label: "Picture when links are shared", tip: "Used by every page that has none of its own. 1200 by 630 fits everywhere." },
  notice: { t: "group", label: "News line at the very top", of: { on: { t: "switch", label: "Show it", tip: "On every page people read. They can close it, and a new text shows again." }, text: { t: "line", label: "Words", max: 90, when: ["on", true] }, to: { t: "link", label: "Opens", when: ["on", true] } } },
  links: LINKS("Menu", true), signin: { t: "switch", label: "Show the sign in button" }, chat: { t: "switch", label: "Show the chat button", tip: "Bottom right on every shop page. What people write arrives under Chats." },
  player: { t: "switch", label: "The bar at the bottom plays the page", tip: "A thin line fills as people scroll down, and a small record turns." },
  tune: { t: "switch", label: "The record can be played", tip: "A play button on the front page and in the bar at the bottom. The music was written for this site and only starts when someone presses it." },
  search: { t: "switch", label: "Show the search", tip: "In the top bar on computers and in the menu on phones. It looks through your pages, answers and countries." },
  foot: { t: "group", label: "Footer", of: { line: { t: "line", label: "Sentence" }, button: { t: "line", label: "Button", max: 60, tip: "Leave empty to hide it." }, one: LINKS("First list of links"), two: LINKS("Second list of links"), account: { t: "switch", label: "Link to the visitor's account" }, sounds: { t: "switch", label: "Switch for button sounds" }, word: { t: "switch", label: "The shop's name, very large" }, rise: { t: "switch", label: "The large name rises as the page ends", when: ["word", true] }, legal: { t: "area", label: "Legal line", tip: "Says you are independent of Spotify. Keep it." } } },
  lost: { t: "group", label: "When a page doesn't exist", of: { title: { t: "line", label: "Heading" }, link: { t: "line", label: "Link words" } } },
};
const PRICE = { USD: { t: "money", label: "US dollars", currency: "USD", none: true }, EUR: { t: "money", label: "Euros", currency: "EUR", none: true }, GBP: { t: "money", label: "Pounds", currency: "GBP", none: true } } satisfies Fields;
export const SHOP_FIELDS: Fields = {
  brand: { t: "line", label: "Shop name", max: 24 }, legalName: { t: "line", label: "Registered business name", tip: "As it appears on bank statements.", none: true, max: 120 },
  plans: { t: "list", label: "Plans and prices", one: "plan", max: 3, head: "label", fixed: true, of: { id: { t: "kept", label: "" }, months: { t: "kept", label: "" }, label: { t: "line", label: "Name", max: 30 }, adj: { t: "line", label: "Before a noun", tip: "As in: your 12-month plan.", max: 30 }, price: { t: "group", label: "Price", tip: "Buyers can pay in a currency once every plan has a price in it.", of: PRICE } } },
  pricesConfirmed: { t: "switch", label: "These prices are final", tip: "Real payments stay off until this is on." },
  crypto: { t: "switch", label: "Take crypto at checkout", tip: "Buyers can choose Crypto next to Card." },
  defaultPlan: { t: "pick", label: "Plan picked at the start", of: [["monthly", "1 month"], ["quarterly", "3 months"], ["yearly", "12 months"]] },
  tier: { t: "line", label: "Spotify's name for the plan", none: true, max: 60 },
  delivery: { t: "group", label: "Delivery", of: { method: { t: "pick", label: "How it arrives", of: [[null, "Not decided"], ["code", "A code"], ["link", "A link"], ["manual", "Switched on by hand"]] }, promise: { t: "line", label: "How fast, in words", tip: "Such as: Within 2 hours. Shown at checkout, so only what you can keep.", none: true, max: 60 }, promiseHours: { t: "number", label: "How fast, in hours", tip: "Buyers hear from you when an order runs later than this.", min: 1, max: 720, none: true, unit: "hours" } } },
  refundShort: { t: "line", label: "Refund rule, very short", tip: "Up to 24 characters, for phones.", none: true, max: 24 }, refundLine: { t: "line", label: "Refund rule, one sentence", none: true }, earlyEndLine: { t: "line", label: "If Spotify ends the plan early", none: true },
  support: { t: "group", label: "Help", of: { channel: { t: "line", label: "Where buyers write to", tip: "An email address or a chat name, as they will read it.", none: true, max: 120 }, href: { t: "line", label: "Link for it", tip: "mailto:help@example.com, or https:// and an address.", none: true }, replyTime: { t: "line", label: "How fast you answer", tip: "Such as: within a day.", none: true, max: 60 } } },
  links: { t: "group", label: "Policies", tip: "Make a page for each with a Rules and terms section, then link it here.", of: { terms: { t: "line", label: "Terms", none: true }, refunds: { t: "line", label: "Refunds", none: true }, privacy: { t: "line", label: "Privacy", none: true } } },
};
export const COUNTRY_FIELDS: Fields = {
  checked: { t: "line", label: "Prices checked on", tip: "The date shown to visitors, such as 22 December 2026. Change it whenever you check them again.", max: 40 },
  first: { t: "country", label: "Country shown first", tip: "For visitors whose country isn't in the list." },
  india: { t: "number", label: "Spotify's price in India", unit: "INR a month", min: 1, max: 100_000, step: 1 },
  rows: { t: "list", label: "Spotify's one-person price in each country", one: "country", max: 80, head: "name", table: true, of: { code: { t: "line", label: "Two-letter code", max: 2 }, name: { t: "line", label: "Name", max: 40 }, currency: { t: "currency", label: "Currency" }, monthly: { t: "number", label: "Price a month", min: 0.01, max: 10_000_000, step: 0.01 } } },
  rates: { t: "list", label: "What one US dollar is worth", one: "currency", max: 60, head: "currency", table: true, of: { currency: { t: "line", label: "Three-letter code", max: 3 }, rate: { t: "number", label: "For one dollar", min: 0.000001, max: 10_000_000, step: 0.000001 } } },
};
const C = (label: string, tip?: string): Field => ({ t: "colour", label, tip });
export const DESIGN_FIELDS: Fields = {
  colours: { t: "group", label: "Colours", of: { ink: C("Background"), ink2: C("Panels"), paper: C("Text"), muted: C("Quiet text"), signal: C("Act here", "Buttons, links and anything yellow."), yellow: C("Prices, main"), amber: C("Prices, lower"), peach: C("Prices, foot"), lilac: C("At home", "Prices in the visitor's country."), orange: C("Accent"), track: C("Empty bars") } },
  plans: { t: "group", label: "Colour of the order page", of: { monthly: C("1 month"), quarterly: C("3 months"), yearly: C("12 months") } },
  text: { t: "number", label: "Text size", min: 85, max: 125, step: 1, unit: "%", slide: true }, heads: { t: "number", label: "Heading size", min: 70, max: 130, step: 1, unit: "%", slide: true },
  weight: { t: "pick", label: "Heading weight", of: [[200, "Thinner"], [300, "Thin"], [400, "Regular"], [500, "Medium"], [600, "Bold"]] },
  room: { t: "number", label: "Space between sections", min: 50, max: 150, step: 1, unit: "%", slide: true }, motion: { t: "switch", label: "Movement", tip: "Visitors who ask their device for less movement always get less." },
};

const iso = (v: string) => { try { new Intl.NumberFormat("en", { style: "currency", currency: v }); return /^[A-Z]{3}$/.test(v); } catch { return false; } };
/** The saved version of any part, made safe. null when there is no such part. */
export function cleanDoc(id: string, v: unknown): unknown {
  if (id === "site") return clean(SITE_FIELDS, v, SITE_START as unknown as Values);
  if (id === "design") return clean(DESIGN_FIELDS, v, DESIGN_START as unknown as Values);
  if (id === "shop") {
    const s = clean(SHOP_FIELDS, v, SHOP_START as unknown as Values);
    s.brand = s.brand.trim() || SHOP_START.brand;
    const link = (x: string | null) => (x && /^(\/(?!\/)|https:\/\/|mailto:|tel:)\S+$/.test(x) ? x : null);
    s.support.href = link(s.support.href); for (const k of ["terms", "refunds", "privacy"]) s.links[k] = link(s.links[k]);
    return s;
  }
  if (id === "countries") {
    const c = clean(COUNTRY_FIELDS, v, COUNTRIES_START as unknown as Values), seen = new Set<string>();
    c.rates = c.rates.filter((r: Values) => { r.currency = r.currency.toUpperCase(); return iso(r.currency) && r.rate > 0.000001 && r.currency !== "USD" && !seen.has(r.currency) && seen.add(r.currency); });
    c.rows = c.rows.filter((r: Values) => { r.code = r.code.toUpperCase(); return /^[A-Z]{2}$/.test(r.code) && r.name.trim() && r.monthly > 0.01 && iso(r.currency) && !seen.has(r.code) && seen.add(r.code); });
    // Prices at home are what the shop is about, so an emptied list falls back instead of breaking every page.
    if (!seen.has("INR")) c.rates.push(COUNTRIES_START.rates.find((r) => r.currency === "INR"));
    if (!c.rows.length) c.rows = structuredClone(COUNTRIES_START.rows);
    return c;
  }
  if (id === "words") {
    const said = ((v ?? {}) as { said?: unknown }).said, out: Record<string, string> = {};
    if (said && typeof said === "object") for (const [k, t] of Object.entries(said).slice(0, 2000)) if (k.length <= 600 && typeof t === "string" && t.trim() && t !== k) out[k] = t.replace(/[^\P{Cc}\n]/gu, "").slice(0, 1000);
    return { said: out };
  }
  if (id.startsWith("page:") && SLUG.test(id.slice(5))) return cleanPage(id.slice(5), v);
  return null;
}
export const DOCS = ["site", "shop", "countries", "design", "words"];
export const startOf = (id: string): unknown => ({ site: SITE_START, shop: SHOP_START, countries: COUNTRIES_START, design: DESIGN_START, words: { said: {} } } as Docs)[id] ?? PAGES_START[id.slice(5)] ?? null;
/** The same content, whatever order its parts are in. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = Object.keys(a), y = Object.keys(b);
  return x.length === y.length && x.every((k) => same((a as Values)[k], (b as Values)[k]));
}
export { blank, FIXED };
