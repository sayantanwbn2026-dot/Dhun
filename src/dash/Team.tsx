import { useState, type FormEvent } from "react";
import { Head, Sure, ago } from "@/admin/parts";
import { dash, reason, say } from "@/admin/state";
import type { Did, Helper } from "@/server/dash.server";
import { Practice, Wait, count, useAsk, type Go } from "./bits";

/** People who help with orders. They get in at /desk with a link by email. */
export function Team() {
  const ask = useAsk<{ practice: boolean; team: Helper[] }>({ do: "team" }), d = ask.data, [bad, setBad] = useState(""), [busy, setBusy] = useState(false), [out, setOut] = useState("");
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget, email = String(new FormData(form).get("email") ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return setBad("Enter their full email address.");
    setBusy(true); setBad("");
    try { await dash({ do: "join", email }); form.reset(); ask.again(); say("Added. They can ask for a sign-in link now."); } catch (x) { setBad(reason(x)); }
    setBusy(false);
  };
  return (
    <>
      <Head title="Team" />
      <div className="ad-body da-page">
        <p className="da-lead">People who help you deliver orders. They sign in at {typeof location === "undefined" ? "" : location.host}/desk with a link we email them, and see only the orders. Never your numbers, your chats or anyone's phone number. To let someone run the whole shop, <a className="link" href="/admin?at=admins">make them an admin</a>.</p>
        {d?.practice && <Practice>This is a practice shop. You can add people once it has its own database.</Practice>}
        {d && !d.practice && <form className="da-add" onSubmit={add} noValidate><div className="co-field"><label htmlFor="helper">Their email address</label><input id="helper" name="email" type="email" autoComplete="off" /></div><button className="btn" disabled={busy}>Add them</button></form>}
        {bad && <p className="co-err" role="alert">{bad}</p>}
        <Wait ask={ask}>Loading the team</Wait>
        {d && (d.team.length ? <ul className="ad-table-list da-rows">{d.team.map((t) => (
          <li key={t.email}><span><b>{t.email}</b>{t.fixed && <small>Named in the site's own settings</small>}</span><span>{t.last ? `Last here ${ago(t.last)}` : "Never signed in"}</span><span>{t.done ? `${count(t.done, "thing")} done in 30 days` : ""}</span><span className="ad-acts">{!t.fixed && <button type="button" className="link" onClick={() => setOut(t.email)}>Remove</button>}</span></li>))}</ul>
          : !d.practice && <p className="ad-none">Nobody helps you yet.</p>)}
      </div>
      {out && <Sure title={`Remove ${out}?`} text="They can't open the orders any more, from this moment. What they did stays in Activity." action="Remove them" no="Cancel" onYes={async () => { await dash({ do: "part", email: out }); ask.again(); say("Removed."); }} onClose={() => setOut("")} />}
    </>
  );
}

/** Who did what, the newest first. */
export function Activity({ go }: { go: Go }) {
  const ask = useAsk<{ practice: boolean; did: Did[] }>({ do: "did" }, 60_000), [older, setOlder] = useState<Did[]>([]), [end, setEnd] = useState(false), [bad, setBad] = useState(""), d = ask.data, first = d?.did ?? [], list = [...first, ...older.filter((o) => !first.some((f) => f.id === o.id))];
  const more = async () => { try { const { did } = await dash<{ did: Did[] }>({ do: "did", before: list.at(-1)!.id }); setOlder([...older, ...did]); setEnd(did.length < 100); } catch (e) { setBad(reason(e)); } };
  let was = "";
  return (
    <>
      <Head title="Activity" />
      <div className="ad-body da-page">
        {d?.practice && <Practice>This is a practice shop, so there is nothing to show yet.</Practice>}
        <Wait ask={ask}>Loading what happened</Wait>
        {d && !d.practice && (list.length ? <ol className="da-story">{list.map((l) => {
          const at = new Date(l.at), on = at.toLocaleDateString("en", { weekday: "long", day: "numeric", month: "long" }), head = on !== was; was = on;
          return <li key={l.id}>{head && <h2>{on}</h2>}<time dateTime={l.at}>{at.toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" })}</time><p>{l.action}{l.order && <>, <button type="button" className="link" onClick={() => go("orders", l.order!)}>{l.order}</button></>}<small>{l.who}</small></p></li>;
        })}</ol> : <p className="ad-none">Nothing has happened yet. Deliveries, refunds and changes to the team show up here.</p>)}
        {bad && <p className="co-err" role="alert">{bad}</p>}
        {first.length >= 100 && !end && <button type="button" className="ad-add" onClick={() => void more()}>Show older</button>}
      </div>
    </>
  );
}
