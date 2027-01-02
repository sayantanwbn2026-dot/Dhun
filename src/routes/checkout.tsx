import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { SHOP, takesCards } from "@/config";
import { Checkout } from "@/shop/Checkout";
import { price } from "@/shop/money";
import { startClock } from "@/shop/ui";
import { w } from "@/content/say";

// The same checkout as a page of its own, for adverts, reminders and the first tap of a slow phone.
export const Route = createFileRoute("/checkout")({
  head: () => ({ meta: [{ title: w("Checkout | {brand}", { brand: SHOP.brand }) }, { name: "robots", content: "noindex" }] }),
  component: Page,
});
function Page() {
  const navigate = useNavigate();
  useEffect(startClock, []);
  return (
    <main className="co-page">
      <div className="co-panel">
        <noscript><div className="co-noscript"><p>{takesCards() ? w("Paying needs JavaScript, because your card details go straight to the payment company and never to us. Turn it on for this site, then reload.") : w("Paying needs JavaScript. Turn it on for this site, then reload.")}</p><p>{SHOP.plans.map((p) => <span key={p.id}><a href={`/checkout?plan=${p.id}`}>{p.label}, {price(p.price[SHOP.defaultCurrency], SHOP.defaultCurrency)}</a> </span>)}</p></div></noscript>
        <Checkout page onClose={() => void navigate({ to: "/", search: (p) => p })} />
      </div>
    </main>
  );
}
