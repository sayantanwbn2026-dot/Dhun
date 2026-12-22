import { useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { SHOP } from "@/config";
import Hero from "@/components/hero/Hero";
import type { OrderView } from "@/shop/api";
import { OrderStatus } from "@/shop/OrderStatus";

export const Route = createFileRoute("/order/$id")({
  validateSearch: (s: Record<string, unknown>): { t: string } => ({ t: typeof s.t === "string" ? s.t : "" }),
  head: () => ({ meta: [{ title: `Your order | ${SHOP.brand}` }, { name: "robots", content: "noindex" }, { name: "referrer", content: "no-referrer" }] }),
  component: Page,
});
function Page() {
  const { id } = Route.useParams(), { t } = Route.useSearch(), [o, setO] = useState<OrderView | null>(null);
  const words: [string, string] = o?.status === "delivered" ? ["it's", "Yours"] : ["order", "Placed"];
  return (
    <main className="co-page">
      <Hero still words={words} />
      <div className="co-panel"><div className="op">
        <div className="op-bar"><Link className="logo" to="/">{SHOP.brand}</Link></div>
        <p className="op-word" aria-hidden="true"><span className="op-thin">{words[0]}</span><span className="sunrise">{words[1]}</span></p>
        <h1 className="sr-only">Your order</h1>
        {t ? <OrderStatus order={{ id, token: t }} onChange={setO} /> : <p>Open this page from the button in your email. The order number alone isn't enough.</p>}
      </div></div>
    </main>
  );
}
