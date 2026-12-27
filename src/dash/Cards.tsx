import { useCallback, useEffect, useState } from "react";
import { send } from "@/shop/api";
import { countryOf } from "@/lib/countries";
import { planOf } from "@/shop/money";
import { ago } from "@/admin/parts";
import type { DeskOrder } from "@/server/orders.server";
import type { Go } from "./bits";
import { STATUS } from "./words";

type DeskData = { who: string; owner: boolean; practice: boolean; method: string | null; orders: DeskOrder[] };

/** The orders that wait, for the people who help at /desk. They see nothing else of the dashboard. */
export function Desk({ out }: { out: () => void }) {
  const [data, setData] = useState<DeskData | null>(null), [find, setFind] = useState(""), [asked, setAsked] = useState(""), [said, setSaid] = useState("");
  const load = useCallback(async (term: string) => {
    const r = await fetch("/api/desk", { headers: { "x-find": encodeURIComponent(term) } }).catch(() => null);
    if (r?.status === 401) return out();
    if (!r?.ok) return setSaid("We couldn't reach the shop. Try again.");
    setData((await r.json()) as DeskData); setSaid(""); setAsked(term);
  }, [out]);
  useEffect(() => { void load(""); }, [load]);
  // Never while something is being typed: a fresh list would take it away.
  useEffect(() => { const id = setInterval(() => { if (!document.hidden && !typing()) void load(asked); }, 20_000); return () => clearInterval(id); }, [asked, load]);
  if (!data) return <p className={said ? "co-err" : "quiet"} role="status">{said || "Loading the orders"}</p>;
  return (
    <div className="desk-in">
      {data.practice && <p className="desk-note">This is a practice shop. Orders people place now stay in their own browser, so none arrive here. They will once the shop has its own database and a payment company.</p>}
      <form className="desk-acts" onSubmit={(e) => { e.preventDefault(); void load(find); }}>
        <div className="co-field"><label htmlFor="find">Order number or email</label><input id="find" value={find} onChange={(e) => setFind(e.target.value)} autoComplete="off" spellCheck={false} /></div><button className="btn btn-line">Find</button></form>
      <p className="co-err" role="alert">{said}</p>
      <h2 className="title desk-h">{asked ? "Found" : "Waiting"}: {data.orders.length}</h2>
      {!data.orders.length && <p className="quiet">{asked ? "No order has that number or email." : "Nothing is waiting. New paid orders show up here."}</p>}
      {data.orders.map((o) => <Order key={o.id} o={o} method={data.method} done={() => load(asked)} />)}
    </div>
  );
}
export const typing = () => { const el = document.activeElement; return (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && !!el.value; };

/** One order with everything that can be done to it. `alone`: it has a page of its own, which already says whose it is. */
export function Order({ o, method, done, go, alone }: { o: DeskOrder; method: string | null; done: () => Promise<void> | void; go?: Go; alone?: boolean }) {
  const [said, setSaid] = useState(""), [busy, setBusy] = useState(false), [sure, setSure] = useState<"" | "refund" | "part" | "no">("");
  const act = async (name: string, text = "") => {
    if (busy) return;
    setBusy(true); setSaid("");
    const r = await send("/api/desk", { id: o.id, act: name, text }).catch(() => null);
    setBusy(false);
    if (r?.status === 200) { setSure(""); await done(); } else setSaid(r?.body?.error ?? "We couldn't reach the shop. Check the order before you try again.");
  };
  const left = o.promiseAt ? Math.round((new Date(o.promiseAt).getTime() - Date.now()) / 60_000) : null;
  const span = (m: number) => (Math.abs(m) >= 90 ? `${Math.round(Math.abs(m) / 60)} hours` : `${Math.abs(m)} minutes`);
  const paid = !["pending", "failed", "expired"].includes(o.status);
  return (
    <article className="desk-order" data-alone={alone || undefined}>
      {!alone && <div className="desk-top">
        <div><b>{go ? <button type="button" className="link" onClick={() => go("orders", o.id)}>{o.id}</button> : o.id}</b><small>{o.email}</small></div>
        <div>{planOf(o.plan).label}<small>{[o.total, countryOf(o.country)?.name].filter(Boolean).join(", ")}</small></div>
        <div>{left !== null && ["paid", "preparing"].includes(o.status) ? <span className={left < 15 ? "desk-late" : ""}>{left < 0 ? `${span(left)} late` : `${span(left)} left`}</span> : STATUS[o.status]}{o.paidAt && <small>Paid {ago(String(o.paidAt))}</small>}</div>
      </div>}
      {!alone && o.account && o.account !== o.email && <p>Spotify account: {o.account}</p>}
      {o.hold && <p className="desk-late">On hold. {o.hold}</p>}
      {o.refund && <p className="desk-late">Asked for a refund: {o.refund.reason.replace(/\.$/, "")}. {o.refund.note}</p>}
      {o.status === "paid" && !o.hold && <p className="quiet">Waiting for the buyer to tell us their Spotify email.</p>}
      <div className="desk-do">
      {o.status === "preparing" && !o.hold && (
        <form className="desk-acts" onSubmit={(e) => { e.preventDefault(); void act("deliver", String(new FormData(e.currentTarget).get("text") ?? "")); }}>
          {method === "manual" ? <p>Switch the plan on, then press Deliver.</p> : <div className="co-field"><label htmlFor={`t-${o.id}`}>{method === "link" ? "Activation link" : "Code"}</label><input id={`t-${o.id}`} name="text" autoComplete="off" spellCheck={false} /></div>}
          <button className="btn" disabled={busy}>Deliver</button>
        </form>
      )}
      <div className="desk-more">
        {o.coin && sure && sure !== "no" && <p>Send it from your own crypto account first. Then press yes, and the buyer gets an email.</p>}
        {o.hold && o.status !== "disputed" && <button className="link" onClick={() => void act("release")}>{["paid", "preparing"].includes(o.status) ? "Release from hold" : "Done, take it off the list"}</button>}
        {paid && <button className="link" onClick={() => void act("resend")}>Resend email</button>}
        {paid && o.status !== "refunded" && o.part && (sure === "part" ? <button className="link desk-late" disabled={busy} onClick={() => void act("part")}>{o.coin ? `Yes, I sent ${o.part} in ${o.coin}` : `Yes, send ${o.part} back`}</button> : <button className="link" onClick={() => setSure("part")}>Refund unused time, {o.part}</button>)}
        {paid && o.status !== "refunded" && (sure === "refund" ? <button className="link desk-late" disabled={busy} onClick={() => void act("refund")}>{o.coin ? `Yes, I sent ${o.total} in ${o.coin}` : `Yes, send ${o.total} back`}</button> : <button className="link" onClick={() => setSure("refund")}>{o.part ? "Refund everything" : "Refund"}</button>)}
        {o.refund && sure !== "no" && <button className="link" onClick={() => setSure("no")}>Say no</button>}
      </div>
      </div>
      {o.refund && sure === "no" && (
        <form className="desk-write" onSubmit={(e) => { e.preventDefault(); void act("decline", String(new FormData(e.currentTarget).get("text") ?? "").trim()); }}>
          <div className="co-field co-area"><label htmlFor={`n-${o.id}`}>Why not? The buyer gets this by email</label><textarea id={`n-${o.id}`} name="text" maxLength={2000} /></div>
          <div className="desk-more"><button className="btn" disabled={busy}>Send</button><button type="button" className="link" onClick={() => setSure("")}>Cancel</button></div>
        </form>
      )}
      <p className="co-err" role="alert">{said}</p>
      {!alone && o.log.length > 0 && <p className="desk-log">{o.log.map((l) => `${l.action}, ${l.who}, ${new Date(l.at).toLocaleString()}`).join(". ")}</p>}
    </article>
  );
}
