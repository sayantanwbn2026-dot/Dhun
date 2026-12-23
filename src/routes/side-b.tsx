import { Suspense, lazy, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CONFIG } from "@/config";

// The instruments and the audio engine are only for this page.
const Studio = lazy(() => import("@/sideb/Page"));

export const Route = createFileRoute("/side-b")({
  head: () => ({
    meta: [
      { title: `Side B: make music in your browser | ${CONFIG.brand}` },
      { name: "description", content: "A free music maker in your browser. Drums, 18 instruments and your own songs, in layers. Arrange a full piece and download it as WAV, M4A or MIDI." },
    ],
  }),
  component: Page,
});

function Page() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const wait = <p className="st-load">Opening Side B</p>;
  return (
    <main className="st-page">
      <h1 className="sr-only">Side B, make music in your browser</h1>
      {ready ? <Suspense fallback={wait}><Studio /></Suspense> : wait}
    </main>
  );
}
