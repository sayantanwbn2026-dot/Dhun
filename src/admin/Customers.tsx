import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { SHOP } from "@/config";
import { countryOf } from "@/lib/countries";
import { planOf } from "@/shop/money";
import type { Buyer, People, Person, PersonOrder, PersonRow, Show } from "@/server/shop.server";
import { Sure, ago } from "./Dialogs";
import { Head } from "./PageEditor";
import { reason, say, shop, st } from "./state";

const TAKE = 50;
const day = (d: string | Date) => new Date(d).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" });
const place = (p: { city: string | null; country: string | null }) => [p.city, countryOf(p.country)?.name].filter(Boolean).join(", ");
const WAYS: Record<string, string> = { email: "Email and password", google: "Google" };

function save(name: string, type: string, text: string) {
  const a = document.createElement("a"), url = URL.createObjectURL(new Blob([text], { type }));
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
/** A cell that starts like a sum would be worked out by Excel, so it is made plain text first. Phone numbers are checked when they are saved. */
export const cell = (v: unknown) => { const s = String(v ?? ""); return `"${(/^[=+\-@\t\r]/.test(s) && !/^\+\d{7,15}$/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };

type Tab = Show | "guests";
export function Customers({ id, go }: { id: string; go: (at: string, sec?: string) => void }) {
  return id ? <One key={id} id={id} go={go} /> : <List go={go} />;
}
/** What was being looked at, so coming back from one customer finds the same list. */
const was = { tab: "all" as Tab, find: "", label: "" };
/** Opens the list on one address, from their order. */
export const find = (email: string) => { Object.assign(was, { tab: "all", find: email, label: "" }); };

function List({ go }: { go: (at: string, sec?: string) => void }) {
  const [tab, setTab] = useState<Tab>(was.tab), [find, setFind] = useState(was.find), [label, setLabel] = useState(was.label), [take, setTake] = useState(TAKE), [list, setList] = useState<People | null>(null), [guests, setGuests] = useState<{ practice: boolean; buyers: Buyer[] } | null>(null), [bad, setBad] = useState(""), [busy, setBusy] = useState(false);
  Object.assign(was, { tab, find, label });
  const load = useCallback(async () => {
    try {
      if (tab === "guests") setGuests(await shop({ do: "buyers", find }));
      else setList((await shop<{ list: People }>({ do: "people", find, show: tab, label, take })).list);
      setBad("");
    } catch (e) { setBad(reason(e)); }
  }, [tab, find, label, take]);
  useEffect(() => { const t = setTimeout(() => void load(), find ? 250 : 0); return () => clearTimeout(t); }, [load, find]);
  const all = async () => {
    if (busy || tab === "guests") return;
    setBusy(true);
    try {
      const rows: PersonRow[] = [];
      for (;;) { const { list: l } = await shop<{ list: People }>({ do: "people", find, show: tab, label, skip: rows.length, take: 1000 }); rows.push(...l.people); if (!l.people.length || rows.length >= l.total) break; }
      const head = ["Name", "Email", "Phone", "City", "Country", "Joined", "Last signed in", "Labels", "Blocked"];
      save(`${SHOP.brand.toLowerCase()}-customers.csv`, "text/csv;charset=utf-8", `\ufeff${[head, ...rows.map((p) => [p.name, p.email, p.phone, p.city, countryOf(p.country)?.name, p.created_at.slice(0, 10), p.last_in?.slice(0, 10), p.labels.join(", "), p.blocked ? "Yes" : ""])].map((r) => r.map(cell).join(",")).join("\r\n")}`);
    } catch (e) { setBad(reason(e)); }
    setBusy(false);
  };
  const c = list?.counts, tabs: [Tab, string, number?][] = [["all", "All", c?.all], ["new", "New this month", c?.new], ["unfinished", "Not finished", c?.unfinished], ["blocked", "Blocked", c?.blocked], ["guests", "Bought without an account"]];
  return (
    <>
      <Head title="Customers">{tab !== "guests" && !!list?.total && <button type="button" className="link" disabled={busy} onClick={() => void all()}>{busy ? "Getting the list" : "Download this list"}</button>}</Head>
      <div className="ad-body ad-list-page">
        <div className="ad-find-row">
          <div className="co-field ad-find"><label htmlFor="who">{tab === "guests" ? "Email" : "Name, email, phone, city, note or label"}</label><input id="who" type="search" value={find} onChange={(e) => { setTake(TAKE); setFind(e.target.value); }} autoComplete="off" spellCheck={false} /></div>
          <div className="ad-tabs" role="group" aria-label="Show">{tabs.map(([k, name, n]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => { setTake(TAKE); setTab(k); }}>{name}{n !== undefined && <span> {n}</span>}</button>)}</div>
        </div>
        {tab !== "guests" && !!list?.labels.length && <div className="ad-labels" role="group" aria-label="Label">{list.labels.map((l) => <button key={l} type="button" aria-pressed={label === l} onClick={() => { setTake(TAKE); setLabel(label === l ? "" : l); }}>{l}</button>)}</div>}
        {bad && <p className="co-err" role="alert">{bad} <button type="button" className="link" onClick={() => void load()}>Try again</button></p>}
        {tab === "guests" ? guests && (guests.buyers.length ? <ul className="ad-table-list">{guests.buyers.map((b) => <li key={b.email}><button type="button" onClick={() => { st.seek = b.email; go("orders"); }}><b>{b.email}</b><span>{b.n === 1 ? "1 order" : `${b.n} orders`}</span><span>{countryOf(b.country)?.name}</span><span>Last {day(b.last)}</span></button></li>)}</ul>
          : <p className="ad-none">{guests.practice ? "This is a practice shop, so nobody has really bought anything yet." : find ? "Nobody matches that." : "Everyone who bought has an account."}</p>)
        : !list ? !bad && <p className="ad-none">Loading the customers</p> : !list.people.length ? <p className="ad-none">{find || label ? "Nobody matches that." : tab === "all" ? "Nobody has made an account yet." : tab === "blocked" ? "Nobody is blocked." : tab === "new" ? "Nobody new in the last 30 days." : "Everyone has finished signing up."}</p>
        : <>
          <ul className="ad-table-list">{list.people.map((p) => (
            <li key={p.id}><button type="button" onClick={() => go("customers", p.id)}>
              <span><b>{p.name ?? "Hasn't finished signing up"}</b><small>{p.email}</small></span>
              <span>{place(p) || "No place yet"}<small>{p.phone ?? "No phone number yet"}</small></span>
              <span>{p.last_in ? `Seen ${ago(p.last_in)}` : "Never signed in"}<small>Joined {day(p.created_at)}</small></span>
              <span className="ad-marks">{p.blocked && <i data-bad="">Blocked</i>}{p.labels.map((l) => <i key={l}>{l}</i>)}{p.noted && <i>Note</i>}</span>
            </button></li>))}</ul>
          {list.total > list.people.length && <button type="button" className="ad-add" onClick={() => setTake(Math.min(take + 100, 1000))}>Show more. {list.total - list.people.length} left</button>}
        </>}
      </div>
    </>
  );
}

const Fact = ({ name, children }: { name: string; children: ReactNode }) => <div><dt>{name}</dt><dd>{children}</dd></div>;
function One({ id, go }: { id: string; go: (at: string, sec?: string) => void }) {
  const [d, setD] = useState<{ person: Person; orders: PersonOrder[]; practice: boolean } | null>(null), [bad, setBad] = useState(""), [sure, setSure] = useState<"" | "block" | "erase" | "leave">("");
  const load = useCallback(async () => { try { setD(await shop({ do: "person", id })); setBad(""); } catch (e) { setBad(reason(e)); } }, [id]);
  useEffect(() => { void load(); }, [load]);
  const back = () => go("customers");
  if (!d) return <><Head title="Customer" back={back} to="Customers" /><p className="ad-none" role="status">{bad || "Loading"}</p></>;
  const p = d.person, name = p.name ?? p.email;
  const write = async () => { try { go("chats", (await shop<{ id: string }>({ do: "with", person: id })).id); } catch (e) { setBad(reason(e)); } };
  const copy = async () => {
    try {
      const chat = p.chat ? (await shop<{ chat: { messages: { us: boolean; text: string; at: string }[] } }>({ do: "chat", id: p.chat })).chat.messages : [];
      const { id: _, chat: __, ...details } = p;
      save(`${SHOP.brand.toLowerCase()}-${p.email.replace(/[^\w.-]+/g, "-")}.json`, "application/json", JSON.stringify({ shop: SHOP.brand, made: new Date().toISOString(), details, orders: d.orders, chat: chat.map((m) => ({ from: m.us ? SHOP.brand : name, at: m.at, text: m.text })) }, null, 2));
    } catch (e) { setBad(reason(e)); }
  };
  return (
    <>
      <Head title={name} back={back} to="Customers"><button type="button" className="btn" onClick={() => void write()}>Write to them</button></Head>
      <div className="ad-body ad-person">
        {bad && <p className="co-err" role="alert">{bad}</p>}
        {p.blocked && <p className="ad-note">Blocked. They can't sign in. <button type="button" className="link" onClick={async () => { try { await shop({ do: "block", id, on: false }); await load(); say("They can sign in again."); } catch (e) { setBad(reason(e)); } }}>Let them back in</button></p>}
        <dl className="ad-facts">
          <Fact name="Email"><a className="link" href={`mailto:${encodeURIComponent(p.email).replace("%40", "@")}`}>{p.email}</a></Fact>
          <Fact name="Phone">{p.phone ? <a className="link" href={`tel:${p.phone}`}>{p.phone}</a> : "Not given yet"}</Fact>
          <Fact name="Lives in">{place(p) || "Not given yet"}</Fact>
          <Fact name="Joined">{day(p.created_at)}</Fact>
          <Fact name="Last signed in">{p.last_in ? ago(p.last_in).replace(/^j/, "J") : "Never"}{p.signed_in > 0 && `. Signed in on ${p.signed_in === 1 ? "1 device" : `${p.signed_in} devices`}`}</Fact>
          <Fact name="Signs in with">{p.ways.map((x) => WAYS[x] ?? x).join(" and ") || "Nothing yet"}</Fact>
        </dl>
        <section className="ad-group"><h2>Orders</h2>
          {d.orders.length ? <ul className="ad-table-list">{d.orders.map((o) => <li key={o.id}><button type="button" onClick={() => { st.seek = o.id; go("orders"); }}><span><b>{o.id}</b><small>{planOf(o.plan).label}, {o.total}</small></span><span>{o.status[0].toUpperCase() + o.status.slice(1)}<small>Paid {day(o.paidAt)}</small></span><span>{o.endsAt ? <>Ends {day(o.endsAt)}</> : ""}</span></button></li>)}</ul>
            : <p className="ad-tip">{d.practice ? "None. This is a practice shop, so orders stay in the buyer's own browser." : "They haven't bought anything yet."}</p>}
        </section>
        <Notes key={id} p={p} onSaved={(note, labels) => setD({ ...d, person: { ...p, note, labels } })} />
        <section className="ad-group"><h2>Their account</h2>
          <div className="ad-acts">
            <button type="button" className="link" onClick={() => void copy()}>Download what we hold about them</button>
            {p.signed_in > 0 && <button type="button" className="link" onClick={() => setSure("leave")}>Sign them out everywhere</button>}
            {!p.blocked && <button type="button" className="link" onClick={() => setSure("block")}>Block</button>}
            <button type="button" className="link" onClick={() => setSure("erase")}>Delete the account</button>
          </div>
        </section>
      </div>
      {sure === "leave" && <Sure title="Sign them out everywhere?" text="Every phone and computer they're signed in on is signed out within the hour. They can sign in again at once." action="Sign them out" no="Cancel" onYes={async () => { await shop({ do: "leave", id }); await load(); say("Signed out everywhere."); }} onClose={() => setSure("")} />}
      {sure === "block" && <Sure title={`Block ${name}?`} text="They're signed out and can't sign in until you let them back in. Their orders stay as they are." action="Block them" no="Cancel" onYes={async () => { await shop({ do: "block", id, on: true }); await load(); say("Blocked."); }} onClose={() => setSure("")} />}
      {sure === "erase" && <Sure title={`Delete ${name}?`} text="Their details, chat, saved music and your notes are removed for good. The record of paid orders stays, because a shop has to keep it. This can't be undone." action="Delete the account" onYes={async () => { await shop({ do: "erase", id }); go("customers"); say("The account is deleted."); }} onClose={() => setSure("")} />}
    </>
  );
}
/** Only the main account sees these. */
function Notes({ p, onSaved }: { p: Person; onSaved: (note: string, labels: string[]) => void }) {
  const [note, setNote] = useState(p.note), [labels, setLabels] = useState(p.labels), [bad, setBad] = useState(""), [busy, setBusy] = useState(false);
  const same = note === p.note && labels.join("\n") === p.labels.join("\n");
  const put = async (n: string, l: string[]) => { setBusy(true); try { await shop({ do: "note", id: p.id, note: n, labels: l }); onSaved(n, l); setBad(""); say("Saved."); } catch (e) { setBad(reason(e)); } setBusy(false); };
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget, l = String(new FormData(form).get("label") ?? "").trim().slice(0, 24);
    if (!l) return;
    if (labels.length >= 8) { setBad("Eight labels is the most one customer can have."); return; }
    form.reset();
    if (!labels.some((x) => x.toLowerCase() === l.toLowerCase())) { const n = [...labels, l]; setLabels(n); void put(note, n); }
  };
  return (
    <section className="ad-group"><h2>Your notes</h2><p className="ad-tip">Only you see these.</p>
      <div className="ad-notes">
        {labels.length > 0 && <ul className="ad-labels">{labels.map((l) => <li key={l}><button type="button" aria-label={`Remove the label ${l}`} onClick={() => { const n = labels.filter((x) => x !== l); setLabels(n); void put(note, n); }}>{l}<svg viewBox="0 0 10 10" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M1 1l8 8M9 1L1 9" /></svg></button></li>)}</ul>}
        <form className="ad-inline" onSubmit={add}><div className="co-field"><label htmlFor="label">New label, such as Regular</label><input id="label" name="label" maxLength={24} autoComplete="off" /></div><button className="btn btn-line">Add</button></form>
        <form onSubmit={(e) => { e.preventDefault(); void put(note, labels); }}>
          <div className="co-field co-area"><label htmlFor="note">Note</label><textarea id="note" rows={4} maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} /></div>
          {!same && <button className="btn" disabled={busy}>Save the note</button>}
        </form>
      </div>
      <p className="co-err" role="alert">{bad}</p>
    </section>
  );
}
