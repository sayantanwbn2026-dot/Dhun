import { useState } from "react";
import type { PlanId } from "@/config";
import { Choice } from "@/admin/Fields";
import { Head } from "@/admin/parts";
import { countryOf } from "@/lib/countries";
import { planOf } from "@/shop/money";
import type { Flow } from "@/server/dash.server";
import { Bars, PLAN_LIST, Practice, Tabs, Wait, count, share, useAsk } from "./bits";

const DECLINED: Record<string, string> = { declined: "The bank said no", funds: "Not enough money", bank_failed: "The bank couldn't confirm it was them", bank_closed: "They closed the bank's check", expired: "The payment ran out of time", other: "Another reason" };
const LEFT: Record<string, string> = { nothing: "Before typing anything", email: "At their email", number: "At the card number", expiry: "At the card's date", cvc: "At the security code", name: "At the name on the card", postcode: "At the postcode" };
const plainly = (s: string) => s[0].toUpperCase() + s.slice(1).replace(/_/g, " ");
/** One sentence, and only when enough people came for it to mean something. */
function point(d: Flow) {
  if (d.opened < 30) return "";
  const phone = d.parts.device.find((p) => p.key === "phone"), desk = d.parts.device.find((p) => p.key === "desktop");
  if (phone && desk && phone.opened >= 30 && desk.opened >= 30) {
    const a = phone.paid / phone.opened, b = desk.paid / desk.opened;
    if (a < b * 0.6) return `People on phones pay far less often than people on computers: ${share(phone.paid, phone.opened)} against ${share(desk.paid, desk.opened)}.`;
    if (b < a * 0.6) return `People on computers pay far less often than people on phones: ${share(desk.paid, desk.opened)} against ${share(phone.paid, phone.opened)}.`;
  }
  const early = Math.max(0, d.opened - d.pressed), late = Math.max(0, d.pressed - d.paid);
  if (early + late < 10) return "";
  return early >= late ? `Most people who leave do it before they press Pay: ${early} of ${early + late}.` : `Most people who leave had already pressed Pay: ${late} of ${early + late}. Look at the declines.`;
}

/** Where buyers stop on the way to paying. Nothing here points to a person. */
export function Checkout() {
  const [days, setDays] = useState<7 | 30 | 90>(30), [plan, setPlan] = useState<PlanId | null>(null), [by, setBy] = useState<keyof Flow["parts"]>("device"), ask = useAsk<Flow & { practice: boolean }>({ do: "flow", days, plan }), d = ask.data;
  const names: Record<keyof Flow["parts"], [string, (k: string) => string]> = { device: ["Device", (k) => (k === "phone" ? "Phone or tablet" : k === "desktop" ? "Computer" : "Not known")], plan: ["Plan", (k) => planOf(k as PlanId)?.label ?? "Not known"], country: ["Country", (k) => countryOf(k)?.name ?? "Not known"] };
  const tip = d && point(d);
  return (
    <>
      <Head title="Checkout" />
      <div className="ad-body da-page">
        <div className="da-filters"><Tabs label="Days" of={[[7, "7 days"], [30, "30 days"], [90, "90 days"]]} v={days} set={setDays} /><div><Choice label="Plan" v={plan} of={PLAN_LIST()} set={setPlan} /></div></div>
        {d?.practice && <Practice>This is a practice shop, so visits to checkout aren't counted yet.</Practice>}
        <Wait ask={ask}>Counting the visits</Wait>
        {d && (
          <div className="da-numbers" data-stale={ask.stale || undefined}>
            <section aria-label="From checkout to paid">
              <Bars none="" rows={[
                { key: "a", name: "Opened checkout", n: d.opened, text: d.opened.toLocaleString("en") },
                { key: "b", name: "Pressed Pay", n: d.pressed, text: d.pressed.toLocaleString("en"), more: share(d.pressed, d.opened) },
                { key: "c", name: "Paid", n: d.paid, text: d.paid.toLocaleString("en"), more: share(d.paid, d.opened) }]} />
              {tip && <p className="ad-note da-note">{tip}</p>}
              {d.paid > 0 && <p className="ad-tip">{d.seconds !== null && `Half of the buyers paid within ${d.seconds < 120 ? count(d.seconds, "second") : count(Math.round(d.seconds / 60), "minute")}. `}{share(d.wallet, d.paid)} used Apple Pay or Google Pay{d.crypto > 0 && `, ${share(d.crypto, d.paid)} crypto`}.</p>}
            </section>
            <div className="da-two">
              <section className="ad-group"><h2>Why payments failed</h2><Bars none="No payment was declined." rows={d.declines.map((r) => ({ key: r.reason, name: DECLINED[r.reason] ?? plainly(r.reason), n: r.n, text: String(r.n) }))} /></section>
              <section className="ad-group"><h2>Where people left</h2><Bars none="Nobody closed checkout without paying." rows={d.left.map((r) => ({ key: r.field, name: LEFT[r.field] ?? plainly(r.field), n: r.n, text: String(r.n) }))} /></section>
            </div>
            <section className="ad-group"><header className="da-top"><h2>Who pays</h2><Tabs label="Split by" of={[["device", "Device"], ["plan", "Plan"], ["country", "Country"]]} v={by} set={setBy} /></header>
              {d.parts[by].length ? <div className="da-table-box"><table className="da-table"><thead><tr><th scope="col">{names[by][0]}</th><th scope="col">Opened</th><th scope="col">Paid</th><th scope="col">Share</th></tr></thead>
                <tbody>{d.parts[by].map((p) => <tr key={p.key}><th scope="row">{names[by][1](p.key)}</th><td>{p.opened.toLocaleString("en")}</td><td>{p.paid.toLocaleString("en")}</td><td>{share(p.paid, p.opened)}</td></tr>)}</tbody></table></div> : <p className="ad-tip">Nobody opened checkout in these days.</p>}
            </section>
          </div>
        )}
      </div>
    </>
  );
}
