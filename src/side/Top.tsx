import { useEffect, useRef } from "react";
import { AccountLink, SignButton } from "@/account/AccountLink";
import { Name } from "@/components/ui/Name";
import { CONFIG } from "@/config";
import { w } from "@/content/say";
import { useContent } from "@/content/store";
import { HOME, TOOLS, type ToolId } from "./tools";

/* Side B has a bar of its own, with its own name in it. Plain links on purpose: a browser settles what a page may use, the microphone or shared memory, when it loads. */
export const Mark = () => <a className="bar-logo sb-mark" href={HOME} aria-label={w("Side B, start page")}>{w("Side B")}</a>;
/** On the start page: the shop's own logo, as on the front page, and the way back to it. Inside a tool, Mark leads to the start page. */
export const Logo = () => <a className="bar-logo sb-logo" href="/" aria-label={w("{brand}, front page", { brand: CONFIG.brand })}><Name /></a>;

export const Switch = ({ here }: { here: ToolId }) =>
  <nav className="seg sw" aria-label={w("Tools")}>{TOOLS.map((t) => <a key={t.id} href={t.to} aria-current={here === t.id ? "page" : undefined}>{w(t.short)}</a>)}</nav>;

/** Everything in one list: the four tools, then the way out to the shop. */
function SideMenu({ here }: { here?: ToolId }) {
  const box = useRef<HTMLDialogElement>(null), { site } = useContent();
  useEffect(() => () => box.current?.close(), []);
  return (
    <>
      <button type="button" className="menu-btn sb-menu-btn" aria-haspopup="dialog" aria-label={w("Menu")} onClick={() => box.current?.showModal()}><i /><i /></button>
      <dialog className="menu sb-menu" ref={box} aria-label={w("Menu")} data-lenis-prevent="" onClick={(e) => { if (e.target === e.currentTarget || (e.target as Element).closest("a")) box.current?.close(); }}>
        <div className="menu-in">
          <div className="menu-bar">{here ? <Mark /> : <Logo />}<button type="button" className="menu-btn" data-close="" aria-label={w("Close menu")} onClick={() => box.current?.close()}><i /><i /></button></div>
          <nav className="menu-links" aria-label={w("Tools")}><a href={HOME}>{w("Start page")}</a>{TOOLS.map((t) => <a key={t.id} href={t.to} aria-current={here === t.id ? "page" : undefined}>{w(t.name)}</a>)}</nav>
          <div className="menu-foot"><p>{site.signin && <AccountLink />}<a href="/privacy">{w("Privacy")}</a></p><a className="sb-shop" href="/"><b>{w("{brand} shop", { brand: CONFIG.brand })}</b><span>{w("Spotify Premium at the India price")}</span></a></div>
        </div>
      </dialog>
    </>
  );
}
export const End = ({ here }: { here?: ToolId }) => { const { site } = useContent(); return <nav className="st-site" aria-label={w("Site")}><div className="corner">{site.signin && <SignButton />}<SideMenu here={here} /></div></nav>; };
