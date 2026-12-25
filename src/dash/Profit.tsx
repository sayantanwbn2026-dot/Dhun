import { useEffect, useId, useState, type FormEvent } from "react";
import { SHOP, type CurrencyCode, type PlanId } from "@/config";
import { Choice } from "@/admin/Fields";
import { Head } from "@/admin/parts";
import { dash, reason, say } from "@/admin/state";
import { currencies, planOf, price } from "@/shop/money";
import type { Cost, Kept, Range, Sold } from "@/server/dash.server";
import { Practice, RANGES, TZ, Tabs, Wait, count, sheet, useAsk } from "./bits";

type Got = { practice: boolean; currency: CurrencyCode | null; currencies: CurrencyCode[]; sold: Sold[] };
const EMPTY: Cost = { monthly: null, quarterly: null, yearly: null, percent: 0, fixed: 0 };
/** "4.50" to 450. Empty is not known yet, which is something else than nothing. */
const minor = (t: string) => { const n = t.trim().replace(",", "."); return !n ? null : /^\d{1,5}(\.\d{1,2})?$/.test(n) ? Math.round(Number(n) * 100) : NaN; };
const typed = (n: number | null) => (n === null ? "" : (n / 100).toFixed(2));
/** The database keeps the parts in an order of its own, which would make an unchanged form look changed. */
const inOrder = (c: Cost | undefined): Cost | null => c ? { monthly: c.monthly, quarterly: c.quarterly, yearly: c.yearly, percent: c.percent, fixed: c.fixed } : null;
const fee = (c: Cost, money: number, n: number) => Math.round((money * c.percent) / 100) + c.fixed * n;

/** What is left of the money that came in. The costs are the owner's own numbers, and nothing is guessed when one is missing. */
export function Profit() {
  const [range, setRange] = useState<Range>("30"), [cur, setCur] = useState<CurrencyCode | undefined>(undefined);
  const kept = useAsk<{ kept: Kept }>({ do: "kept" }), ask = useAsk<Got>({ do: "sold", range, tz: TZ, currency: cur }), d = ask.data, costs = kept.data?.kept.costs ?? {};
  const all = [...new Set([...(d?.currencies ?? []), ...currencies()])], c = (cur ?? d?.currency ?? all[0] ?? "USD") as CurrencyCode, cost = inOrder(costs[c]), money = (n: number) => price(n, c);
  const rows = SHOP.plans.map((p) => {
    const s = d?.sold.find((x) => x.plan === p.id) ?? { plan: p.id, n: 0, money: 0, back: 0, delivered: 0 }, each = cost?.[p.id] ?? null, spent = each === null ? null : each * s.delivered, fees = cost ? fee(cost, s.money, s.n) : 0;
    return { ...s, label: p.label, spent, fees, left: spent === null ? (s.n ? null : 0) : s.money - s.back - spent - fees };
  }), sold = rows.filter((r) => r.n), missing = sold.filter((r) => r.left === null), sum = (f: (r: (typeof rows)[number]) => number) => sold.reduce((t, r) => t + f(r), 0), left = missing.length ? null : sum((r) => r.left!);
  return (
    <>
      <Head title="Profit">{sold.length > 0 && <button type="button" className="link" onClick={() => sheet(`profit-${range}`, [["Plan", "Sold", `Money in, ${c}`, "Sent back", "What the plans cost", "Payment fees", "Profit"], ...sold.map((r) => [r.label, r.n, ...[r.money, r.back, r.spent, r.fees, r.left].map((n) => (n === null ? "" : (n / 100).toFixed(2)))])])}>Download this report</button>}</Head>
      <div className="ad-body da-page">
        <div className="da-filters"><Tabs label="Days" of={RANGES} v={range} set={setRange} />{all.length > 1 && <div><Choice label="Paid in" v={c} of={all.map((x): [CurrencyCode, string] => [x, x])} set={setCur} /></div>}</div>
        {d?.practice && <Practice>This is a practice shop, so nothing has been sold yet. You can already fill in your costs below.</Practice>}
        <Wait ask={ask}>Adding up the money</Wait>
        {d && (
          <div className="da-numbers" data-stale={ask.stale || undefined}>
            <dl className="da-tiles">
              <div><dt>Profit</dt><dd>{left === null ? "Not known yet" : money(left)}</dd><dd>{left === null ? `Add what ${missing.map((r) => r.label.toLowerCase()).join(" and ")} costs you, below.` : sum((r) => r.money) ? `${Math.round((left / sum((r) => r.money)) * 100)}% of the money that came in` : "Nothing was sold in these days"}</dd></div>
              <div><dt>Money in</dt><dd>{money(sum((r) => r.money))}</dd><dd>{count(sum((r) => r.n), "order")}</dd></div>
              <div><dt>Sent back</dt><dd>{money(sum((r) => r.back))}</dd><dd>Refunds on these orders</dd></div>
              <div><dt>Costs and fees</dt><dd>{money(sum((r) => (r.spent ?? 0) + r.fees))}</dd><dd>{missing.length ? "Not complete yet" : "Plans and payment fees"}</dd></div>
            </dl>
            {sold.length > 0 && <section className="ad-group"><h2>By plan</h2>
              <div className="da-table-box" tabIndex={0} role="region" aria-label="Profit by plan"><table className="da-table da-sum"><thead><tr><th scope="col"><span className="sr-only">What</span></th>{sold.map((r) => <th scope="col" key={r.plan}>{r.label}</th>)}</tr></thead>
                <tbody>{([["Sold", (r) => r.n.toLocaleString("en")], ["Money in", (r) => money(r.money)], ["Sent back", (r) => money(r.back)], ["Plans cost", (r) => (r.spent === null ? "Not set" : money(r.spent))], ["Fees", (r) => money(r.fees)], ["Profit", (r) => (r.left === null ? "Not known" : money(r.left))]] as [string, (r: (typeof sold)[number]) => string][]).map(([name, of]) => <tr key={name}><th scope="row">{name}</th>{sold.map((r) => <td key={r.plan}>{of(r)}</td>)}</tr>)}</tbody></table></div>
            </section>}
          </div>
        )}
        <Wait ask={kept}>Loading your costs</Wait>
        {kept.data && <Costs key={c} c={c} v={cost ?? EMPTY} save={async (v) => { await dash({ do: "costs", costs: { ...costs, [c]: v } }); kept.again(); say("Saved."); }} />}
      </div>
    </>
  );
}

function Costs({ c, v, save }: { c: CurrencyCode; v: Cost; save: (v: Cost) => Promise<void> }) {
  const id = useId(), from = () => ({ monthly: typed(v.monthly), quarterly: typed(v.quarterly), yearly: typed(v.yearly), percent: v.percent ? String(v.percent) : "", fixed: v.fixed ? typed(v.fixed) : "" });
  const [t, setT] = useState(from), [bad, setBad] = useState(""), [busy, setBusy] = useState(false), money = (n: number) => price(n, c), key = JSON.stringify(v);
  useEffect(() => setT(from()), [key]);
  const percent = t.percent.trim() ? Number(t.percent.replace(",", ".")) : 0, now: Cost = { monthly: minor(t.monthly), quarterly: minor(t.quarterly), yearly: minor(t.yearly), percent, fixed: minor(t.fixed) ?? 0 };
  const wrong = [now.monthly, now.quarterly, now.yearly, now.fixed].some((n) => Number.isNaN(n)) || !(percent >= 0 && percent <= 100), same = !wrong && JSON.stringify(now) === JSON.stringify(v);
  const go = async (e: FormEvent) => { e.preventDefault(); if (busy) return; if (wrong) return setBad("Use plain numbers, such as 4.50."); setBusy(true); setBad(""); try { await save(now); } catch (x) { setBad(reason(x)); } setBusy(false); };
  const box = (k: keyof typeof t, label: string, hint: string) => <div className="co-field"><label htmlFor={`${id}${k}`}>{label}</label><input id={`${id}${k}`} inputMode="decimal" autoComplete="off" placeholder={hint} value={t[k]} onChange={(e) => setT({ ...t, [k]: e.target.value })} /></div>;
  const keep = (p: PlanId) => { const at = planOf(p).price[c], each = now[p]; if (at === null || at === undefined) return "No price set yet"; if (wrong || each === null) return `Sells for ${money(at)}`; const left = at - each - fee(now, at, 1); return left > 0 ? `You keep ${money(left)} of ${money(at)}, ${Math.round((left / at) * 100)}%` : left ? `You lose ${money(-left)} on each one` : "You keep nothing"; };
  return (
    <section className="ad-group"><h2>What it costs you</h2><p className="ad-tip">In {c}. Only you see these. The profit above counts one for every plan that was delivered.</p>
      <form className="da-costs" onSubmit={go}>
        <div>{SHOP.plans.map((p) => <div key={p.id}>{box(p.id, `${p.label} costs you`, "0.00")}<p className="ad-tip">{keep(p.id)}</p></div>)}</div>
        <div><div>{box("percent", "Payment company takes, in %", "0")}<p className="ad-tip">Of every payment</p></div><div>{box("fixed", "And on top, each time", "0.00")}<p className="ad-tip">A fixed amount for every payment</p></div></div>
        {bad && <p className="co-err" role="alert">{bad}</p>}
        {!same && <button className="btn" disabled={busy}>Save the costs</button>}
      </form>
    </section>
  );
}
