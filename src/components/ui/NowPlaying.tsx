import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { usd } from "@/lib/pricing";
import { useShop } from "@/lib/shop";
import { w } from "@/content/say";
import { useContent } from "@/content/store";
import { BuyLink } from "./BuyButton";
import { Name } from "./Name";
import { PlanSheet } from "./PlanSheet";
import { TuneButton } from "./Tune";

/** The plan you have picked and the way to buy it, wherever the page has no other button for that in view. */
export function BuyBar({ show }: { show: boolean }) {
  const { quote, plan } = useShop(), { site: { player, tune } } = useContent(), bar = useRef<HTMLElement>(null), [pick, setPick] = useState(false);
  // It plays the page: the line is full where the bar steps aside for the footer, and the record turns as far as you scroll.
  useEffect(() => {
    if (!show || !player) return;
    let raf = 0, far = 1;
    const draw = () => { raf = 0; bar.current?.style.setProperty("--at", Math.min(1, scrollY / far).toFixed(4)); bar.current?.style.setProperty("--turn", `${Math.round(scrollY * 0.36) % 360}deg`); };
    const ask = () => { raf ||= requestAnimationFrame(draw); };
    const size = new ResizeObserver(() => { const end = document.querySelector("footer"); far = Math.max(1, end ? scrollY + end.getBoundingClientRect().top - innerHeight * 0.6 : document.documentElement.scrollHeight - innerHeight); ask(); });
    size.observe(document.body);
    addEventListener("scroll", ask, { passive: true });
    return () => { cancelAnimationFrame(raf); size.disconnect(); removeEventListener("scroll", ask); };
  }, [show, player]);
  return (
    <>
    <AnimatePresence>
      {show && (
        <motion.aside ref={bar} className="now" data-plays={player || undefined} aria-label={w("Your plan")} initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
          <a className="now-brand" href="#top"><Name /><span className="sr-only">. {w("Back to top")}</span></a>
          {player && <TuneButton className="now-play"><i className="now-disc" data-plan={plan} /></TuneButton>}{player && !tune && <i className="now-play now-disc" data-plan={plan} aria-hidden="true" />}
          <button type="button" className="now-track" aria-haspopup="dialog" onClick={() => setPick(true)}>
            <span className="now-what">{w("Spotify Premium, {plan}", { plan: quote.plan.label })}</span><span className="now-short">{quote.plan.label}</span><span className="now-month">{w("{price} a month", { price: usd(quote.perMonthUsd) })}</span><span className="sr-only">. {w("Change your plan")}</span>
          </button>
          <BuyLink plan={plan} className="now-go"><span>{w("Get {plan}", { plan: quote.plan.label })}</span><span>{usd(quote.plan.usd)}</span></BuyLink>
        </motion.aside>
      )}
    </AnimatePresence>
    {pick && <PlanSheet onClose={() => setPick(false)} />}
    </>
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
