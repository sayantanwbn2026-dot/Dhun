import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CONFIG, PLAN_IDS } from "@/config";
import { Crate } from "@/components/product/Crate";
import { BuyLink } from "@/components/ui/BuyButton";
import { CountryPick } from "@/components/ui/CountryPick";
import { Odometer, Swap } from "@/components/ui/Odometer";
import { SiteBar } from "@/components/ui/SiteBar";
import { aMonth, percent, usd } from "@/lib/pricing";
import { useShop } from "@/lib/shop";
import { tick } from "@/lib/sound";
import { useLook } from "../look";
import { Pic } from "../Pic";
import { parts, useSay, w } from "../say";
import { content } from "../store";
import type { Values } from "../types";

/** Choose a length, see the price, buy. The colour of the page follows the choice. */
export function Buy({ v, bar, first }: { v: Values; bar: boolean; first: boolean }) {
  const { plan, region, quote: q, setPlan, setRegion } = useShop(), say = useSay(), look = useLook();
  const reduced = useReducedMotion(), flood = content.design.plans[plan];
  const buy = useRef<HTMLDivElement>(null);
  const [past, setPast] = useState(false), [body, setBody] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setBody(document.body);
    const io = new IntersectionObserver(([e]) => setPast(e.intersectionRatio < 0.5), { threshold: [0, 0.5, 1] });
    io.observe(buy.current!);
    return () => io.disconnect();
  }, []);
  return (
    <section className="flood" id={look.anchor || undefined} data-side={v.side} data-bare={!first || undefined} aria-label={w("Choose and order")} style={{ "--ink": flood } as React.CSSProperties}>
      <AnimatePresence initial={false}>
        <motion.div key={plan} className="flood-ink" aria-hidden="true" style={{ background: flood }}
          initial={reduced ? false : { clipPath: "circle(0% at 25% 55%)" }}
          animate={{ clipPath: "circle(140% at 25% 55%)" }}
          exit={{ opacity: 1, transition: { duration: 0.9 } }}
          transition={{ duration: 0.9, ease: [0.3, 0, 0.2, 1] }} />
      </AnimatePresence>
      {first && <SiteBar />}
      {v.art === "sleeves" ? <Crate v={v} plan={plan} onChange={setPlan} /> : v.art === "picture" ? <div className="crate buy-pic"><Pic src={v.pictures[plan] || v.pictures.yearly || v.pictures.quarterly || v.pictures.monthly} alt={v.alt} sizes="(max-width: 1023px) 100vw, 40vw" eager /></div> : <div />}

      <div className="order" id="order">
        <h1 className="head">{parts(v.title, { plan: <span className="order-term">{q.plan.label}</span> })}</h1>
        <Odometer value={usd(q.plan.usd)} className="price order-price" />
        <fieldset className="spines">
          <legend className="sr-only">{w("Length of plan")}</legend>
          {PLAN_IDS.map((id) => {
            const p = CONFIG.plans[id];
            return (
              <label key={id} data-on={id === plan || undefined}>
                <input type="radio" name="length" value={id} checked={id === plan} onChange={() => { tick(1); setPlan(id); }} />
                <span>{p.label}</span>
                <span>{say(v.month, { monthly: usd(aMonth(p.usd, p.months)) })}</span>
                <span>{usd(p.usd)}</span>
              </label>
            );
          })}
        </fieldset>
        {v.save && <p className="order-save">
          {parts(v.save, {
            saving: <b><Swap>{`${q.fmt(q.saved)} (${percent(q.savedPercent)})`}</Swap></b>,
            country: <CountryPick className="order-home" label={w("Your country")} value={region.code} onChange={setRegion} />,
          })}
        </p>}
        <div ref={buy} className="order-buy"><BuyLink plan={plan}>{say(v.button)}</BuyLink></div>
        {v.small && <p className="order-small">{say(v.small)}</p>}
      </div>
      {body && bar && createPortal(
        <AnimatePresence>
          {past && (
            <motion.aside className="now now-product" aria-label={w("Your plan")} initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
              <p className="now-track data">{say(v.month)}</p>
              <BuyLink plan={plan} className="now-go"><span>{w("Get {plan}", { plan: q.plan.label })}</span><span className="data">{usd(q.plan.usd)}</span></BuyLink>
            </motion.aside>
          )}
        </AnimatePresence>, body)}
    </section>
  );
}
