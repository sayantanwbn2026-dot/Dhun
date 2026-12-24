import { CONFIG, type PlanId } from "@/config";
import { Cover } from "@/components/product/Cover";
import { Pic } from "@/content/Pic";
import { content } from "@/content/store";
import { w } from "@/content/say";
import type { OrderView } from "./api";

/** The colour a plan has on the order page follows it through the checkout and after. */
export const floodOf = (plan: PlanId) => ({ "--flood": content.design.plans[plan] }) as React.CSSProperties;

/** The plan's own sleeve, so what is being paid for is the thing that was picked. */
export function Sleeve({ plan, strip }: { plan: PlanId; strip?: boolean }) {
  const pic = content.pages.premium?.blocks.find((b) => b.type === "buy")?.v.pictures?.[plan] as string | undefined;
  return (
    <div className="co-sleeve" aria-hidden="true">
      <div className="disc" />
      <div className="co-cover">
        {pic ? <Pic className="cover-pic" src={pic} alt="" sizes="24vw" eager /> : <Cover plan={plan} live={false} />}
        {strip && <div className="obi"><b>{CONFIG.plans[plan].label}</b><b>{CONFIG.brand}</b></div>}
      </div>
    </div>
  );
}

/** Two words for where an order is. Never "placed" for one that wasn't paid. */
export const wordsFor = (o: OrderView | null, fresh = false): [string, string] =>
  o?.status === "delivered" ? [w("it's"), w("Yours")] : o?.status === "refunded" ? [w("money"), w("Back")] : o?.status === "failed" || o?.status === "expired" ? [w("not"), w("Paid")]
    : o?.status !== "disputed" && (fresh || o?.paidAt) ? [w("order"), w("Placed")] : [w("your"), w("Order")];

/** The coloured half once there is nothing left to choose. */
export function Bought({ plan, words: [thin, big] }: { plan: PlanId; words: [string, string] }) {
  return (
    <div className="co-bought">
      <Sleeve plan={plan} strip />
      <p className="co-words" aria-hidden="true"><span>{thin}</span><b style={{ "--long": Math.max(1, big.length / 6) } as React.CSSProperties}>{big}</b></p>
    </div>
  );
}
