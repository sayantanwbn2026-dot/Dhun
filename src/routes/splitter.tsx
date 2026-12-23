import { Suspense, lazy, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { KEEP, pageHead } from "@/content/head";
import { cardOf } from "@/content/store";
import { k, w } from "@/content/say";
import type { PageCard } from "@/content/types";

// The splitter and its player are only for this page.
const Splitter = lazy(() => import("@/split/Page"));
const CARD = { name: k("Song splitter"), title: k("Song splitter: take vocals and instruments out of any song"), text: k("Split a song into vocals, drums, bass, guitar and piano in your browser. Mute any of them while the rest plays. Your file is never uploaded."), image: "", find: true } as unknown as PageCard;

export const Route = createFileRoute("/splitter")({
  head: () => pageHead("splitter", cardOf("splitter") ?? CARD),
  headers: () => KEEP,
  component: Page,
});

function Page() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const wait = <p className="st-load">{w("Opening the song splitter")}</p>;
  return (
    <div className="st-page">
      <h1 className="sr-only">{w("Song splitter: take vocals and instruments out of any song")}</h1>
      {ready ? <Suspense fallback={wait}><Splitter /></Suspense> : wait}
    </div>
  );
}
