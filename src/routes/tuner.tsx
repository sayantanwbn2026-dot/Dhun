import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { keep, pageHead } from "@/content/head";
import { cardOf } from "@/content/store";
import { k, w } from "@/content/say";
import type { PageCard } from "@/content/types";
import { SideB, sideHead, useReady } from "@/side/Gate";

// The tuner is only for this page.
const Tuner = lazy(() => import("@/tuner/Page"));
const CARD = { name: k("Tuner"), title: k("Tuner for guitar, bass, ukulele, violin and more"), text: k("Tune your instrument with a microphone or a sound card, in your browser. Guitar, bass, ukulele, violin and more, with drop and open tunings."), image: "", find: true } as unknown as PageCard;

export const Route = createFileRoute("/tuner")({
  head: () => sideHead(pageHead("tuner", cardOf("tuner") ?? CARD)),
  headers: () => keep(),
  component: Page,
});

function Page() {
  const ready = useReady();
  const wait = <p className="st-load">{w("Opening the tuner")}</p>;
  return (
    <SideB><div className="st-page">
      <h1 className="sr-only">{w("Tuner for guitar, bass, ukulele, violin and more")}</h1>
      {ready ? <Suspense fallback={wait}><Tuner /></Suspense> : wait}
    </div></SideB>
  );
}
