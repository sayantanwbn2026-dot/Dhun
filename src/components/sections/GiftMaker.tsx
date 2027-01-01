import { useEffect, useId, useState } from "react";
import { CONFIG, PLAN_IDS } from "@/config";
import { BuyLink } from "@/components/ui/BuyButton";
import { Frame } from "@/components/ui/Frame";
import { useHeading } from "@/content/look";
import { Rich } from "@/content/rich";
import { useSay, w } from "@/content/say";
import { content } from "@/content/store";
import type { Values } from "@/content/types";
import { giftDraft, keepGift, type GiftDraft } from "@/lib/giftDraft";
import { usd } from "@/lib/pricing";
import { useShop } from "@/lib/shop";
import { tick } from "@/lib/sound";
import { Sleeve } from "@/shop/Side";

/** Write the card, watch it fill in, buy it. After paying, the order page turns it into a link to send. */
export function GiftMaker({ v }: { v: Values }) {
  const H = useHeading(), say = useSay(), id = useId(), { plan, setPlan, quote: q } = useShop(), [g, setG] = useState<GiftDraft>({ to: "", from: "", note: "" });
  // What was typed while a slow phone was still loading the page counts too.
  useEffect(() => {
    const was = giftDraft(), typed = (k: string) => (document.getElementById(id + k) as HTMLInputElement | null)?.value ?? "";
    const n = { to: typed("t") || (was?.to ?? ""), from: typed("f") || (was?.from ?? ""), note: typed("n") || (was?.note ?? "") };
    if (n.to || n.from || n.note) { setG(n); keepGift(n); }
  }, [id]);
  const set = (k: keyof GiftDraft) => (e: { target: { value: string } }) => { const n = { ...g, [k]: e.target.value }; setG(n); keepGift(n); };
  return (
    <Frame label={say(v.title) || w("Make a gift")} rules="2" className="gb giver">
      <div className="cols">
        <div className="ab giver-form">
          <div className="gb-say">{v.title && <H className="head">{say(v.title)}</H>}{v.text && <div className="lead"><Rich text={say(v.text)} /></div>}</div>
          <fieldset className="giver-plans"><legend>{say(v.length)}</legend>{PLAN_IDS.map((p) => <label key={p} data-on={p === plan || undefined}><input type="radio" name="gift-length" checked={p === plan} onChange={() => { tick(1); setPlan(p); }} /><span>{CONFIG.plans[p].label}</span><span>{usd(CONFIG.plans[p].usd)}</span></label>)}</fieldset>
          <div className="giver-two">
            <div className="co-field"><label htmlFor={`${id}t`}>{w("Their name")}</label><input id={`${id}t`} maxLength={40} value={g.to} onChange={set("to")} autoComplete="off" /></div>
            <div className="co-field"><label htmlFor={`${id}f`}>{w("Your name")}</label><input id={`${id}f`} maxLength={40} value={g.from} onChange={set("from")} autoComplete="given-name" /></div>
          </div>
          <div className="co-field co-area"><label htmlFor={`${id}n`}>{w("A note, if you like")}</label><textarea id={`${id}n`} rows={3} maxLength={240} value={g.note} onChange={set("note")} /></div>
          <div className="giver-buy" onClickCapture={() => keepGift(g, true)}><BuyLink plan={plan}><span>{say(v.button)}</span><span>{usd(q.plan.usd)}</span></BuyLink></div>
          {v.small && <p className="quiet">{say(v.small)}</p>}
        </div>
        <div className="cd giver-side">
          <figure className="giver-card" style={{ "--flood": content.design.plans[plan] } as React.CSSProperties} aria-label={w("How the card looks")}>
            <Sleeve plan={plan} strip />
            <div className="giver-words">
              <p className="giver-to" data-empty={!g.to.trim() || undefined}>{g.to.trim() || w("Their name")}</p>
              <p className="giver-note" data-empty={!g.note.trim() || undefined}>{g.note.trim() || w("Your note goes here.")}</p>
              <p className="giver-from"><span>{g.from.trim() ? w("From {name}", { name: g.from.trim() }) : w("From you")}</span><span>{w("Spotify Premium, {plan}", { plan: q.plan.label })}</span></p>
            </div>
          </figure>
        </div>
      </div>
    </Frame>
  );
}
