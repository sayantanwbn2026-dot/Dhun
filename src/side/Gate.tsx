import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { SiteBar } from "@/components/ui/SiteBar";
import { Pic } from "@/content/Pic";
import { useSay, w } from "@/content/say";
import { content, useContent } from "@/content/store";
import css from "@/styles/sideb.css?url";

/*
  SIDE B ON COMPUTERS ONLY
  A switch in /admin, on the page Side B. While it is on, whoever works with a
  finger is told to open Side B on a computer. The page arrives with both in it
  and the styles show the right one, so nothing flashes and the CDN can keep a
  single copy. The studio itself is not downloaded on a phone.
*/
const HAND = "(pointer: coarse)";
const watch = (f: () => void) => { const m = matchMedia(HAND); m.addEventListener("change", f); return () => m.removeEventListener("change", f); };
const useHand = () => useSyncExternalStore(watch, () => matchMedia(HAND).matches, () => false);
/** The styles of the tools. A phone that only gets the note doesn't have to wait for them. */
export const sideHead = <T extends { links: object[] }>(head: T) => ({ ...head, links: [...head.links, { rel: "stylesheet", href: css, ...(only() ? { media: `not all and ${HAND}` } : {}) }] });
const only = () => !!content.pages["side-b"].blocks[0]?.v.desk;

/** Whether a tool may load: never on the server, and not where only the note is shown. */
export function useReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(!only() || !matchMedia(HAND).matches); }, []);
  return ready;
}
export function SideB({ children }: { children: ReactNode }) {
  useContent();
  const hand = useHand(), [here, setHere] = useState(false);
  useEffect(() => setHere(true), []);
  if (!only()) return children;
  return <>{(hand || !here) && <div className="sb-hand"><DeskOnly /></div>}{!hand && <div className="sb-desk">{children}</div>}</>;
}

/** What a phone shows: the studio on a screen, what it is, and a way to get the address over to a computer. */
export function DeskOnly() {
  const v = useContent().pages["side-b"].blocks[0].v, say = useSay(), [said, setSaid] = useState(""), [at, setAt] = useState(""), url = useRef("");
  useEffect(() => { url.current = location.pathname.startsWith("/preview") ? `${location.origin}/side-b` : location.href; setAt(`${location.host}/side-b`); }, []);
  const send = async () => {
    // The whole address, so a link to someone's piece still opens that piece.
    try {
      if (navigator.share) await navigator.share({ title: w("Side B"), url: url.current });
      else { await navigator.clipboard.writeText(url.current); setSaid(w("Copied. Paste it to yourself and open it on your computer.")); }
    } catch (e) { if ((e as Error).name !== "AbortError") setSaid(w("Type the address above into your computer.")); }
  };
  return (
    <>
      <SiteBar />
      <main id="main" className="only">
        <div className="only-screen">{v.picture ? <Pic src={v.picture} alt="" eager sizes="100vw" /> : <img src="/side-b.webp" width="1200" height="750" alt="" />}</div>
        {/* The studio, in the same page, has the one h1. */}
        <p className="head" role="heading" aria-level={1}>{say(v.title)}</p>
        {v.text && <p className="lead">{say(v.text)}</p>}
        <p className="only-at">{at}</p>
        {v.button && <button type="button" className="btn" onClick={() => void send()}>{say(v.button)}</button>}
        <p className="only-said" role="status">{said}</p>
      </main>
    </>
  );
}
