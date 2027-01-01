import { Suspense, lazy, useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";
import { w } from "@/content/say";
import { useContent } from "@/content/store";
import { closeSearch, openSearch, useSearchOpen } from "@/lib/siteSearch";

const Panel = lazy(() => import("./SiteSearch"));
/** Screens that are tools of their own, with their own keys. */
const TOOLS = /^\/(admin|dashboard|desk|checkout|side-b|studio|guitar|splitter|tuner|preview)(\/|$)/;

/** Ctrl or Cmd and K, or a slash, opens the search from any page of the shop. */
export function SearchHost() {
  const open = useSearchOpen(), { site } = useContent(), path = useRouterState({ select: (s) => s.location.pathname }), here = site.search && !TOOLS.test(path);
  useEffect(() => { closeSearch(); }, [path]);
  useEffect(() => {
    if (!here) return;
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as Element | null)?.closest?.("input, textarea, select, [contenteditable=true], [role=combobox]");
      if (!((e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) || (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey)) || document.querySelector("dialog:modal")) return;
      e.preventDefault(); openSearch();
    };
    addEventListener("keydown", key); return () => removeEventListener("keydown", key);
  }, [here]);
  return open && here ? <Suspense><Panel /></Suspense> : null;
}

export const Glass = () => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5.5 5.5" /></svg>;
export function SearchButton({ className, words = false, before }: { className: string; words?: boolean; before?: () => void }) {
  const { site } = useContent();
  return site.search ? <button type="button" className={className} aria-haspopup="dialog" aria-label={w("Search")} onClick={() => { before?.(); openSearch(); }}><Glass />{words && <span>{w("Search")}</span>}</button> : null;
}
