import { useEffect, useRef, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CONFIG, PLAN_IDS, type PlanId } from "@/config";
import { Crate } from "@/components/product/Crate";
import { Insert } from "@/components/product/Insert";
import { Term } from "@/components/product/Term";
import { End } from "@/components/sections/End";
import { SignButton } from "@/account/AccountLink";
import { CountryPick } from "@/components/ui/CountryPick";
import { BuyLink } from "@/components/ui/BuyButton";
import { Odometer, Swap } from "@/components/ui/Odometer";
import { SmoothScroll } from "@/components/ui/SmoothScroll";
import { usd, aMonth, percent } from "@/lib/pricing";
import { useShop } from "@/lib/shop";
import { tick } from "@/lib/sound";

export const Route = createFileRoute("/premium")({
  head: () => ({
    meta: [
      { title: "Spotify Premium for 1, 3 or 12 months | Dhun" },
      { name: "description", content: "What's in it, what isn't, and the day it ends. Independent reseller, not affiliated with Spotify." },
    ],
  }),
  component: Product,
});

const FLOOD: Record<PlanId, string> = { monthly: "#fca272", quarterly: "#fcc457", yearly: "#f2fb56" };

function Product() {
  const { plan, region, quote: q, setPlan, setRegion } = useShop();
  const reduced = useReducedMotion();
  const buy = useRef<HTMLDivElement>(null);
  const [past, setPast] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setPast(e.intersectionRatio < 0.5), { threshold: [0, 0.5, 1] });
    io.observe(buy.current!);
    return () => io.disconnect();
  }, []);

  return (
    <>
      <a className="skip" href="#order">Skip to the order</a>
      <SmoothScroll />
      <main className="product">
        <section className="flood" id="buy" aria-label="Choose and order" style={{ "--ink": FLOOD[plan] } as React.CSSProperties}>
          <AnimatePresence initial={false}>
            <motion.div key={plan} className="flood-ink" aria-hidden="true" style={{ background: FLOOD[plan] }}
              initial={reduced ? false : { clipPath: "circle(0% at 25% 55%)" }}
              animate={{ clipPath: "circle(140% at 25% 55%)" }}
              exit={{ opacity: 1, transition: { duration: 0.9 } }}
              transition={{ duration: 0.9, ease: [0.3, 0, 0.2, 1] }} />
          </AnimatePresence>

          <header className="flood-bar">
            <Link className="flood-logo" to="/" search={(prev) => prev} aria-label={`${CONFIG.brand}, front page`}>{CONFIG.brand}</Link>
            <nav aria-label="Site">
              <Link to="/" hash="how" search={(prev) => prev}>How it works</Link>
              <Link to="/" hash="questions" search={(prev) => prev}>Questions</Link>
              <Link to="/side-b" search={(prev) => prev}>Side B</Link>
            </nav>
            <SignButton />
          </header>

          <Crate plan={plan} onChange={setPlan} />

          <div className="order" id="order">
            <h1 className="head">Spotify Premium, <span className="order-term">{q.plan.label}</span></h1>
            <Odometer value={usd(q.plan.usd)} className="price order-price" />

            <fieldset className="spines">
              <legend className="sr-only">Length of plan</legend>
              {PLAN_IDS.map((id) => {
                const p = CONFIG.plans[id];
                return (
                  <label key={id} data-on={id === plan || undefined}>
                    <input type="radio" name="length" value={id} checked={id === plan} onChange={() => { tick(1); setPlan(id); }} />
                    <span>{p.label}</span>
                    <span>{usd(aMonth(p.usd, p.months))} a month</span>
                    <span>{usd(p.usd)}</span>
                  </label>
                );
              })}
            </fieldset>

            <p className="order-save">
              You save <b><Swap>{`${q.fmt(q.saved)} (${percent(q.savedPercent)})`}</Swap></b> against Spotify's price in{" "}
              <CountryPick className="order-home" label="Your country" value={region.code} onChange={setRegion} />
            </p>

            <div ref={buy} className="order-buy"><BuyLink plan={plan}>Get {q.plan.label} for {usd(q.plan.usd)}</BuyLink></div>
            <p className="order-small">
              We're an independent reseller, not Spotify. Spotify can end plans used outside their country. If yours stops early, we refund the rest.
            </p>
          </div>
        </section>

        <Term plan={q.plan} />
        <Insert plan={q.plan} />
      </main>
      <End away />

      <AnimatePresence>
        {past && (
          <motion.aside className="now now-product" aria-label="Your plan" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
            <p className="now-track data">{usd(q.perMonthUsd)} a month</p>
            <BuyLink plan={plan} className="now-go"><span>Get {q.plan.label}</span><span className="data">{usd(q.plan.usd)}</span></BuyLink>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
