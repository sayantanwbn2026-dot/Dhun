import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { keep, pageHead } from "@/content/head";
import { cardOf } from "@/content/store";
import { k, w } from "@/content/say";
import type { PageCard } from "@/content/types";
import { SideB, sideHead, useReady } from "@/side/Gate";

// The splitter and its player are only for this page.
const Splitter = lazy(() => import("@/split/Page"));
const CARD = { name: k("Song splitter"), title: k("Song splitter: take vocals and instruments out of any song"), text: k("Split a song into vocals, drums, bass, guitar and piano in your browser. Mute any of them while the rest plays. Your file is never uploaded."), image: "", find: true } as unknown as PageCard;

export const Route = createFileRoute("/splitter")({
  head: () => sideHead(pageHead("splitter", cardOf("splitter") ?? CARD)),
  headers: () => keep(),
  component: Page,
});

function Page() {
  const ready = useReady();
  const wait = <p className="st-load">{w("Opening the song splitter")}</p>;
  return (
    <SideB><div className="st-page">
      <h1 className="sr-only">{w("Song splitter: take vocals and instruments out of any song")}</h1>
      {ready ? <Suspense fallback={wait}><Splitter /></Suspense> : wait}
    </div></SideB>
  );
}
