import { Suspense, lazy, useEffect, useState, useSyncExternalStore } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { SignInPage } from "@/account/SignIn";
import { PageView } from "@/content/PageView";
import { put, useContent } from "@/content/store";
import type { Docs, PageCard } from "@/content/types";
import css from "@/styles/sideb.css?url";
import { Checkout } from "@/shop/Checkout";
import { DeskOnly } from "@/side/Gate";

const Start = lazy(() => import("@/side/Start"));

/*
  The site as it will look, for the frame in /admin. It holds nothing of its own:
  drafts are handed to it by the page around it, and only by this same site.
  server.mjs lets no other site put it in a frame.
*/
export const Route = createFileRoute("/preview")({
  ssr: false,
  head: () => ({ meta: [{ title: "Preview" }, { name: "robots", content: "noindex" }], links: [{ rel: "stylesheet", href: css }] }),
  component: Preview,
});
export type ToPreview = { dhun: "show"; docs: Docs; cards?: Record<string, PageCard>; view?: string; pick?: string | null };
export type FromPreview = { dhun: "ready" } | { dhun: "pick"; id: string } | { dhun: "open"; part: string };
const tell = (m: FromPreview) => window.parent.postMessage(m, location.origin);
const NARROW = "(max-width: 767px)", resized = (f: () => void) => { const m = matchMedia(NARROW); m.addEventListener("change", f); return () => m.removeEventListener("change", f); };
const SCREENS = ["checkout", "sign-in"];

function Preview() {
  const [view, setView] = useState(""), [pick, setPick] = useState<string | null>(null), { pages } = useContent(), narrow = useSyncExternalStore(resized, () => matchMedia(NARROW).matches, () => false);
  useEffect(() => {
    if (window.parent === window) return;
    const hear = (e: MessageEvent<ToPreview>) => {
      if (e.origin !== location.origin || e.source !== window.parent || e.data?.dhun !== "show") return;
      put(e.data.docs, e.data.cards);
      if (e.data.view !== undefined) { setView((was) => { if (was !== e.data.view) scrollTo({ top: 0, behavior: "instant" }); return e.data.view!; }); }
      if (e.data.pick !== undefined) setPick(e.data.pick);
    };
    addEventListener("message", hear); tell({ dhun: "ready" });
    return () => removeEventListener("message", hear);
  }, []);

  // A click picks the section to edit. Nothing in here goes anywhere or sends anything.
  useEffect(() => {
    const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
    const click = (e: MouseEvent) => {
      const t = e.target as Element, block = t.closest<HTMLElement>("[data-block]");
      if (SCREENS.includes(view) || t.closest("a, [type=submit]")) stop(e);
      if (t.closest(".bar, footer, .menu")) tell({ dhun: "open", part: "site" }); else if (block) tell({ dhun: "pick", id: block.dataset.block! }); else if (SCREENS.includes(view)) tell({ dhun: "open", part: "words" });
    };
    addEventListener("click", click, true); addEventListener("submit", stop, true);
    return () => { removeEventListener("click", click, true); removeEventListener("submit", stop, true); };
  }, [view]);

  useEffect(() => {
    const el = pick ? document.querySelector<HTMLElement>(`[data-block="${CSS.escape(pick)}"]`) : null;
    if (!el) return;
    el.dataset.picked = "";
    const id = setTimeout(() => { const r = el.getBoundingClientRect(); if (r.top > innerHeight * 0.6 || r.bottom < innerHeight * 0.3) scrollTo({ top: Math.max(0, scrollY + r.top - 72), behavior: "instant" }); }, 60);
    return () => { clearTimeout(id); delete el.dataset.picked; };
  }, [pick, view, pages]);

  if (view === "checkout") return <main className="co-page"><div className="co-panel"><Checkout page onClose={() => {}} /></div></main>;
  if (view === "sign-in") return <SignInPage make={false} />;
  if (view === "side-b") return pages["side-b"].blocks[0].v.desk && narrow ? <DeskOnly /> : <div className="sb-page"><Suspense><Start /></Suspense></div>;
  const page = pages[view];
  return page ? <PageView key={view} page={page} /> : null;
}
