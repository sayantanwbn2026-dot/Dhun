import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { keep, pageHead } from "@/content/head";
import { cardOf } from "@/content/store";
import { k, w } from "@/content/say";
import type { PageCard } from "@/content/types";
import { SideB, sideHead, useReady } from "@/side/Gate";

// The instruments and the audio engine are only for this page.
const Studio = lazy(() => import("@/sideb/Page"));
const CARD = { name: k("Studio"), title: k("Music studio in your browser"), text: k("Make beats, record, mix and finish a song in your browser. Nothing to install."), image: "", find: true } as unknown as PageCard;

export const Route = createFileRoute("/studio")({
  head: () => sideHead(pageHead("studio", cardOf("studio") ?? CARD)),
  headers: () => keep(),
  component: Page,
});

function Page() {
  const ready = useReady();
  const wait = <p className="st-load">{w("Opening the studio")}</p>;
  return (
    <SideB><main className="st-page">
      <h1 className="sr-only">{w("Side B, make music in your browser")}</h1>
      {ready ? <Suspense fallback={wait}><Studio /></Suspense> : wait}
    </main></SideB>
  );
}
