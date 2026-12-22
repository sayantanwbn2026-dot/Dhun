import { Suspense, lazy, useState } from "react";

// three.js is the heaviest thing on the site, so it loads after first paint.
const RecordScene = lazy(() => import("./RecordScene"));

/** A still of the record stands in until the live one has drawn its first frame. */
export function Record({ reduced, live = true, still = true }: { reduced: boolean; live?: boolean; still?: boolean }) {
  const [ready, setReady] = useState(false);
  return (
    <>
      {still && <div className="record-wrap record-still" data-gone={ready || undefined} aria-hidden="true"><img src="/record.webp" width={1200} height={964} alt="" fetchPriority="high" draggable={false} /></div>}
      {live && <Suspense fallback={null}><RecordScene reduced={reduced} onReady={() => setReady(true)} /></Suspense>}
    </>
  );
}
