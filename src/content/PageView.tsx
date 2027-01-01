import type { ComponentType } from "react";
import Hero from "@/components/hero/Hero";
import { Insert } from "@/components/product/Insert";
import { Term } from "@/components/product/Term";
import { Cut } from "@/components/scenes/Cut";
import { Drop } from "@/components/scenes/Drop";
import { Flip } from "@/components/scenes/Flip";
import { Letter } from "@/components/scenes/Letter";
import { Years } from "@/components/scenes/Years";
import { Lit } from "@/components/scenes/Lit";
import { World } from "@/components/scenes/World";
import { Receipt } from "@/components/scenes/Receipt";
import { Board } from "@/components/sections/Board";
import { GiftMaker } from "@/components/sections/GiftMaker";
import { Crossfade } from "@/components/sections/Crossfade";
import { End } from "@/components/sections/End";
import { Grooves } from "@/components/sections/Grooves";
import { Plans } from "@/components/sections/Plans";
import { Questions } from "@/components/sections/Questions";
import { Answers, Fit, Promises, Reviews } from "@/components/sections/Essentials";
import { Refunds } from "@/components/sections/Refunds";
import { Steps } from "@/components/sections/Steps";
import { NowPlaying } from "@/components/ui/NowPlaying";
import { SiteBar } from "@/components/ui/SiteBar";
import { SmoothScroll } from "@/components/ui/SmoothScroll";
import { Buy } from "./blocks/Buy";
import { Clauses } from "./blocks/Clauses";
import { Action, Cards, Cover, Details, Facts, Gallery, Gap, Line, Numbered, Pages, Picture, Split, Text } from "./blocks/General";
import { Contact, Lookup } from "@/shop/Forms";
import { Looks } from "./look";
import { w } from "./say";
import { useContent } from "./store";
import type { Block, PageDoc, Values } from "./types";

const VIEWS: Record<string, ComponentType<{ v: Values }>> = {
  plans: Plans, steps: Steps, grooves: Grooves, refunds: Refunds, compare: Crossfade, questions: Questions, term: Term, insert: Insert, clauses: Clauses, lookup: Lookup, contact: Contact,
  board: Board, gift: GiftMaker, promises: Promises, reviews: Reviews, fit: Fit, answers: Answers,
  drop: Drop, flip: Flip, years: Years, receipt: Receipt, cut: Cut, letter: Letter, lit: Lit, world: World,
  cover: Cover, text: Text, picture: Picture, split: Split, gallery: Gallery, cards: Cards, pages: Pages, facts: Facts, details: Details, line: Line, numbered: Numbered, action: Action, gap: Gap,
};

/** Draws a page from its list of blocks. Every page made of blocks goes through here. */
export function PageView({ page: p }: { page: PageDoc }) {
  useContent();
  const blocks = p.blocks.filter((b) => b.on), hero = blocks[0]?.type === "hero" ? blocks[0] : null, rest = hero ? blocks.slice(1) : blocks, buys = blocks.some((b) => b.type === "buy"), plans = blocks.some((b) => b.look.anchor === "plans");
  const draw = (b: Block, i: number) => {
    if (b.type === "hero") return <Hero v={b.v} />;
    if (b.type === "buy") return <Buy v={b.v} bar={p.buy} first={i === 0 && !hero && p.bar} />;
    const View = VIEWS[b.type];
    return View ? <View v={b.v} /> : null;
  };
  return (
    <>
      <a className="skip" href={plans ? "#plans" : buys ? "#order" : "#main"}>{plans ? w("Skip to plans and pricing") : buys ? w("Skip to the order") : w("Skip to the page")}</a>
      <SmoothScroll />
      {hero ? <Looks b={hero}><Hero v={hero.v} /></Looks> : p.bar && blocks[0]?.type !== "buy" && <SiteBar />}
      <main id="main">{rest.map((b, i) => <Looks key={b.id} b={b} top={!i && !hero}>{draw(b, i)}</Looks>)}</main>
      {p.end && <End />}
      {p.buy && !buys && <NowPlaying />}
    </>
  );
}
