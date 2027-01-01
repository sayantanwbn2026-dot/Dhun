import type { PlanId, Shop } from "@/config";
import type { COUNTRY_START } from "@/lib/pricing";

/** Where a link goes: "/page", "/#section", "https://…", "mailto:…" or "tel:…". */
export type To = string;
/** Only the links at the top say where they show. */
export type LinkRow = { label: string; to: To; where?: "all" | "menu" };

export type SiteDoc = {
  logo: string; icon: string; share: string;
  /** One line above everything, for news. */ notice: { on: boolean; text: string; to: To };
  links: LinkRow[];
  signin: boolean; chat: boolean; /** The buying bar shows how far down the page you are. */ player: boolean; /** The record can be played. */ tune: boolean; /** One search over pages, prices and answers. */ search: boolean;
  foot: { line: string; button: string; one: LinkRow[]; two: LinkRow[]; account: boolean; sounds: boolean; word: boolean; rise: boolean; legal: string };
  lost: { title: string; link: string };
};
export type ShopDoc = Omit<Shop, "mode" | "provider" | "cryptoProvider" | "accounts" | "renews" | "defaultCurrency">;
export type CountriesDoc = typeof COUNTRY_START;
export type DesignDoc = {
  colours: Record<"ink" | "ink2" | "paper" | "signal" | "yellow" | "amber" | "peach" | "orange" | "lilac" | "muted" | "track", string>;
  plans: Record<PlanId, string>;
  text: number; heads: number; weight: number; room: number; motion: boolean;
};
/** The rest of the words on the site, by what they said originally. Only the changed ones are kept. */
export type WordsDoc = { said: Record<string, string> };

export type Look = {
  back: "none" | "soft" | "yellow" | "peach" | "lilac" | "paper" | "picture"; picture: string;
  above: Room; below: Room;
  lines: "own" | "none" | "middle" | "all"; dots: "own" | "on" | "off";
  show: "all" | "phone" | "wide";
  anchor: string;
};
export type Room = "own" | "none" | "small" | "large";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Values = Record<string, any>;
export type Block = { id: string; type: string; on: boolean; look: Look; v: Values };
export type PageDoc = {
  name: string; kind: "page" | "project";
  title: string; text: string; image: string; find: boolean;
  card: { title: string; text: string; image: string; note: string };
  bar: boolean; end: boolean; buy: boolean;
  blocks: Block[];
};
export type Docs = Record<string, unknown>;
/** What a list of pages needs to know about one, without its blocks. */
export type PageCard = Omit<PageDoc, "blocks">;
