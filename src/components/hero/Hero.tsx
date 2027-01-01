import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useReducedMotion } from "framer-motion";
import { CONFIG, PLAN_IDS, SHOP } from "@/config";
import { Pic } from "@/content/Pic";
import { useSay, w } from "@/content/say";
import type { Values } from "@/content/types";
import { Name } from "@/components/ui/Name";
import { usd } from "@/lib/pricing";
import { Corner, SiteLinks } from "@/components/ui/SiteBar";
import { BuyLink } from "@/components/ui/BuyButton";
import { TuneButton } from "@/components/ui/Tune";
import ColorField from "./ColorField";
import { Record } from "./Record";

/** One record, one line, three prices. Each price is a way straight into the checkout. */
export default function Hero({ v }: { v: Values }) {
  const say = useSay(), thin = say(v.thin), word = say(v.word);
  const reduced = !!useReducedMotion();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <header className="hero" id="top" style={{ "--long": Math.max(1, word.length / 6) } as React.CSSProperties}>
      {mounted && v.glow && <ColorField reduced={reduced} />}
      <div className="grid-layer" aria-hidden="true">
        {[1, 2, 3].map((n) => <i key={n} className={`vline v${n}`} />)}
        {[1, 2, 3].map((n) => <b key={n} className={`node n${n}`} />)}
      </div>

      <Link className="logo" to="/" hash="top" aria-label={w("{brand}, top of page", { brand: CONFIG.brand })}><Name /></Link>
      <nav className="bar-links" aria-label={w("Site")}>
        <SiteLinks />
      </nav>
      <Corner />

      <div className="record-slot">{v.art === "picture" && v.picture ? <Pic className="hero-pic" src={v.picture} alt={v.alt} eager sizes="(max-width: 1023px) 100vw, 60vw" /> : v.art === "record" && <Record reduced={reduced} live={mounted} />}</div>

      {v.art === "record" && <TuneButton className="tune-btn" />}

      <h1 className="headline">
        <span className="sr-only">{say(v.spoken)}</span>
        <span className="less" aria-hidden="true" key={thin}>{thin}</span>
        <span className="pricey" aria-hidden="true" key={word}>
          {word.split("").map((ch, i) => (
            <span
              key={i}
              className="pricey-ch"
              style={{
                "--i": i,
                backgroundSize: `${word.length * 100}% 100%`,
                backgroundPosition: `${(i / Math.max(1, word.length - 1)) * 100}% 0%`,
              } as React.CSSProperties}
            >
              {ch}
            </span>
          ))}
        </span>
      </h1>

      <div className="service">
        <p className="service-line">{say(v.line)}</p>
        <p className="reseller">{say(v.small)}</p>
      </div>

      <nav className="plans-mini" aria-label={w("Buy a plan")}>
        {v.prices && PLAN_IDS.map((id) => (
          <BuyLink key={id} plan={id} className="plan-row">
            <span>{CONFIG.plans[id].label}</span>
            <span className="num">{usd(CONFIG.plans[id].usd)}</span>
          </BuyLink>
        ))}
        <BuyLink plan={SHOP.defaultPlan}>{say(v.button, { plan: CONFIG.plans[SHOP.defaultPlan].label, price: usd(CONFIG.plans[SHOP.defaultPlan].usd) })}</BuyLink>
      </nav>
    </header>
  );
}
