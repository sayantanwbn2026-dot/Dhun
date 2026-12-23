import { useCallback, useEffect, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { SHOP } from "@/config";
import { send } from "@/shop/api";
import { planOf } from "@/shop/money";
import type { deskList } from "@/server/orders.server";
import type { five } from "@/server/measure.server";
import type { Person } from "@/routes/api/desk/people";
import type { Message } from "@/server/messages.server";
import { countryOf } from "@/lib/countries";

export const Route = createFileRoute("/desk")({
  head: () => ({ meta: [{ title: `Desk | ${SHOP.brand}` }, { name: "robots", content: "noindex" }] }),
  component: Desk,
});
type Data = { who: string; owner: boolean; method: string | null; orders: Awaited<ReturnType<typeof deskList>>; five: Awaited<ReturnType<typeof five>> };

function Desk() {
  const [data, setData] = useState<Data | null>(null), [state, setState] = useState<"look" | "login" | "sent" | "enter" | "in">("look"), [find, setFind] = useState(""), [said, setSaid] = useState(""), [tab, setTab] = useState<"orders" | "messages" | "people">("orders");
  const load = useCallback(async (term: string) => {
    const r = await fetch(`/api/desk?find=${encodeURIComponent(term)}`).catch(() => null);
    if (!r) return setSaid("We couldn't reach the shop. Try again.");
    if (r.status === 401) return setState((s) => (s === "enter" || s === "sent" ? s : "login"));
    setData(await r.json()); setState("in");
  }, []);
  useEffect(() => { if (location.hash === "#messages") setTab("messages"); if (location.hash.startsWith("#enter=")) setState("enter"); else void load(""); }, [load]);
  useEffect(() => { if (state !== "in") return; const id = setInterval(() => { if (!document.hidden && !(document.activeElement instanceof HTMLInputElement && document.activeElement.value)) void load(find); }, 20_000); return () => clearInterval(id); }, [state, find, load]);

  const login = async (body: object, next: "sent" | "in") => {
    const r = await send("/api/desk/login", body).catch(() => null);
    if (r?.status === 200) { setSaid(""); if (next === "in") { history.replaceState(null, "", "/desk"); void load(""); } setState(next === "in" ? "look" : "sent"); }
    else { setSaid(next === "in" ? "This link has been used or is too old. Ask for a new one." : "Try again in a few minutes."); if (next === "in") setState("login"); }
  };
  if (state !== "in" || !data) return (
    <main className="desk"><header><h1 className="title">{SHOP.brand} desk</h1></header>
      {state === "sent" ? <p>If that address is on the staff list, a sign-in link is on its way.</p> : state === "enter" ? <button className="btn" onClick={() => void login({ link: location.hash.slice(7) }, "in")}>Sign in</button> : state === "login" ? (
        <form className="desk-acts" onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); void login({ email: String(new FormData(e.currentTarget).get("email")) }, "sent"); }}>
          <div className="co-field"><label htmlFor="staff">Staff email</label><input id="staff" name="email" type="email" autoComplete="email" required /></div><button className="btn">Send a link</button></form>) : null}
      {state === "login" && <p className="desk-more"><a className="link" href="/api/auth/google?next=/desk">I own this shop. Sign in with Google</a></p>}
      <p className="co-err" role="alert">{said}</p>
    </main>
  );
  const f = data.five, share = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "None yet");
  return (
    <main className="desk">
      <header><h1 className="title">{SHOP.brand} desk</h1><p className="quiet">{data.who}</p></header>
      <nav className="desk-tabs" aria-label="Desk">
        <button type="button" aria-pressed={tab === "orders"} onClick={() => setTab("orders")}>Orders</button>
        <button type="button" aria-pressed={tab === "messages"} onClick={() => setTab("messages")}>Messages</button>
        {data.owner && <button type="button" aria-pressed={tab === "people"} onClick={() => setTab("people")}>Customers</button>}
      </nav>
      {data.owner && tab === "people" ? <People /> : tab === "messages" ? <Messages open={(id) => { setFind(id); setTab("orders"); void load(id); }} /> : <>
      <dl className="desk-five" aria-label="Last 30 days">
        <div><dt>Opened checkout</dt><dd>{f.opened}</dd></div><div><dt>Of those, paid</dt><dd>{share(f.paid, f.opened)}</dd></div>
        <div><dt>Typical time to pay</dt><dd>{f.seconds === null ? "None yet" : `${f.seconds} s`}</dd></div><div><dt>Paid by wallet</dt><dd>{share(f.wallet, f.paid)}</dd></div>
        <div><dt>Declines</dt><dd>{f.declines.length ? f.declines.map((d) => `${d.reason.replace("_", " ")} ${d.n}`).join(", ") : "None yet"}</dd></div>
      </dl>
      <form className="desk-acts" onSubmit={(e) => { e.preventDefault(); void load(find); }}>
        <div className="co-field"><label htmlFor="find">Order number or email</label><input id="find" value={find} onChange={(e) => setFind(e.target.value)} /></div><button className="btn btn-line">Find</button></form>
      <h2 className="title" style={{ padding: "2rem 0 1rem" }}>{find ? "Found" : "Waiting"}: {data.orders.length}</h2>
      {!data.orders.length && <p className="quiet">{find ? "No order has that number or email." : "Nothing is waiting. New paid orders show up here."}</p>}
      {data.orders.map((o) => <Order key={o.id} o={o} method={data.method} done={() => load(find)} />)}
      </>}
    </main>
  );
}
/** Everyone with an account. Only the owner's own Google sign-in gets an answer here. */
function People() {
  const [list, setList] = useState<{ people: Person[]; you: string } | null>(null), [said, setSaid] = useState(""), [find, setFind] = useState(""), [sure, setSure] = useState("");
  const load = useCallback(async (term: string) => {
    const r = await fetch(`/api/desk/people?find=${encodeURIComponent(term)}`).catch(() => null);
    if (r?.ok) { setList(await r.json()); setSaid(""); } else setSaid("The customer list didn't load. Try again.");
  }, []);
  useEffect(() => { void load(""); }, [load]);
  const block = async (p: Person) => {
    const r = await send("/api/desk/people", { id: p.id, blocked: !p.blocked }).catch(() => null);
    setSure(""); if (r?.status === 200) await load(find); else setSaid("That didn't go through. Try again.");
  };
  return (
    <>
      <form className="desk-acts" onSubmit={(e) => { e.preventDefault(); void load(find); }}>
        <div className="co-field"><label htmlFor="who">Name, email, phone or city</label><input id="who" value={find} onChange={(e) => setFind(e.target.value)} /></div><button className="btn btn-line">Find</button></form>
      <p className="co-err" role="alert">{said}</p>
      {list && !list.people.length && <p className="quiet">{find ? "Nobody matches that." : "Nobody has made an account yet."}</p>}
      {list?.people.map((p) => (
        <article className="desk-person" key={p.id}>
          <div><b>{p.name ?? "Hasn't finished signing up"}</b><small>{p.email}</small></div>
          <div>{p.phone ?? ""}<small>{[p.city, countryOf(p.country)?.name].filter(Boolean).join(", ")}{p.city ? ". " : ""}Joined {new Date(p.created_at).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" })}</small></div>
          {p.id === list.you ? <span className="quiet">You</span> : p.blocked ? <button type="button" className="link" onClick={() => void block(p)}>Blocked. Let back in</button>
            : sure === p.id ? <button type="button" className="link desk-late" onClick={() => void block(p)}>Yes, block and sign out</button> : <button type="button" className="link" onClick={() => setSure(p.id)}>Block</button>}
        </article>
      ))}
    </>
  );
}
/** What people wrote on the Help page. An answer goes to them by email. */
function Messages({ open }: { open: (order: string) => void }) {
  const [list, setList] = useState<Message[] | null>(null), [said, setSaid] = useState(""), [find, setFind] = useState("");
  const load = useCallback(async (term: string) => {
    const r = await fetch(`/api/desk/messages?find=${encodeURIComponent(term)}`).catch(() => null);
    if (r?.ok) { setList((await r.json()).messages); setSaid(""); } else setSaid("The messages didn't load. Try again.");
  }, []);
  useEffect(() => { void load(""); }, [load]);
  return (
    <>
      <form className="desk-acts" onSubmit={(e) => { e.preventDefault(); void load(find); }}>
        <div className="co-field"><label htmlFor="from">Email or order number</label><input id="from" value={find} onChange={(e) => setFind(e.target.value)} /></div><button className="btn btn-line">Find</button></form>
      <h2 className="title" style={{ padding: "2rem 0 1rem" }}>{find ? "Found" : "Waiting"}: {list?.length ?? 0}</h2>
      <p className="co-err" role="alert">{said}</p>
      {list && !list.length && <p className="quiet">{find ? "Nobody has written from that address or about that order." : "Nobody is waiting for an answer."}</p>}
      {list?.map((m) => <Letter key={m.id} m={m} open={open} done={() => load(find)} />)}
    </>
  );
}
function Letter({ m, open, done }: { m: Message; open: (order: string) => void; done: () => Promise<void> }) {
  const [said, setSaid] = useState(""), [busy, setBusy] = useState(false);
  const act = async (text: string) => {
    if (busy) return;
    setBusy(true); setSaid("");
    const r = await send("/api/desk/messages", { id: m.id, text }).catch(() => null);
    setBusy(false);
    if (r?.status === 200) await done(); else setSaid(r?.body?.error ?? "We couldn't reach the shop. Try again.");
  };
  return (
    <article className="desk-order">
      <div className="desk-top"><b>{m.topic || "Message"}</b><span>{m.email}</span><span>{new Date(m.at).toLocaleString("en", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span></div>
      {m.order ? <p><button type="button" className="link" onClick={() => open(m.order!)}>Order {m.order}</button></p> : m.said && <p className="quiet">They wrote order number {m.said}. It isn't an order from this address.</p>}
      <p className="desk-letter">{m.text}</p>
      {m.done ? <p className="desk-log">{m.answer ? `Answered by ${m.by}: ${m.answer}` : `Closed by ${m.by}`}</p> : (
        <form className="desk-write" onSubmit={(e) => { e.preventDefault(); const t = String(new FormData(e.currentTarget).get("text") ?? "").trim(); if (t) void act(t); else setSaid("Write the answer first."); }}>
          <div className="co-field co-area"><label htmlFor={`a-${m.id}`}>Your answer</label><textarea id={`a-${m.id}`} name="text" maxLength={4000} /></div>
          <div className="desk-more"><button className="btn" disabled={busy}>Send answer</button><button type="button" className="link" disabled={busy} onClick={() => void act("")}>Close without answering</button></div>
        </form>
      )}
      <p className="co-err" role="alert">{said}</p>
    </article>
  );
}
function Order({ o, method, done }: { o: Data["orders"][number]; method: string | null; done: () => Promise<void> }) {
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
      <p>{o.email}{o.account && o.account !== o.email && <>. Spotify account: {o.account}</>}</p>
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
