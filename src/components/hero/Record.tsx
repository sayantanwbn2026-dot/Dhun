import { Suspense, lazy, useEffect, useState } from "react";

// three.js is the heaviest thing on the site, so it loads once everything a visitor can press is ready.
const RecordScene = lazy(() => import("./RecordScene"));

/** True when the page has loaded and the browser has a moment. Never where data is short: the still looks the same. */
function useSpare() {
  const [spare, setSpare] = useState(false);
  useEffect(() => {
    const net = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (net?.saveData || /2g|3g/.test(net?.effectiveType ?? "")) return;
    let idle = 0, t = 0;
    const go = () => setSpare(true), wait = () => { if ("requestIdleCallback" in window) idle = requestIdleCallback(go, { timeout: 2500 }); else t = setTimeout(go, 600) as unknown as number; };
    if (document.readyState === "complete") wait(); else addEventListener("load", wait, { once: true });
    return () => { removeEventListener("load", wait); clearTimeout(t); if (idle) cancelIdleCallback(idle); };
  }, []);
  return spare;
}

/** A still of the record stands in until the live one has drawn its first frame. */
export function Record({ reduced, live = true, still = true }: { reduced: boolean; live?: boolean; still?: boolean }) {
  const [ready, setReady] = useState(false), spare = useSpare();
  return (
    <>
      {still && <div className="record-wrap record-still" data-gone={ready || undefined} aria-hidden="true"><img src="/record.webp" width={1200} height={964} alt="" fetchPriority="high" draggable={false} /></div>}
      {live && (spare || !still) && <Suspense fallback={null}><RecordScene reduced={reduced} onReady={() => setReady(true)} /></Suspense>}
    </>
  );
}
