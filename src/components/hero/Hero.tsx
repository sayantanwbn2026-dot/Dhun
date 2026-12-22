import { Suspense, lazy, useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useReducedMotion } from "framer-motion";
import { CONFIG, PLAN_IDS, SECTIONS, SHOP } from "@/config";
import { usd } from "@/lib/pricing";
import { usePlaced } from "@/shop/ui";
import { useCompact } from "@/sideb/media";
import { SignButton } from "@/account/AccountLink";
import { BuyLink } from "@/components/ui/BuyButton";
import ColorField from "./ColorField";

// three.js is the heaviest thing on the page, so it loads after first paint.
const RecordScene = lazy(() => import("./RecordScene"));

/** One record, one line, three prices. Each price is a way straight into the checkout. */
export default function Hero({ still = false, words }: { still?: boolean; words?: [string, string] }) {
  const placed = usePlaced(), [thin, word] = words ?? (placed ? ["order", "Placed"] : ["less", "Pricey"]);
  const compact = useCompact();
  const reduced = !!useReducedMotion();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <header className="hero" id="top">
      {mounted && <ColorField reduced={reduced} />}
      <div className="grid-layer" aria-hidden="true">
        {[1, 2, 3].map((n) => <i key={n} className={`vline v${n}`} />)}
        {[1, 2, 3].map((n) => <b key={n} className={`node n${n}`} />)}
      </div>

      <Link className="logo" to="/" hash="top" aria-label={`${CONFIG.brand}, top of page`}>{CONFIG.brand}</Link>
      <nav className="nav" aria-label="Site">
        {SECTIONS.filter((s) => s.id !== "plans").map((s) => <a key={s.id} href={`${still ? "/" : ""}#${s.id}`}>{s.label}</a>)}
        <Link to="/side-b" search={(prev) => prev}>Side B</Link>
      </nav>
      <SignButton />

      <div className="record-slot">{mounted && !(still && compact) && <Suspense fallback={null}><RecordScene reduced={reduced} /></Suspense>}</div>

      <h1 className="headline">
        <span className="sr-only">Less pricey Spotify Premium, from India</span>
        <span className="less" aria-hidden="true" key={thin}>{thin}</span>
        <span className="pricey" aria-hidden="true" key={word}>
          {word.split("").map((ch, i) => (
            <span
              key={i}
              className="pricey-ch"
              style={{
                "--i": i,
                backgroundSize: `${word.length * 100}% 100%`,
                backgroundPosition: `${(i / (word.length - 1)) * 100}% 0%`,
              } as React.CSSProperties}
            >
              {ch}
            </span>
          ))}
        </span>
      </h1>

      <div className="service">
        <p className="service-line">Spotify Premium at India's price, wherever you live.</p>
        <p className="reseller">Independent reseller. Not affiliated with Spotify.</p>
      </div>

      <nav className="plans-mini" aria-label="Buy a plan">
        {PLAN_IDS.map((id) => (
          <BuyLink key={id} plan={id} className="plan-row">
            <span>{CONFIG.plans[id].label}</span>
            <span className="num">{usd(CONFIG.plans[id].usd)}</span>
          </BuyLink>
        ))}
        <BuyLink plan={SHOP.defaultPlan}>Get {CONFIG.plans[SHOP.defaultPlan].label}</BuyLink>
      </nav>
    </header>
  );
}
