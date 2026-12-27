import { useEffect, useRef, useSyncExternalStore, type RefObject } from "react";
import { useRouterState } from "@tanstack/react-router";
import { SHOP } from "@/config";
import { w } from "@/content/say";
import { useContent } from "@/content/store";
import { Room } from "./Room";
import { begin, closeChat, openChat, useChat } from "./store";

/** Screens with their own full layout. The chat can still be opened there from a link. */
const BARE = /^\/(admin|dashboard|desk|checkout|side-b|studio|guitar|splitter|tuner|sign-in|welcome|help)(\/|$)/;

/** Whether the button in the top bar can be seen right now. It says so itself, because pages bring their bar at different moments. */
let top = false; const told = new Set<() => void>();
const seen = (on: boolean) => { if (on !== top) { top = on; told.forEach((f) => f()); } };
const useTop = () => useSyncExternalStore((f) => { told.add(f); return () => void told.delete(f); }, () => top, () => true);

function Button({ className, button }: { className: string; button?: RefObject<HTMLButtonElement | null> }) {
  const { open, unread } = useChat();
  return (
    <button type="button" ref={button} className={className} data-new={unread || undefined} aria-expanded={open} onClick={() => { if (!location.pathname.startsWith("/preview")) openChat(); }} aria-label={unread ? w("Chat with us, {n} new", { n: String(unread) }) : w("Chat with us")}>
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 5h16v11h-9l-4.5 4v-4H4z" /></svg>
      {unread > 0 && <span aria-hidden="true">{unread > 9 ? "9+" : unread}</span>}
    </button>
  );
}
const useShown = () => { const { site } = useContent(), { phase } = useChat(), path = useRouterState({ select: (s) => s.location.pathname }); return site.chat && phase !== "main" && !BARE.test(path); };

/** The chat in the bar that comes back when you scroll up. */
export const ChatAgain = () => (useShown() ? <Button className="ch-top" /> : null);
/** The chat in the top bar. */
export function ChatButton() { return useShown() ? <InBar /> : null; }
function InBar() {
  const at = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    seen(true);
    const o = new IntersectionObserver((all) => seen(all[all.length - 1].isIntersecting)); o.observe(at.current!);
    return () => { o.disconnect(); seen(false); };
  }, []);
  return <Button className="ch-top" button={at} />;
}
/** The same button in the bottom corner once the bar has scrolled away, so it never covers what a page opens with. And the panel both open. */
export function ChatHost() {
  const { site } = useContent(), { open } = useChat(), path = useRouterState({ select: (s) => s.location.pathname }), shown = useShown(), inBar = useTop();
  const preview = path.startsWith("/preview");
  useEffect(() => { if (site.chat && !preview && !/^\/(admin|dashboard)/.test(path)) begin(); }, [site.chat, preview, path]);
  return <>{shown && !inBar && <Button className="ch-btn" />}{open && <Panel />}</>;
}
function Panel() {
  const box = useRef<HTMLDialogElement>(null), { start } = useChat();
  useEffect(() => {
    const el = box.current!, vv = window.visualViewport, from = document.activeElement as HTMLElement | null;
    // On a phone, and over the checkout, it takes over. On a wide screen the page beside it stays usable.
    if (matchMedia("(max-width: 639px), (max-height: 480px)").matches || document.querySelector("dialog:modal")) el.showModal(); else el.show();
    // iPhone keyboards cover the page instead of resizing it, so the panel follows what is visible.
    const fit = () => { if (vv) { el.style.setProperty("--seen", `${vv.height}px`); el.style.setProperty("--from", `${vv.offsetTop}px`); } };
    fit(); vv?.addEventListener("resize", fit); vv?.addEventListener("scroll", fit);
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && document.activeElement === document.body) closeChat(); }; document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); vv?.removeEventListener("resize", fit); vv?.removeEventListener("scroll", fit); el.close(); if (from?.isConnected) from.focus({ preventScroll: true }); else document.querySelector<HTMLElement>(".ch-btn, .ch-top")?.focus({ preventScroll: true }); };
  }, []);
  return (
    <dialog ref={box} className="ch-box" aria-labelledby="ch-title" onCancel={(e) => { e.preventDefault(); closeChat(); }} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); closeChat(); } }}>
      <header><h2 id="ch-title">{w("Chat with {brand}", { brand: SHOP.brand })}</h2><button type="button" className="ch-x" aria-label={w("Close the chat")} onClick={closeChat}><svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M2 2l12 12M14 2L2 14" /></svg></button></header>
      <Room focus start={start} />
    </dialog>
  );
}
