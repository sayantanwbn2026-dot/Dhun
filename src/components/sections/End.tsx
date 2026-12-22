import { Link } from "@tanstack/react-router";
import { CONFIG, SECTIONS } from "@/config";
import { AccountLink } from "@/account/AccountLink";
import { BuyLink } from "@/components/ui/BuyButton";
import { Rules } from "@/components/ui/Frame";
import { usd } from "@/lib/pricing";
import { useShop } from "@/lib/shop";
import { toggleSound, useSound } from "@/lib/sound";

/** On the front page links jump; from other pages they go back to it first. */
export function End({ away = false }: { away?: boolean }) {
  const { quote, plan } = useShop();
  const sound = useSound();
  return (
    <footer id="end" className="frame end" aria-label="End">
      <Rules show="" />
      <div className="cols end-top">
        <p className="title ab">Dhun is Hindi for a tune. Keep yours playing for {usd(quote.perMonthUsd)} a month.</p>
        <nav className="c end-nav" aria-label="Footer">
          {SECTIONS.map((s) => away
            ? <Link key={s.id} to="/" hash={s.id} search={(prev) => prev}>{s.label}</Link>
            : <a key={s.id} href={`#${s.id}`}>{s.label}</a>)}
          {!away && <Link to="/premium" search={(prev) => prev}>What you get</Link>}
          {CONFIG.supportEmail && <a href={`mailto:${CONFIG.supportEmail}`}>{CONFIG.supportEmail}</a>}
          <Link to="/side-b" search={(prev) => prev}>Side B, make a beat</Link>
          <AccountLink />
          <Link to="/privacy">What we keep and why</Link>
          <button type="button" aria-pressed={sound} onClick={toggleSound}>Control sounds {sound ? "on" : "off"}</button>
        </nav>
        <div className="d"><BuyLink plan={plan}>Get {quote.plan.label}</BuyLink></div>
      </div>
      <p className="end-word sunrise" aria-hidden="true">{CONFIG.brand}</p>
      <p className="end-legal">
        {CONFIG.brand} is an independent reseller. It is not affiliated with, endorsed by or sponsored by Spotify AB. Spotify is a trademark of Spotify AB. Other names belong to their owners.
      </p>
    </footer>
  );
}
