import { useSyncExternalStore } from "react";
import { setShop } from "@/config";
import { setCountries } from "@/lib/pricing";
import { COUNTRIES_START, DESIGN_START, PAGES_START, SHOP_START, SITE_START, WORDS_START } from "./defaults";
import type { DesignDoc, Docs, PageCard, PageDoc, ShopDoc, CountriesDoc, SiteDoc, WordsDoc } from "./types";

/*
  What the site says right now. The server fills it from the database, hands the
  parts that were changed to the browser with the page, and both draw from here.
  Everyone sees the same content, so one copy per process is right. A draft only
  ever gets here inside the preview in /admin, in that browser.
*/
export const content = {
  site: SITE_START as SiteDoc, design: DESIGN_START as DesignDoc, words: WORDS_START as WordsDoc,
  pages: { ...PAGES_START } as Record<string, PageDoc>,
  /** Pages the owner made, without their blocks. A page's blocks come with the page itself. */
  cards: {} as Record<string, PageCard>,
  /** The site's own address, for pictures in shared links. */
  origin: "",
  /** Whether the server has read what is live. Until then it draws from these files. */
  sure: false,
};
let version = 0;
const subs = new Set<() => void>();
const changed = () => { version++; subs.forEach((f) => f()); };

/** Each id replaces its part. `null` puts the starting version back. Parts must be clean already (schema.ts). */
export function put(docs: Docs, cards?: Record<string, PageCard>) {
  for (const [id, d] of Object.entries(docs)) {
    if (id === "site") content.site = (d as SiteDoc) ?? SITE_START;
    else if (id === "design") content.design = (d as DesignDoc) ?? DESIGN_START;
    else if (id === "words") content.words = (d as WordsDoc) ?? WORDS_START;
    else if (id === "shop") setShop(structuredClone((d as ShopDoc) ?? SHOP_START));
    else if (id === "countries") setCountries(structuredClone((d as CountriesDoc) ?? COUNTRIES_START));
    else if (id.startsWith("page:")) {
      const name = id.slice(5), start = PAGES_START[name];
      if (d) content.pages[name] = d as PageDoc; else if (start) content.pages[name] = start; else delete content.pages[name];
    }
  }
  if (cards) content.cards = cards;
  changed();
}
const sub = (f: () => void) => { subs.add(f); return () => void subs.delete(f); };
/** Draws again when the content changes, which only happens in the preview. */
export const useContent = () => { useSyncExternalStore(sub, () => version, () => version); return content; };
/** Everything there is to know about a page before opening it. */
export const cardOf = (name: string): PageCard | undefined => content.pages[name] ?? content.cards[name];
export const pathOf = (name: string) => (name === "home" ? "/" : `/${name}`);

/* ---------- from the server to the browser ---------- */
type Sent = { docs: Docs; cards: Record<string, PageCard>; origin: string };
/** What the server has that these files don't. Kept as text, so it can't be changed by whoever draws with it. */
let sent = "";
export const take = (s: Sent) => { sent = JSON.stringify(s); content.origin = s.origin; put(s.docs, s.cards); };
export const dehydrate = () => ({ content: sent });
export const hydrate = (d: { content: string }) => { if (d.content) { const s = JSON.parse(d.content) as Sent; content.origin = s.origin; put(s.docs, s.cards); } };
