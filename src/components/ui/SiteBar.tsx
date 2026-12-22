import { useEffect, useRef } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { CONFIG, SECTIONS, SHOP } from "@/config";
import { AccountLink, SignButton } from "@/account/AccountLink";
import { useCompact } from "@/sideb/media";
import { usd } from "@/lib/pricing";
import { BuyLink } from "./BuyButton";

/** The same links in the same order on every page. On the front page the first ones jump. */
export function SiteLinks({ all = false }: { all?: boolean }) {
  const home = useLocation({ select: (l) => l.pathname === "/" });
  return (
    <>
      {SECTIONS.filter((s) => all || s.id !== "plans").map((s) => home
        ? <a key={s.id} href={`#${s.id}`}>{s.label}</a>
        : <Link key={s.id} to="/" hash={s.id} search={(prev) => prev}>{s.label}</Link>)}
      <Link to="/premium" search={(prev) => prev}>What you get</Link>
      <Link to="/side-b" search={(prev) => prev}>Side B</Link>
    </>
  );
}

// The browser's own way to open and close a dialog, so the button works before the page's code has loaded.
const does = (command: "show-modal" | "close") => ({ command, commandfor: "menu" });

/** Phones and upright tablets: everything the wide top bar holds, one press away. */
function SiteMenu() {
  const box = useRef<HTMLDialogElement>(null), compact = useCompact(), plan = CONFIG.plans[SHOP.defaultPlan];
  useEffect(() => { if (!compact) box.current?.close(); }, [compact]);
  return (
    <>
      <button type="button" className="menu-btn" aria-haspopup="dialog" aria-label="Menu" {...does("show-modal")} onClick={() => { if (!box.current?.open) box.current?.showModal(); }}><i /><i /></button>
      <dialog id="menu" className="menu" ref={box} aria-label="Menu" data-lenis-prevent=""
        // Any link closes the menu first, so the page underneath is free to move.
        onClickCapture={(e) => { if ((e.target as Element).closest("a")) box.current?.close(); }}>
        <div className="menu-in">
          <div className="menu-bar">
            <Link className="bar-logo" to="/" search={(prev) => prev} aria-label={`${CONFIG.brand}, front page`}>{CONFIG.brand}</Link>
            <button type="button" className="menu-btn" data-close="" aria-label="Close menu" {...does("close")} onClick={() => box.current?.close()}><i /><i /></button>
          </div>
          <nav className="menu-links" aria-label="Site"><SiteLinks all /></nav>
          <div className="menu-foot">
            <p><AccountLink /><Link to="/privacy">Privacy</Link></p>
            <BuyLink plan={plan.id}><span>Get {plan.label}</span><span>{usd(plan.usd)}</span></BuyLink>
          </div>
        </div>
      </dialog>
    </>
  );
}

/** The top right corner of every page: your account, and the menu where there is no room for links. */
export const Corner = () => <div className="corner"><SignButton /><SiteMenu /></div>;

export function SiteBar({ className = "" }: { className?: string }) {
  return (
    <header className={`bar ${className}`}>
      <Link className="bar-logo" to="/" search={(prev) => prev} aria-label={`${CONFIG.brand}, front page`}>{CONFIG.brand}</Link>
      <nav className="bar-links" aria-label="Site"><SiteLinks /></nav>
      <Corner />
    </header>
  );
}
