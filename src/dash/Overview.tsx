import { useState } from "react";
import type { PlanId } from "@/config";
import { Choice } from "@/admin/Fields";
import { Head } from "@/admin/parts";
import { countryOf } from "@/lib/countries";
import { planOf, price } from "@/shop/money";
import type { Look, Part, Range, Sum, Todo } from "@/server/dash.server";
import { BEFORE, PLAN_LIST, Practice, RANGES, TZ, Tabs, Wait, count, share, sheet, useAsk, type Go } from "./bits";
import { Chart } from "./Chart";
import { useNow } from "./state";

/** What is chosen stays chosen while the dashboard is open. */
const was = { range: "30" as Range, plan: null as PlanId | null, country: null as string | null, currency: undefined as string | undefined, pick: "money" as "money" | "n", by: "plans" as "plans" | "places" | "ways" };

/** Everything that waits for a person, and where it is dealt with. */
const JOBS = (t: Todo): [n: number, text: string, at: string, sec: string, late: boolean][] => [
  [t.unread, t.unread === 1 ? "chat to answer" : "chats to answer", "chats", "", false],
  [t.deliver, t.deliver === 1 ? "order to deliver" : "orders to deliver", "orders", "waiting", false],
  [t.late, t.late === 1 ? "order is late" : "orders are late", "orders", "waiting", true],
  [t.refunds, t.refunds === 1 ? "refund request" : "refund requests", "orders", "waiting", false],
  [t.held, t.held === 1 ? "order on hold" : "orders on hold", "orders", "waiting", false],
  [t.disputes, t.disputes === 1 ? "disputed payment" : "disputed payments", "orders", "disputed", true],
  [t.account, `${t.account === 1 ? "order waits" : "orders wait"} for a Spotify email`, "orders", "waiting", false],
  [t.ending, t.ending === 1 ? "plan ends this week" : "plans end this week", "renewals", "", false],
  [t.low.length, `${t.low.length === 1 ? "plan" : "plans"} ${t.low.some((l) => !l.left) ? "out of" : "low on"} codes`, "codes", "", t.low.some((l) => !l.left)],
  [t.unsent, t.unsent === 1 ? "email didn't go out" : "emails didn't go out", "orders", "all", true],
];

export function Overview({ go }: { go: Go }) {
  const { todo } = useNow(), [f, setF] = useState({ ...was }), set = (p: Partial<typeof was>) => setF((o) => Object.assign(was, { ...o, ...p }) && { ...o, ...p });
  const ask = useAsk<Look>({ do: "look", range: f.range, tz: TZ, plan: f.plan, country: f.country, currency: f.currency }, 60_000), d = ask.data;
  const [bell, setBell] = useState(() => ("Notification" in window ? Notification.permission : "denied"));
  const jobs = todo ? JOBS(todo).filter(([n]) => n > 0) : [], cur = d?.currency ?? "USD", money = (n: number) => price(n, cur);
  const short = (n: number) => new Intl.NumberFormat("en", { style: "currency", currency: cur, currencyDisplay: "narrowSymbol", notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: n < 1000 && n % 100 ? 2 : 1 }).format(n / 100);
  const by: Record<typeof was.by, [string, (k: string) => string]> = { plans: ["Plan", (k) => planOf(k as PlanId)?.label ?? k], places: ["Country", (k) => countryOf(k)?.name ?? "Not known"], ways: ["Paid with", (k) => (k ? k[0].toUpperCase() + k.slice(1) : "Not known")] };
  const report = () => {
    if (!d) return;
    const plain = (n: number) => (n / 100).toFixed(2), row = (name: string, s: Sum) => [name, s.n, plain(s.money), s.back, s.fought];
    sheet(`report-${f.range}`, [["What", "Orders", `Revenue in ${cur}`, "Refunded", "Disputed"], row("These days", d.now), row(BEFORE[f.range][0].toUpperCase() + BEFORE[f.range].slice(1), d.before), [],
      ...(["plans", "places", "ways"] as const).flatMap((k) => [[by[k][0], "Orders", `Revenue in ${cur}`, "Refunded", "Disputed"], ...d[k].map((p) => row(by[k][1](p.key), p)), []]),
      [d.step === "hour" ? "Hour" : d.step === "month" ? "Month" : "Day", "Orders", `Revenue in ${cur}`], ...d.points.filter((p) => p.n !== null).map((p) => [d.step === "hour" ? p.at.replace("T", " ") : p.at.slice(0, d.step === "month" ? 7 : 10), p.n, plain(p.money ?? 0)])]);
  };
  return (
    <>
      <Head title="Overview">{!!d?.now.n && <button type="button" className="link" onClick={report}>Download this report</button>}</Head>
      <div className="ad-body da-page">
        {todo?.practice && <Practice>This is a practice shop, so there are no orders to count. The numbers start once the shop has its own database and a payment company. Chats and customers already work.</Practice>}
        <section aria-label="Waiting for you" className="da-jobs">
          {todo && (jobs.length ? <ul>{jobs.map(([n, text, at, sec, late]) => <li key={text}><button type="button" data-late={late || undefined} onClick={() => go(at, sec)}><b>{n}</b><span>{text}</span></button></li>)}</ul> : <p>Nothing is waiting for you.</p>)}
          {bell === "default" && <button type="button" className="link" onClick={() => void Notification.requestPermission().then(setBell)}>Tell me about new orders and chats</button>}
        </section>
        <div className="da-filters">
          <Tabs label="Days" of={RANGES} v={f.range} set={(range) => set({ range })} />
          <div>
            <Choice label="Plan" v={f.plan} of={PLAN_LIST()} set={(plan) => set({ plan })} />
            <Choice label="Country" v={f.country} of={[[null, "Every country"], ...(d?.countries ?? (f.country ? [f.country] : [])).map((c): [string, string] => [c, countryOf(c)?.name ?? c])]} set={(country) => set({ country })} />
            {!!d && d.currencies.length > 1 && <Choice label="Paid in" v={d.currency as string} of={d.currencies.map((c): [string, string] => [c, c])} set={(currency) => set({ currency })} />}
          </div>
        </div>
        <Wait ask={ask}>Adding up the numbers</Wait>
        {d && (
          <div className="da-numbers" data-stale={ask.stale || undefined} aria-busy={ask.stale}>
            <dl className="da-tiles">
              <div><dt>Revenue</dt><dd>{money(d.now.money)}</dd><dd><Change now={d.now.money} before={d.before.money} than={BEFORE[f.range]} say={money} /></dd></div>
              <div><dt>Orders</dt><dd>{d.now.n.toLocaleString("en")}</dd><dd><Change now={d.now.n} before={d.before.n} than={BEFORE[f.range]} say={(n) => n.toLocaleString("en")} /></dd></div>
              <div><dt>Refunded</dt><dd>{share(d.now.back, d.now.n)}</dd><dd>{count(d.now.back, "order")}. {share(d.before.back, d.before.n)} {BEFORE[f.range]}</dd></div>
              <div><dt>Disputed</dt><dd>{share(d.now.fought, d.now.n)}</dd><dd>{count(d.now.fought, "order")}. {share(d.before.fought, d.before.n)} {BEFORE[f.range]}</dd></div>
            </dl>
            <section className="ad-group"><header className="da-top"><h2>Sales over time</h2><Tabs label="Show" of={[["money", "Revenue"], ["n", "Orders"]]} v={f.pick} set={(pick) => set({ pick })} /></header>
              <Chart points={d.points} step={d.step} name={f.pick === "money" ? "Revenue" : "Orders"} before={BEFORE[f.range]} pick={f.pick} value={f.pick === "money" ? money : (n) => count(n, "order")} axis={f.pick === "money" ? short : (n) => n.toLocaleString("en")} />
            </section>
            <section className="ad-group"><header className="da-top"><h2>Where it comes from</h2><Tabs label="Split by" of={[["plans", "Plan"], ["places", "Country"], ["ways", "Paid with"]]} v={f.by} set={(by) => set({ by })} /></header>
              <Split head={by[f.by][0]} name={by[f.by][1]} rows={d[f.by]} all={d.now} money={money} />
            </section>
          </div>
        )}
      </div>
    </>
  );
}

function Change({ now, before, than, say }: { now: number; before: number; than: string; say: (n: number) => string }) {
  if (!before) return <>{now ? `Nothing ${than}` : `None ${than} either`}</>;
  const d = now - before;
  if (!d) return <>Same as {than}</>;
  return <><svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true" data-down={d < 0 || undefined}><path d="M5 9V1.5M1.5 5L5 1.5 8.5 5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>{before >= 1 && Math.abs(d) / before < 10 ? `${Math.max(1, Math.round((Math.abs(d) / before) * 100))}%` : say(Math.abs(d))} {d > 0 ? "more" : "less"} than {than}</>;
}

/** The share of the money as a thin bar under each name, with the exact numbers beside it. */
function Split({ head, name, rows, all, money }: { head: string; name: (k: string) => string; rows: Part[]; all: Sum; money: (n: number) => string }) {
  const [more, setMore] = useState(false), most = Math.max(1, ...rows.map((r) => r.money));
  if (!rows.length) return <p className="ad-tip">Nothing was sold in these days.</p>;
  return (
    <>
      <div className="da-table-box" tabIndex={0} role="region" aria-label="Where it comes from">
        <table className="da-table da-split"><thead><tr><th scope="col">{head}</th><th scope="col">Revenue</th><th scope="col">Share</th><th scope="col">Orders</th><th scope="col">Refunded</th></tr></thead>
          <tbody>{(more ? rows : rows.slice(0, 8)).map((r) => <tr key={r.key}><th scope="row"><span>{name(r.key)}</span><i style={{ width: `${(r.money / most) * 100}%` }} /></th><td>{money(r.money)}</td><td>{share(r.money, all.money)}</td><td>{r.n.toLocaleString("en")}</td><td>{share(r.back, r.n)}</td></tr>)}</tbody></table>
      </div>
      {rows.length > 8 && !more && <button type="button" className="ad-add" onClick={() => setMore(true)}>Show all {rows.length}</button>}
    </>
  );
}
