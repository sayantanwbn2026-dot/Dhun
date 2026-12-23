import { Suspense, lazy, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { KEEP, pageHead } from "@/content/head";
import { w } from "@/content/say";

// The instruments and the audio engine are only for this page.
const Studio = lazy(() => import("@/sideb/Page"));

export const Route = createFileRoute("/side-b")({
  head: () => pageHead("side-b"),
  headers: () => KEEP,
  component: Page,
});

function Page() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const wait = <p className="st-load">{w("Opening Side B")}</p>;
  return (
    <main className="st-page">
      <h1 className="sr-only">{w("Side B, make music in your browser")}</h1>
      {ready ? <Suspense fallback={wait}><Studio /></Suspense> : wait}
    </main>
  );
}
