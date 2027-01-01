import { ChatAgain, ChatButton } from "@/chat/ChatHost";
import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CONFIG, SHOP } from "@/config";
import { AccountLink, SignButton } from "@/account/AccountLink";
import { Go } from "@/content/Go";
import { useSay, w } from "@/content/say";
import { useContent } from "@/content/store";
import { useCompact } from "@/sideb/media";
import { usd } from "@/lib/pricing";
import { BuyLink } from "./BuyButton";
import { Name } from "./Name";
import { SearchButton } from "./SearchHost";

/** The same links in the same order on every page. */
export function SiteLinks({ all = false }: { all?: boolean }) {
  const { site } = useContent(), say = useSay();
  return <>{site.links.filter((l) => all || l.where === "all").map((l, i) => <Go key={i} to={l.to}>{say(l.label)}</Go>)}</>;
}

// The browser's own way to open and close a dialog, so the button works before the page's code has loaded.
const does = (command: "show-modal" | "close") => ({ command, commandfor: "menu" });

/** Phones and upright tablets: everything the wide top bar holds, one press away. */
function SiteMenu() {
  const { site } = useContent();
  const box = useRef<HTMLDialogElement>(null), compact = useCompact(), plan = CONFIG.plans[SHOP.defaultPlan];
  useEffect(() => { if (!compact) box.current?.close(); }, [compact]);
  return (
    <>
      <button type="button" className="menu-btn" aria-haspopup="dialog" aria-label={w("Menu")} {...does("show-modal")} onClick={() => { if (!box.current?.open) box.current?.showModal(); }}><i /><i /></button>
      <dialog id="menu" className="menu" ref={box} aria-label={w("Menu")} data-lenis-prevent=""
        // Any link closes the menu first, so the page underneath is free to move.
        onClickCapture={(e) => { if ((e.target as Element).closest("a")) box.current?.close(); }}>
        <div className="menu-in">
          <div className="menu-bar">
            <Link className="bar-logo" to="/" search={(prev) => prev} aria-label={w("{brand}, front page", { brand: CONFIG.brand })}><Name /></Link>
            <SearchButton className="menu-find" words before={() => box.current?.close()} />
            <button type="button" className="menu-btn" data-close="" aria-label={w("Close menu")} {...does("close")} onClick={() => box.current?.close()}><i /><i /></button>
          </div>
          <nav className="menu-links" aria-label={w("Site")} style={{ "--links": site.links.length } as React.CSSProperties}><SiteLinks all /></nav>
          <div className="menu-foot">
            <p>{useContent().site.signin && <AccountLink />}<Link to="/privacy">{w("Privacy")}</Link></p>
            <BuyLink plan={plan.id}><span>{w("Get {plan}", { plan: plan.label })}</span><span>{usd(plan.usd)}</span></BuyLink>
          </div>
        </div>
      </dialog>
    </>
  );
}

/** The top right corner of every page: your account, and the menu where there is no room for links. */
export const Corner = () => <div className="corner"><SearchButton className="ch-top find-btn" /><ChatButton />{useContent().site.signin && <SignButton />}<SiteMenu /></div>;

/** The same bar again, on the way back up. Reading has the whole screen; whoever turns round has the menu at once, wherever they are. */
export function BarAgain() {
  const [on, setOn] = useState(false), box = useRef<HTMLElement>(null);
  useEffect(() => {
    let last = scrollY, turn = last, up = false;
    const look = () => {
      const y = Math.max(0, Math.min(scrollY, document.documentElement.scrollHeight - innerHeight)), going = y < last; // an iPhone bounces past both ends
      if (y === last) return;
      if (going !== up) { up = going; turn = last; }
      last = y;
      const own = document.querySelector(".bar, .hero > .corner");
      if (!own || y < 8 || own.getBoundingClientRect().bottom > 0) setOn(false);
      else if (up ? turn - y > 48 : y - turn > 8) setOn(up || !!box.current?.contains(document.activeElement));
    };
    addEventListener("scroll", look, { passive: true });
    return () => removeEventListener("scroll", look);
  }, []);
  useEffect(() => { document.documentElement.toggleAttribute("data-again", on); }, [on]);
  return (
    <header ref={box} className="again" data-on={on || undefined} inert={!on}>
      <Link className="bar-logo" to="/" search={(prev) => prev} aria-label={w("{brand}, front page", { brand: CONFIG.brand })}><Name /></Link>
        <nav className="bar-links" aria-label={w("Site")}><SiteLinks /></nav>
        <div className="corner"><SearchButton className="ch-top find-btn" /><ChatAgain />{useContent().site.signin && <SignButton />}<button type="button" className="menu-btn" aria-haspopup="dialog" aria-label={w("Menu")} onClick={() => (document.getElementById("menu") as HTMLDialogElement | null)?.showModal()}><i /><i /></button></div>
    </header>
  );
}

export function SiteBar({ className = "" }: { className?: string }) {
  return (
    <header className={`bar ${className}`}>
      <Link className="bar-logo" to="/" search={(prev) => prev} aria-label={w("{brand}, front page", { brand: CONFIG.brand })}><Name /></Link>
      <nav className="bar-links" aria-label={w("Site")}><SiteLinks /></nav>
      <Corner />
    </header>
  );
}
