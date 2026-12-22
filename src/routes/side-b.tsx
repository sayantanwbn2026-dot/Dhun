import { Suspense, lazy, useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { CONFIG, SHOP } from "@/config";
import { SignButton } from "@/account/AccountLink";
import { BuyLink } from "@/components/ui/BuyButton";

// The instruments, the audio engine and Three.js are only for this page.
const SideB = lazy(() => import("@/sideb/SideB"));

export const Route = createFileRoute("/side-b")({
  head: () => ({
    meta: [
      { title: `Side B: a beat studio in your browser | ${CONFIG.brand}` },
      { name: "description", content: "Write a beat, play strings and melodies over it, and take the audio, the separate parts and the MIDI with you. Free, and made in your browser." },
    ],
  }),
  component: Page,
});

function Page() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <main className="sb-page">
      <h1 className="sr-only">Side B, a beat studio you play by hand</h1>
      <Link className="sb-brand" to="/" search={(prev) => prev} aria-label={`${CONFIG.brand}, front page`}>{CONFIG.brand}</Link>
      <button type="button" className="sb-ask" onClick={() => dispatchEvent(new Event("sideb-guide"))}>Guide</button>
      <nav className="sb-top" aria-label="Site">
        <BuyLink plan={SHOP.defaultPlan} className="link">Get Premium</BuyLink>
        <SignButton />
      </nav>
      {ready && <Suspense fallback={null}><SideB /></Suspense>}
    </main>
  );
}
