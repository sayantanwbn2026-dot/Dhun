import { useCallback, useEffect, useState } from "react";
import { send } from "@/shop/api";
import { planOf } from "@/shop/money";
import type { five } from "@/server/measure.server";
import type { deskList } from "@/server/orders.server";
import { desk } from "./state";
import { find } from "./Customers";

export type DeskData = { who: string; owner: boolean; practice: boolean; method: string | null; orders: Awaited<ReturnType<typeof deskList>>; five: Awaited<ReturnType<typeof five>> };
const share = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "None yet");

/** Orders for the main account, inside the editor, and for staff at /desk. `out`: the sign-in has ended. */
export function Orders({ start = "", out, go }: { start?: string; out: () => void; go?: (at: string) => void }) {
  const [data, setData] = useState<DeskData | null>(null), [find, setFind] = useState(start), [asked, setAsked] = useState(start), [said, setSaid] = useState("");
  const load = useCallback(async (term: string) => {
    try { setData(await desk<DeskData>(term)); setSaid(""); setAsked(term); } catch (e) { if ((e as { why?: string }).why === "login") out(); else setSaid("We couldn't reach the shop. Try again."); }
  }, [out]);
  useEffect(() => { setFind(start); void load(start); }, [start, load]);
  // Never while something is being typed: a fresh list would take it away.
  useEffect(() => { const id = setInterval(() => { const el = document.activeElement; if (!document.hidden && !((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.value)) void load(asked); }, 20_000); return () => clearInterval(id); }, [asked, load]);
  if (!data) return <p className={said ? "co-err" : "quiet"} role="status">{said || "Loading the orders"}</p>;
  const f = data.five;
  return (
    <div className="desk-in">
      {data.practice && <p className="desk-note">This is a practice shop. Orders people place now stay in their own browser, so none arrive here. They will once the shop has its own database and a payment company.</p>}
      <form className="desk-acts" onSubmit={(e) => { e.preventDefault(); void load(find); }}>
        <div className="co-field"><label htmlFor="find">Order number or email</label><input id="find" value={find} onChange={(e) => setFind(e.target.value)} autoComplete="off" spellCheck={false} /></div><button className="btn btn-line">Find</button></form>
      <p className="co-err" role="alert">{said}</p>
      <h2 className="title desk-h">{asked ? "Found" : "Waiting"}: {data.orders.length}</h2>
      {!data.orders.length && <p className="quiet">{asked ? "No order has that number or email." : "Nothing is waiting. New paid orders show up here."}</p>}
      {data.orders.map((o) => <Order key={o.id} o={o} method={data.method} done={() => load(asked)} go={go} />)}
      {!asked && <section className="ad-group"><h2>Last 30 days</h2>
        <dl className="desk-five">
          <div><dt>Opened checkout</dt><dd>{f.opened}</dd></div><div><dt>Of those, paid</dt><dd>{share(f.paid, f.opened)}</dd></div>
          <div><dt>Typical time to pay</dt><dd>{f.seconds === null ? "None yet" : `${f.seconds} s`}</dd></div><div><dt>Paid by wallet</dt><dd>{share(f.wallet, f.paid)}</dd></div>
          <div><dt>Declines</dt><dd>{f.declines.length ? f.declines.map((d) => `${d.reason.replace("_", " ")} ${d.n}`).join(", ") : "None yet"}</dd></div>
        </dl>
      </section>}
    </div>
  );
}
function Order({ o, method, done, go }: { o: DeskData["orders"][number]; method: string | null; done: () => Promise<void>; go?: (at: string) => void }) {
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
    <article className="desk-order">
      <div className="desk-top"><b>{o.id}</b><span>{planOf(o.plan).label}, {o.total}{o.country && `, ${o.country}`}</span><span>{o.status[0].toUpperCase() + o.status.slice(1)}</span>{left !== null && o.status !== "delivered" && o.status !== "refunded" && <span className={left < 15 ? "desk-late" : ""}>{left < 0 ? `${span(left)} late` : `${span(left)} left`}</span>}</div>
      <p>{go ? <button type="button" className="link" title="Find this customer" onClick={() => { find(o.email); go("customers"); }}>{o.email}</button> : o.email}{o.account && o.account !== o.email && <>. Spotify account: {o.account}</>}</p>
      {o.hold && <p className="desk-late">On hold. {o.hold}</p>}
      {o.refund && <p className="desk-late">Asked for a refund: {o.refund.reason}. {o.refund.note}</p>}
      {o.status === "paid" && !o.hold && <p className="quiet">Waiting for the buyer to tell us their Spotify email.</p>}
      {o.status === "preparing" && (
        <form className="desk-acts" onSubmit={(e) => { e.preventDefault(); void act("deliver", String(new FormData(e.currentTarget).get("text") ?? "")); }}>
          {method === "manual" ? <p>Switch the plan on, then press Deliver.</p> : <div className="co-field"><label htmlFor={`t-${o.id}`}>{method === "link" ? "Activation link" : "Code"}</label><input id={`t-${o.id}`} name="text" autoComplete="off" spellCheck={false} /></div>}
          <button className="btn" disabled={busy}>Deliver</button>
        </form>
      )}
      <div className="desk-more">
        {o.hold && o.status === "paid" && <button className="link" onClick={() => void act("release")}>Release from hold</button>}
        {paid && <button className="link" onClick={() => void act("resend")}>Resend email</button>}
        {paid && o.status !== "refunded" && o.part && (sure === "part" ? <button className="link desk-late" disabled={busy} onClick={() => void act("part")}>Yes, send {o.part} back</button> : <button className="link" onClick={() => setSure("part")}>Refund unused time, {o.part}</button>)}
        {paid && o.status !== "refunded" && (sure === "refund" ? <button className="link desk-late" disabled={busy} onClick={() => void act("refund")}>Yes, send {o.total} back</button> : <button className="link" onClick={() => setSure("refund")}>{o.part ? "Refund everything" : "Refund"}</button>)}
        {o.refund && sure !== "no" && <button className="link" onClick={() => setSure("no")}>Say no</button>}
      </div>
      {o.refund && sure === "no" && (
        <form className="desk-write" onSubmit={(e) => { e.preventDefault(); void act("decline", String(new FormData(e.currentTarget).get("text") ?? "").trim()); }}>
          <div className="co-field co-area"><label htmlFor={`n-${o.id}`}>Why not? The buyer gets this by email</label><textarea id={`n-${o.id}`} name="text" maxLength={2000} /></div>
          <div className="desk-more"><button className="btn" disabled={busy}>Send</button><button type="button" className="link" onClick={() => setSure("")}>Cancel</button></div>
        </form>
      )}
      <p className="co-err" role="alert">{said}</p>
      {o.log.length > 0 && <p className="desk-log">{o.log.map((l) => `${l.action}, ${l.who}, ${new Date(l.at).toLocaleString()}`).join(". ")}</p>}
    </article>
  );
}
