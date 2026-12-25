import { useEffect, useState } from "react";
import { countryOf } from "@/lib/countries";
import { planOf } from "@/shop/money";
import { SHOP } from "@/config";
import { ago, Head } from "@/admin/parts";
import { dash, reason, shop } from "@/admin/state";
import type { OneOrder, OrderRow, Show } from "@/server/dash.server";
import type { DeskOrder } from "@/server/orders.server";
import { Practice, STATUS, Tabs, Wait, day, moment, sheet, useAsk, useSettled, type Go } from "./bits";
import { Order, typing } from "./Cards";
import { look, now, useNow } from "./state";

const SHOWS: [Show, string][] = [["waiting", "Waiting"], ["all", "Paid"], ["delivered", "Delivered"], ["refunded", "Refunded"], ["disputed", "Disputed"], ["unpaid", "Not paid"]];
const NONE: Record<Show, string> = { waiting: "Nothing is waiting. New paid orders show up here.", all: "Nobody has paid for a plan yet.", delivered: "Nothing has been delivered yet.", refunded: "No order was refunded.", disputed: "Nobody has disputed a payment.", unpaid: "Nobody stopped at the payment in the last 30 days." };
type List = { practice: boolean; waiting: DeskOrder[]; orders: OrderRow[]; total: number };
const TAKE = 50, method = () => SHOP.delivery.method;

/** `sec` is a list, or the number of the one order that is open. */
export function Orders({ sec, go }: { sec: string; go: Go }) {
  return /^[2-9A-Z]{10}$/.test(sec) ? <One key={sec} id={sec} go={go} /> : <Lists show={SHOWS.some(([s]) => s === sec) ? (sec as Show) : "waiting"} go={go} />;
}
function Lists({ show, go }: { show: Show; go: Go }) {
  const { todo } = useNow(), [find, setFind] = useState(() => now.seek), [take, setTake] = useState(TAKE), [busy, setBusy] = useState(false), [bad, setBad] = useState("");
  useEffect(() => { now.seek = ""; }, []);
  const term = useSettled(find), which = term && show === "waiting" ? "all" : show, ask = useAsk<List>({ do: "orders", show: which, find: term, take }), d = ask.data, { again } = ask;
  // Never while something is being typed: a fresh list would take it away.
  useEffect(() => { const id = setInterval(() => { if (!document.hidden && !typing()) again(); }, 20_000); return () => clearInterval(id); }, [again]);
  const done = async () => { again(); await look().catch(() => {}); };
  const all = async () => {
    if (busy) return;
    setBusy(true); setBad("");
    try {
      const rows: OrderRow[] = [];
      for (;;) { const l = await dash<List>({ do: "orders", show: which, find: term, skip: rows.length, take: 1000 }); rows.push(...l.orders); if (!l.orders.length || rows.length >= l.total) break; }
      sheet("orders", [["Order", "Status", "Plan", "Amount", "Currency", "Email", "Country", "Ordered or paid", "Delivered", "Plan ends"], ...rows.map((o) => [o.id, STATUS[o.status], planOf(o.plan).label, (o.amount / 100).toFixed(2), o.currency, o.email, countryOf(o.country)?.name, o.at.slice(0, 10), o.deliveredAt?.slice(0, 10), o.endsAt?.slice(0, 10)])]);
    } catch (e) { setBad(reason(e)); }
    setBusy(false);
  };
  return (
    <>
      <Head title="Orders">{which !== "waiting" && !!d?.total && <button type="button" className="link" disabled={busy} onClick={() => void all()}>{busy ? "Getting the list" : "Download this list"}</button>}</Head>
      <div className="ad-body ad-list-page">
        <div className="ad-find-row">
          <div className="co-field ad-find"><label htmlFor="order-find">Order number or email</label><input id="order-find" type="search" value={find} onChange={(e) => { setTake(TAKE); setFind(e.target.value); }} autoComplete="off" spellCheck={false} /></div>
          <Tabs label="Show" of={SHOWS.map(([k, name]): [Show, string, number?] => [k, name, k === "waiting" ? todo?.waiting : k === "disputed" ? todo?.disputes : undefined])} v={which} set={(k) => { setTake(TAKE); if (k === "waiting") setFind(""); go("orders", k); }} />
        </div>
        {d?.practice && <Practice>This is a practice shop. Orders people place now stay in their own browser, so none arrive here. They will once the shop has its own database and a payment company.</Practice>}
        <Wait ask={ask}>Loading the orders</Wait>
        {bad && <p className="co-err" role="alert">{bad}</p>}
        {d && !d.practice && (which === "waiting"
          ? d.waiting.length ? <div className="da-cards" data-stale={ask.stale || undefined}>{d.waiting.map((o) => <Order key={o.id} o={o} method={method()} done={done} go={go} />)}</div> : <p className="ad-none">{NONE.waiting}</p>
          : d.orders.length ? <div data-stale={ask.stale || undefined}><Rows list={d.orders} go={go} />{d.total > d.orders.length && <button type="button" className="ad-add da-more" onClick={() => setTake(Math.min(take + 100, 1000))}>Show more. {d.total - d.orders.length} left</button>}</div>
          : <p className="ad-none">{term ? "No order has that number or email." : NONE[which]}</p>)}
      </div>
    </>
  );
}
/** `same`: all of one buyer, so their address isn't said again on every line. */
const Rows = ({ list, go, same }: { list: OrderRow[]; go: Go; same?: boolean }) => (
  <ul className="ad-table-list">{list.map((o) => (
    <li key={o.id}><button type="button" onClick={() => go("orders", o.id)}>
      <span><b>{same ? o.id : o.email}</b>{!same && <small>{o.id}</small>}</span>
      <span>{planOf(o.plan).label}<small>{o.total}{countryOf(o.country) && `, ${countryOf(o.country)!.name}`}</small></span>
      <span>{o.paidAt ? "Paid" : "Tried"} {ago(o.at)}<small>{o.endsAt && o.status === "delivered" ? `${Date.parse(o.endsAt) > Date.now() ? "Ends" : "Ended"} ${day(o.endsAt)}` : ""}</small></span>
      <span className="ad-marks"><i data-bad={["disputed", "refunded", "failed"].includes(o.status) || undefined} data-act={["paid", "preparing"].includes(o.status) || undefined}>{STATUS[o.status]}</i></span>
    </button></li>))}</ul>
);

/* ---------- one order ---------- */
const MAIL: Record<string, string> = { receipt: "The receipt", delivered: "The plan", delayed: "A note that it's late", refunded: "The refund", refund_asked: "That we have the refund request", refund_no: "The answer about the refund", reminder: "The reminder that it ends" };
const MONEY = { requested: "waiting for your answer", sent: "sent back", declined: "you said no" };
/** Everything that happened, in one line of time. */
function story(d: OneOrder) {
  const t = d.times, out: { at: string; text: string; who?: string; bad?: boolean }[] = [{ at: t.ordered!, text: "Ordered" }];
  if (t.paid) out.push({ at: t.paid, text: d.pay ? `Paid with ${d.pay}` : "Paid" });
  for (const m of d.mails) out.push({ at: m.at, text: `Email: ${MAIL[m.kind] ?? m.kind}${m.state === "sent" ? "" : m.state === "going" ? ", on its way" : ", couldn't be sent"}`, bad: m.state === "failed" });
  for (const m of d.money) if (m.status !== "sent") out.push({ at: m.at, text: `Asked for ${m.total} back: ${m.reason.replace(/\.$/, "")}${m.note ? `. ${m.note}` : ""}. ${MONEY[m.status][0].toUpperCase()}${MONEY[m.status].slice(1)}.`, bad: m.status === "requested" });
  for (const l of d.card.log) out.push({ at: String(l.at), text: l.action, who: l.who });
  if (t.refunded && !d.card.log.some((l) => l.action.startsWith("Refunded"))) out.push({ at: t.refunded, text: "Refunded", bad: true });
  if (t.ends && Date.parse(t.ends) < Date.now()) out.push({ at: t.ends, text: "The plan ended" });
  return out.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
function One({ id, go }: { id: string; go: Go }) {
  const ask = useAsk<OneOrder>({ do: "order", id }), d = ask.data, [bad, setBad] = useState("");
  const back = () => go("orders", d && ["paid", "preparing"].includes(d.card.status) ? "waiting" : "all");
  if (!d) return <><Head title={id} back={() => go("orders")} to="Orders" /><div className="ad-body">{ask.bad ? <p className="ad-none">{ask.bad.includes("didn't work") ? "There is no order with this number. Orders nobody paid for are removed after 30 days." : ask.bad}</p> : <p className="ad-none" role="status">Opening the order</p>}</div></>;
  const o = d.card, done = async () => { ask.again(); await look().catch(() => {}); };
  const write = async () => { try { go("chats", (await shop<{ id: string }>({ do: "with", person: d.person })).id); } catch (e) { setBad(reason(e)); } };
  return (
    <>
      <Head title={id} back={back} to="Orders">{d.person ? <button type="button" className="btn btn-line" onClick={() => void write()}>Write to them</button> : <a className="btn btn-line" href={`mailto:${encodeURIComponent(o.email).replace("%40", "@")}?subject=${encodeURIComponent(`Your order ${id}`)}`}>Email them</a>}</Head>
      <div className="ad-body ad-person">
        {bad && <p className="co-err" role="alert">{bad}</p>}
        <dl className="ad-facts">
          <div><dt>Buyer</dt><dd>{d.person ? <button type="button" className="link" onClick={() => go("customers", d.person!)}>{o.email}</button> : o.email}</dd></div>
          <div><dt>Status</dt><dd>{STATUS[o.status]}{!d.times.paid && d.declines > 0 && `, declined ${d.declines === 1 ? "once" : `${d.declines} times`}`}</dd></div>
          <div><dt>Plan</dt><dd>{planOf(o.plan).label}, {o.total}</dd></div>
          <div><dt>Spotify account</dt><dd>{o.account ?? (d.times.delivered ? "Not kept" : "Not given")}</dd></div>
          <div><dt>Country</dt><dd>{countryOf(o.country)?.name ?? "Not known"}</dd></div>
          <div><dt>{d.times.ends && Date.parse(d.times.ends) < Date.now() ? "Ended" : "Ends"}</dt><dd>{d.times.ends ? day(d.times.ends) : "Starts when it's delivered"}</dd></div>
        </dl>
        {d.times.paid && o.status !== "refunded" && <section className="ad-group"><h2>What you can do</h2><Order o={o} method={method()} done={done} alone /></section>}
        <section className="ad-group"><h2>What happened</h2>
          <ol className="da-story">{story(d).map((s, i) => <li key={i} data-bad={s.bad || undefined}><time dateTime={s.at}>{moment(s.at)}</time><p>{s.text}{s.who && <small>{s.who}</small>}</p></li>)}</ol>
        </section>
        {d.others.length > 0 && <section className="ad-group"><h2>Their other orders</h2><Rows list={d.others} go={go} same /></section>}
      </div>
    </>
  );
}
