import { Suspense, lazy, useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { CONFIG, SHOP } from "@/config";
import { BuyLink } from "@/components/ui/BuyButton";

// The instruments, the audio engine and Three.js are only for this page.
const SideB = lazy(() => import("@/sideb/SideB"));

export const Route = createFileRoute("/side-b")({
  head: () => ({
    meta: [
      { title: `Side B: play the record | ${CONFIG.brand}` },
      { name: "description", content: "A record you can scratch, a beat you can write and a tape you can keep. Everything you hear is made in your browser." },
    ],
  }),
  component: Page,
});

function Page() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <main className="sb-page">
      <h1 className="sr-only">Side B, a record you can play</h1>
      <Link className="sb-brand" to="/" search={(prev) => prev} aria-label={`${CONFIG.brand}, front page`}>{CONFIG.brand}</Link>
      <BuyLink plan={SHOP.defaultPlan} className="link sb-buy">Get Premium</BuyLink>
      {ready && <Suspense fallback={null}><SideB /></Suspense>}
    </main>
  );
}
