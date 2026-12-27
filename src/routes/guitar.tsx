import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { keep, pageHead } from "@/content/head";
import { cardOf } from "@/content/store";
import { k, w } from "@/content/say";
import type { PageCard } from "@/content/types";
import { SideB, sideHead, useReady } from "@/side/Gate";

// The pedals and their engine are only for this page.
const Guitar = lazy(() => import("@/rig/Page"));
const CARD = { name: k("Guitar"), title: k("Guitar processor in your browser"), text: k("Plug your guitar into your computer and play through amps and pedals. Save patches and change them live with a MIDI foot pedal."), image: "", find: true } as unknown as PageCard;

export const Route = createFileRoute("/guitar")({
  head: () => sideHead(pageHead("guitar", cardOf("guitar") ?? CARD)),
  headers: () => keep(),
  component: Page,
});

function Page() {
  const ready = useReady();
  const wait = <p className="st-load">{w("Opening the guitar processor")}</p>;
  return (
    <SideB><div className="st-page">
      <h1 className="sr-only">{w("Guitar processor: play through amps and pedals in your browser")}</h1>
      {ready ? <Suspense fallback={wait}><Guitar /></Suspense> : wait}
    </div></SideB>
  );
}
