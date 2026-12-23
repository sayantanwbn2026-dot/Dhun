import { Suspense, lazy, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { KEEP, pageHead } from "@/content/head";
import { cardOf } from "@/content/store";
import { k, w } from "@/content/say";
import type { PageCard } from "@/content/types";

// The pedals and their engine are only for this page.
const Guitar = lazy(() => import("@/rig/Page"));
const CARD = { name: k("Guitar"), title: k("Guitar processor in your browser"), text: k("Plug your guitar into your computer and play through amps and pedals. Save patches and change them live with a MIDI foot pedal."), image: "", find: true } as unknown as PageCard;

export const Route = createFileRoute("/guitar")({
  head: () => pageHead("guitar", cardOf("guitar") ?? CARD),
  headers: () => KEEP,
  component: Page,
});

function Page() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const wait = <p className="st-load">{w("Opening the guitar processor")}</p>;
  return (
    <div className="st-page">
      <h1 className="sr-only">{w("Guitar processor: play through amps and pedals in your browser")}</h1>
      {ready ? <Suspense fallback={wait}><Guitar /></Suspense> : wait}
    </div>
  );
}
