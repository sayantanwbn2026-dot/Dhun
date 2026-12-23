import { Suspense, lazy, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { KEEP, pageHead } from "@/content/head";
import { cardOf } from "@/content/store";
import { k, w } from "@/content/say";
import type { PageCard } from "@/content/types";

// The tuner is only for this page.
const Tuner = lazy(() => import("@/tuner/Page"));
const CARD = { name: k("Tuner"), title: k("Tuner for guitar, bass, ukulele, violin and more"), text: k("Tune your instrument with a microphone or a sound card, in your browser. Guitar, bass, ukulele, violin and more, with drop and open tunings."), image: "", find: true } as unknown as PageCard;

export const Route = createFileRoute("/tuner")({
  head: () => pageHead("tuner", cardOf("tuner") ?? CARD),
  headers: () => KEEP,
  component: Page,
});

function Page() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const wait = <p className="st-load">{w("Opening the tuner")}</p>;
  return (
    <div className="st-page">
      <h1 className="sr-only">{w("Tuner for guitar, bass, ukulele, violin and more")}</h1>
      {ready ? <Suspense fallback={wait}><Tuner /></Suspense> : wait}
    </div>
  );
}
