import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cleanDoc } from "@/content/schema";
import type { Docs } from "@/content/types";
import type { FromPreview, ToPreview } from "@/routes/preview";
import { Choice } from "./Fields";
import { cards, pageIds, pageOf, useAdmin } from "./state";

const SIZES = { wide: { w: 1440, label: "Computer" }, phone: { w: 390, label: "Phone" } };
/** The site with every unpublished change in it. Clicking a part of it opens that part for editing. */
export function PreviewPane({ view, setView, pick, onPick, onOpen }: { view: string; setView: (v: string) => void; pick: string | null; onPick: (id: string) => void; onOpen: (part: string) => void }) {
  const { now } = useAdmin(), frame = useRef<HTMLIFrameElement>(null), box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false), [size, setSize] = useState<keyof typeof SIZES>(() => (innerWidth < 768 ? "phone" : "wide")), [room, setRoom] = useState({ w: 0, h: 0 });
  const sent = useRef<Record<string, unknown>>({}), hear = useRef({ onPick, onOpen });
  hear.current = { onPick, onOpen };

  useEffect(() => {
    const on = (e: MessageEvent<FromPreview>) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return;
      if (e.data?.dhun === "ready") { sent.current = {}; setReady(true); } else if (e.data?.dhun === "pick") hear.current.onPick(e.data.id); else if (e.data?.dhun === "open") hear.current.onOpen(e.data.part);
    };
    addEventListener("message", on);
    return () => removeEventListener("message", on);
  }, []);
  // What there is to set about Side B is what a phone shows, so that is what stands next to it. The size chosen before comes back afterwards.
  useEffect(() => {
    if (view !== "side-b") return;
    let was: keyof typeof SIZES = "phone";
    setSize((s) => { was = s; return "phone"; });
    return () => setSize(was);
  }, [view]);
  // Only the parts that changed since last time, at most once a frame.
  useEffect(() => {
    if (!ready) return;
    const id = requestAnimationFrame(() => {
      const docs: Docs = {};
      for (const [k, d] of Object.entries(now)) if (sent.current[k] !== d) docs[k] = cleanDoc(k, d);
      for (const k of Object.keys(sent.current)) if (!(k in now)) docs[k] = null;
      sent.current = { ...now };
      frame.current?.contentWindow?.postMessage({ dhun: "show", docs, cards: cards(), view, pick } satisfies ToPreview, location.origin);
    });
    return () => cancelAnimationFrame(id);
  }, [now, view, pick, ready]);
  useLayoutEffect(() => {
    const el = box.current!, seen = new ResizeObserver(() => setRoom({ w: el.clientWidth, h: el.clientHeight }));
    seen.observe(el); return () => seen.disconnect();
  }, []);

  const w = SIZES[size].w, k = Math.min(1, room.w / w) || 1;
  const list: [string, string][] = [...pageIds().map((id): [string, string] => [id.slice(5), pageOf(id).name]), ["checkout", "Checkout"], ["sign-in", "Sign in"]];
  return (
    <section className="ad-see" aria-label="Preview">
      <div className="ad-see-bar">
        <Choice label="Showing" v={view} of={list} set={setView} />
        <div className="ad-sizes" role="group" aria-label="Screen size">{(Object.keys(SIZES) as (keyof typeof SIZES)[]).map((s) => <button key={s} type="button" aria-pressed={s === size} onClick={() => setSize(s)}>{SIZES[s].label}</button>)}</div>
      </div>
      <div className="ad-see-box" ref={box} data-size={size}>
        <iframe ref={frame} src="/preview" title="The site with your changes" style={{ width: w, height: room.h / k, transform: `scale(${k})` }} />
      </div>
    </section>
  );
}
