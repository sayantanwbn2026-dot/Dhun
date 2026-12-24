import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { usd } from "@/lib/pricing";
import { useShop } from "@/lib/shop";
import { w } from "@/content/say";
import { BuyLink } from "./BuyButton";
import { Name } from "./Name";

/** The plan you have picked and the way to buy it, wherever the page has no other button for that in view. */
export function BuyBar({ show }: { show: boolean }) {
  const { quote, plan } = useShop();
  return (
    <AnimatePresence>
      {show && (
        <motion.aside className="now" aria-label={w("Your plan")} initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
          <a className="now-brand" href="#top" aria-label={w("Back to top")}><Name /></a>
          <p className="now-track"><span>{w("Spotify Premium, {plan}", { plan: quote.plan.label })}</span><span className="now-month">{w("{price} a month", { price: usd(quote.perMonthUsd) })}</span></p>
          <BuyLink plan={plan} className="now-go"><span>{w("Get {plan}", { plan: quote.plan.label })}</span><span>{usd(quote.plan.usd)}</span></BuyLink>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

/** Watches the page: the opening, the plans and the footer have their own buttons, so the bar steps aside there. */
export function NowPlaying() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) setShow(!e.target.matches(".hero, .plans, footer")); }),
      { rootMargin: "-60% 0px -40% 0px" },
    );
    document.querySelectorAll(".hero, section[aria-label], footer").forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);
  return <BuyBar show={show} />;
}
