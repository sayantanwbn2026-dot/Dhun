import { Fragment, type CSSProperties, type ReactNode } from "react";
import { PLAN_IDS, SHOP, type PlanId } from "@/config";
import { BuyLink } from "@/components/ui/BuyButton";
import { Frame } from "@/components/ui/Frame";
import { useShop } from "@/lib/shop";
import { Go } from "../Go";
import { Pic } from "../Pic";
import { Rich, inline } from "../rich";
import { useHeading, useSubheading } from "../look";
import { useSay } from "../say";
import { cardOf, content, pathOf } from "../store";
import type { Values } from "../types";

/*
  The blocks any page can be built from. They all sit on the site's four
  columns: a heading starts on the margin, what it introduces starts after the
  middle rule, and nothing invents a place of its own.
*/
type Say = ReturnType<typeof useSay>;
type Button = { label: string; to: string; style: "solid" | "line" | "link" };
export function Buttons({ list, say }: { list: Button[]; say: Say }) {
  if (!list.some((b) => b.label && b.to)) return null;
  return <p className="gb-btns">{list.map((b, i) => {
    const cls = { solid: "btn", line: "btn btn-line", link: "link" }[b.style], plan = /^\/checkout(?:\?plan=(\w+))?$/.exec(b.to);
    if (!b.label || !b.to) return null;
    return plan ? <Buy key={i} plan={plan[1]} className={cls}>{say(b.label)}</Buy> : <Go key={i} className={cls} to={b.to}>{say(b.label)}</Go>;
  })}</p>;
}
/** Straight to paying: for a set plan, or for whichever one the visitor has picked. */
function Buy({ plan, className, children }: { plan?: string; className: string; children: ReactNode }) {
  const { plan: picked } = useShop();
  return <BuyLink plan={PLAN_IDS.includes(plan as PlanId) ? (plan as PlanId) : picked ?? SHOP.defaultPlan} className={className}>{children}</BuyLink>;
}
const lines = (t: string) => t.split("\n").map((l, i) => <Fragment key={i}>{i > 0 && <br />}{inline(l)}</Fragment>);
const ratio = (r: string) => ({ "--ratio": r === "own" ? undefined : r.replace(":", " / ") }) as CSSProperties;
function Head({ v, say }: { v: Values; say: Say }) {
  const H = useHeading();
  return v.title || v.text ? <div className="cols gb-top">{v.title && <H className="head ab">{lines(say(v.title))}</H>}{v.text && <div className={v.title ? "cd lead" : "ab lead"}><Rich text={say(v.text)} /></div>}</div> : null;
}

export function Cover({ v }: { v: Values }) {
  const say = useSay();
  return (
    <Frame label={say(v.title) || "Opening"} rules="" className={`gb gb-cover is-${v.layout}`}>
      <div className="gb-cover-in" data-tall={v.tall || undefined}>
        {v.layout !== "words" && v.picture && <div className="gb-cover-pic"><Pic src={v.picture} alt={v.alt} eager sizes={v.layout === "beside" ? "(max-width: 767px) 100vw, 50vw" : "100vw"} /></div>}
        <div className="gb-cover-say">
          {v.note && <p className="data quiet">{say(v.note)}</p>}
          <h1 className="head" data-size={v.size}>{lines(say(v.title))}</h1>
          {v.text && <div className="lead"><Rich text={say(v.text)} /></div>}
          <Buttons list={v.buttons} say={say} />
        </div>
      </div>
    </Frame>
  );
}
export function Text({ v }: { v: Values }) {
  const H = useHeading(), say = useSay(), body = <><div className="gb-rich" data-size={v.size}><Rich text={say(v.text)} /></div><Buttons list={v.buttons} say={say} /></>;
  return (
    <Frame label={say(v.title) || "Text"} rules={v.layout === "halves" ? "2" : ""} className={`gb gb-text is-${v.layout}`}>
      {v.layout === "halves" ? <div className="cols">{v.title && <H className="head ab">{lines(say(v.title))}</H>}<div className="cd">{body}</div></div>
        : <div className="gb-one">{v.title && <H className="head">{lines(say(v.title))}</H>}{body}</div>}
    </Frame>
  );
}
export function Picture({ v }: { v: Values }) {
  const say = useSay();
  if (!v.picture) return null;
  return (
    <Frame label={v.alt || "Picture"} rules="" className={`gb gb-pic is-${v.width}`}>
      <figure style={ratio(v.ratio)} data-cut={v.ratio !== "own" || undefined}><Pic src={v.picture} alt={v.alt} />{v.caption && <figcaption className="data quiet">{say(v.caption)}</figcaption>}</figure>
    </Frame>
  );
}
export function Split({ v }: { v: Values }) {
  const H = useHeading(), say = useSay();
  return (
    <Frame label={say(v.title) || "Picture and text"} rules="" className="gb gb-split">
      <div className="gb-split-in" data-side={v.side} data-edge={v.edge || undefined} data-top={v.align === "top" || undefined}>
        <div className="gb-split-pic" style={ratio(v.ratio)} data-cut={v.ratio !== "own" || undefined}><Pic src={v.picture} alt={v.alt} sizes="(max-width: 767px) 100vw, 50vw" /></div>
        <div className="gb-split-say">{v.title && <H className="head" data-size="small">{lines(say(v.title))}</H>}<div className="gb-rich"><Rich text={say(v.text)} /></div><Buttons list={v.buttons} say={say} /></div>
      </div>
    </Frame>
  );
}
export function Gallery({ v }: { v: Values }) {
  const say = useSay(), items = (v.items as { picture: string; alt: string; caption: string }[]).filter((i) => i.picture);
  if (!items.length && !v.title) return null;
  return (
    <Frame label={say(v.title) || "Pictures"} rules="" className="gb gb-gallery">
      <Head v={v} say={say} />
      <ul className="gb-grid" data-tight={v.tight || undefined} style={{ "--n": v.columns, ...ratio(v.ratio) } as CSSProperties}>
        {items.map((it, i) => <li key={i} data-cut={v.ratio !== "own" || undefined}><Pic src={it.picture} alt={it.alt} sizes={`(max-width: 767px) 100vw, ${Math.round(100 / v.columns)}vw`} />{it.caption && <p className="data quiet">{say(it.caption)}</p>}</li>)}
      </ul>
    </Frame>
  );
}
type Card = { picture: string; alt?: string; title: string; text: string; note?: string; label?: string; to: string };
/** The whole card is the link when it has somewhere to go. */
const Cards_ = ({ items, columns, r, say }: { items: Card[]; columns: number; r: string; say: Say }) => { const S = useSubheading(); return (
  <ul className="gb-grid gb-cards" style={{ "--n": columns, ...ratio(r) } as CSSProperties}>
    {items.map((c, i) => <li key={i} data-cut={r !== "own" || undefined}>
      {c.picture && <Pic src={c.picture} alt={c.alt ?? ""} sizes={`(max-width: 767px) 100vw, ${Math.round(100 / columns)}vw`} />}
      <S className="title">{c.to && !c.label ? <Go to={c.to}>{say(c.title)}</Go> : say(c.title)}</S>
      {c.note && <p className="data quiet">{say(c.note)}</p>}
      {c.text && <p>{inline(say(c.text))}</p>}
      {c.to && c.label && <p><Go className="link" to={c.to}>{say(c.label)}</Go></p>}
    </li>)}
  </ul>
); };
export function Cards({ v }: { v: Values }) {
  const H = useHeading(), S = useSubheading(), say = useSay();
  if (!v.lined) return <Frame label={say(v.title) || "Cards"} rules="" className="gb"><Head v={v} say={say} /><Cards_ items={v.items} columns={v.columns} r={v.ratio} say={say} /></Frame>;
  return (
    <Frame label={say(v.title) || "Cards"} rules="2" className="gb">
      <div className="cols">
        {(v.title || v.text) && <div className="ab gb-say">{v.title && <H className="head">{lines(say(v.title))}</H>}{v.text && <div className="lead"><Rich text={say(v.text)} /></div>}</div>}
        <ul className="cd gb-rows" style={ratio(v.ratio)}>
          {v.items.map((c: Card, i: number) => <li key={i} data-cut={v.ratio !== "own" || undefined} data-go={(c.to && !c.label) || undefined}>
            {c.picture && <Pic src={c.picture} alt={c.alt ?? ""} sizes="8rem" />}
            <div>
              <S className="title">{c.to && !c.label ? <Go to={c.to}>{say(c.title)}</Go> : say(c.title)}</S>
              {c.text && <p>{inline(say(c.text))}</p>}
              {c.to && c.label && <p><Go className="link" to={c.to}>{say(c.label)}</Go></p>}
            </div>
          </li>)}
        </ul>
      </div>
    </Frame>
  );
}
/** Every page the owner marked as a project, or just the ones they picked, in their order. */
export function Pages({ v }: { v: Values }) {
  const say = useSay();
  const names: string[] = v.which === "picked" ? v.items.map((i: { page: string }) => i.page) : [...new Set([...Object.keys(content.cards), ...Object.keys(content.pages)])].filter((n) => cardOf(n)?.kind === "project");
  const items = names.flatMap((n): Card[] => { const p = cardOf(n); return p ? [{ picture: p.card.image, alt: "", title: p.card.title || p.name, text: p.card.text, note: p.card.note, to: pathOf(n) }] : []; });
  return <Frame label={say(v.title) || "Pages"} rules="" className="gb"><Head v={v} say={say} />{items.length > 0 && <Cards_ items={items} columns={v.columns} r={v.ratio} say={say} />}</Frame>;
}
export function Facts({ v }: { v: Values }) {
  const say = useSay();
  return (
    <Frame label={say(v.title) || "Figures"} rules="" className="gb">
      <Head v={v} say={say} />
      <dl className="gb-facts" style={{ "--n": Math.min(4, Math.max(1, v.items.length)) } as CSSProperties}>{v.items.map((f: { figure: string; label: string }, i: number) => <div key={i}><dt>{say(f.label)}</dt><dd>{say(f.figure)}</dd></div>)}</dl>
    </Frame>
  );
}
export function Details({ v }: { v: Values }) {
  const H = useHeading(), say = useSay();
  return (
    <Frame label={say(v.title) || "Details"} rules="2" className="gb">
      <div className="cols">{v.title && <H className="head ab">{lines(say(v.title))}</H>}
        <dl className="cd gb-details">{v.items.map((d: { label: string; text: string }, i: number) => <div key={i}><dt>{say(d.label)}</dt><dd>{inline(say(d.text))}</dd></div>)}</dl></div>
    </Frame>
  );
}
export function Line({ v }: { v: Values }) {
  const say = useSay();
  return <Frame label="Statement" rules="" className={`gb gb-line is-${v.align}`}><blockquote><p className="head">{lines(say(v.text))}</p>{v.by && <footer className="lead">{say(v.by)}</footer>}</blockquote></Frame>;
}
export function Numbered({ v }: { v: Values }) {
  const H = useHeading(), S = useSubheading(), say = useSay();
  return (
    <Frame label={say(v.title) || "Steps"} rules="2" className="gb">
      <div className="cols">{v.title && <H className="head ab">{lines(say(v.title))}</H>}
        <ol className="cd gb-num" data-plain={!v.numbers || undefined}>{v.items.map((s: { title: string; text: string }, i: number) => <li key={i}>{v.numbers && <span aria-hidden="true">{i + 1}</span>}<div><S className="title">{say(s.title)}</S>{s.text && <p>{inline(say(s.text))}</p>}</div></li>)}</ol></div>
    </Frame>
  );
}
export function Action({ v }: { v: Values }) {
  const H = useHeading(), say = useSay();
  return (
    <Frame label={say(v.title) || "Next"} rules={v.align === "middle" ? "" : "2"} className={`gb gb-action is-${v.align}`}>
      {v.align === "middle" ? <div className="gb-action-in"><H className="head">{lines(say(v.title))}</H>{v.text && <div className="lead"><Rich text={say(v.text)} /></div>}<Buttons list={v.buttons} say={say} /></div>
        : <div className="cols"><H className="head ab">{lines(say(v.title))}</H><div className="cd gb-act">{v.text && <div className="lead"><Rich text={say(v.text)} /></div>}<Buttons list={v.buttons} say={say} /></div></div>}
    </Frame>
  );
}
export const Gap = ({ v }: { v: Values }) => <div className="gb-gap" data-size={v.size} aria-hidden="true">{v.line && <i />}</div>;
