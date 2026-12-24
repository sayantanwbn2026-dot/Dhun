import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { SHOP } from "@/config";
import { Name } from "@/components/ui/Name";
import { inOrder, orderHref, type OrderView } from "@/shop/api";
import { OrderStatus } from "@/shop/OrderStatus";
import { Bought, floodOf, wordsFor } from "@/shop/Side";
import { w } from "@/content/say";

export const Route = createFileRoute("/order/$id")({
  head: () => ({ meta: [{ title: w("Your order | {brand}", { brand: SHOP.brand }) }, { name: "robots", content: "noindex" }, { name: "referrer", content: "no-referrer" }] }),
  component: Page,
});
function Page() {
  // Only the browser knows the key, so the first drawing can't say yet whether there is one.
  const { id } = Route.useParams(), [link, setLink] = useState<ReturnType<typeof inOrder> | null>(null), [o, setO] = useState<OrderView | null>(null), plan = o?.plan ?? SHOP.defaultPlan;
  useEffect(() => {
    const look = () => { const l = inOrder(location.href); if (l.token) history.replaceState(history.state, "", orderHref({ id, token: l.token })); setLink(l); };
    look(); addEventListener("hashchange", look);
    return () => removeEventListener("hashchange", look);
  }, [id]);
  return (
    <main className="co-page">
      <div className="co co-order" style={floodOf(plan)}>
        <Link className="bar-logo co-logo" to="/" aria-label={w("{brand}, front page", { brand: SHOP.brand })}><Name /></Link>
        <header className="co-bar"><h1>{w("Your order")}</h1><Link className="co-close" to="/">{w("Front page")}</Link></header>
        <Bought plan={plan} words={wordsFor(o)} />
        <div className="co-main">
          {!link ? <p className="os-say" role="status">{w("One moment")}</p> : link.token ? <OrderStatus key={link.token} order={{ id, token: link.token }} asked={link.refund ? "refund" : link.stop ? "stop" : undefined} onChange={setO} /> : <div className="os"><h2 className="title">{w("Open this page from your email")}</h2><p className="os-say">{w("The order number alone isn't enough. Use the button in the email we sent you.")}</p><div className="os-acts"><Link className="btn" to="/orders">{w("Send me the link again")}</Link></div></div>}
        </div>
      </div>
    </main>
  );
}
