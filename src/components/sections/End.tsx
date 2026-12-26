import { useRef, type CSSProperties } from "react";
import { CONFIG } from "@/config";
import { AccountLink } from "@/account/AccountLink";
import { BuyLink } from "@/components/ui/BuyButton";
import { Rules } from "@/components/ui/Frame";
import { useProgress } from "@/components/ui/useProgress";
import { Go } from "@/content/Go";
import { useSay, w } from "@/content/say";
import { useContent } from "@/content/store";
import type { LinkRow } from "@/content/types";
import { useShop } from "@/lib/shop";
import { toggleSound, useSound } from "@/lib/sound";

/** The bottom of every page. On the page a link points into, it jumps; from others it goes there first. */
export function End() {
  const { plan } = useShop(), { site: { foot } } = useContent(), say = useSay(), sound = useSound(), name = useRef<HTMLDivElement>(null);
  useProgress(name, { mode: "last" });
  const links = (list: LinkRow[]) => list.map((l, i) => <Go key={i} to={l.to}>{say(l.label)}</Go>);
  // Your account comes second in the right-hand list, before the small print.
  const [first, ...rest] = foot.two;
  return (
    <footer id="end" className="frame end" aria-label={w("End")}>
      <Rules show="2" />
      <div className="cols end-in">
        <div className="ab">
          <div className="end-say">
            {foot.line && <p className="title">{say(foot.line)}</p>}
            {foot.button && <BuyLink plan={plan}>{say(foot.button)}</BuyLink>}
          </div>
          {/* The name comes up over the horizon, letter by letter, and is all there where the page ends. */}
          {foot.word && <div ref={name} className="scene end-name" data-rise={foot.rise || undefined}><p className="end-word" aria-hidden="true" style={{ "--long": Math.max(1, CONFIG.brand.length / 4), "--n": CONFIG.brand.length } as CSSProperties}>{[...CONFIG.brand].map((c, i) => <span key={i} className="sunrise" style={{ "--i": i } as CSSProperties}>{c === " " ? "\u00a0" : c}</span>)}</p></div>}
        </div>
        <div className="cd">
        <nav className="end-nav" aria-label={w("Footer")}>
          <div>{links(foot.one)}</div>
          <div>
            {first && links([first])}
            {foot.account && <AccountLink />}
            {links(rest)}
            {CONFIG.supportEmail && <a href={`mailto:${CONFIG.supportEmail}`}>{CONFIG.supportEmail}</a>}
            {foot.sounds && <button type="button" aria-pressed={sound} onClick={toggleSound}>{sound ? w("Control sounds on") : w("Control sounds off")}</button>}
          </div>
        </nav>
        <p className="end-legal">{say(foot.legal)}</p>
        </div>
      </div>
    </footer>
  );
}
