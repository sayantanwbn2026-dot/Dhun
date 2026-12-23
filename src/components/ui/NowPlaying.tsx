import { useEffect, useState } from "react";
import { AnimatePresence, motion, useScroll, useTransform } from "framer-motion";
import { usd } from "@/lib/pricing";
import { useShop } from "@/lib/shop";
import { w } from "@/content/say";
import { BuyLink } from "./BuyButton";
import { Name } from "./Name";

/** Player bar: where you are, how far in, and the plan you have picked. */
export function NowPlaying() {
  const { quote, plan } = useShop();
  const [current, setCurrent] = useState<{ quiet: boolean; label: string } | null>(null);
  const { scrollYProgress } = useScroll();
  const clipPath = useTransform(scrollYProgress, (p) => `inset(0 ${(1 - p) * 100}% 0 0)`);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) setCurrent({ quiet: e.target.matches(".hero, .plans, footer"), label: e.target.getAttribute("aria-label") ?? "" });
      }),
      { rootMargin: "-60% 0px -40% 0px" },
    );
    document.querySelectorAll(".hero, section[aria-label], footer").forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);

  const show = current && !current.quiet;
  return (
    <AnimatePresence>
      {show && (
        <motion.aside className="now" aria-label={w("Your plan")} initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
          <a className="now-brand" href="#top" aria-label={w("Back to top")}><Name /></a>
          <p className="now-track data">{current.label}</p>
          <div className="now-progress" aria-hidden="true"><motion.i style={{ clipPath }} /></div>
          <BuyLink plan={plan} className="now-go"><span>{w("Get {plan}", { plan: quote.plan.label })}</span><span className="data">{usd(quote.plan.usd)}</span></BuyLink>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
