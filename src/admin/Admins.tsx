import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Runner } from "@/server/cms.server";
import { Head, Sure, ago } from "./parts";
import { ask, reason, say } from "./state";

type People = { main: boolean; list: Runner[] };

/** Who else runs the shop. The database lets only the main account change this. */
export function Admins() {
  const [d, setD] = useState<People | null>(null), [down, setDown] = useState(""), [bad, setBad] = useState(""), [busy, setBusy] = useState(false), [out, setOut] = useState("");
  const load = useCallback(async () => { setDown(""); try { setD(await ask<People>({ do: "admins" })); } catch (e) { setDown(reason(e)); } }, []);
  useEffect(() => { void load(); }, [load]);
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget, box = form.elements.namedItem("email") as HTMLInputElement, email = box.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { setBad("Enter their full email address."); return box.focus(); }
    setBusy(true); setBad("");
    try { const { joined } = await ask<{ joined: boolean }>({ do: "admin-add", email }); form.reset(); say(joined ? "Added. They can run the shop now." : "Added. They get in once they sign in with this address."); await load(); } catch (x) { setBad(reason(x)); box.focus(); }
    setBusy(false);
  };
  const here = typeof location === "undefined" ? "" : location.host;
  return (
    <>
      <Head title="Admins" />
      <div className="ad-body ad-runners">
        <p className="ad-tip">Admins can change the website and open the dashboard: orders, customers, chats and numbers. Only the main account can add or remove them.</p>
        {d?.main && <form onSubmit={add} noValidate><div className="co-field"><label htmlFor="runner">Their Gmail or other email address</label><input id="runner" name="email" type="email" autoComplete="off" spellCheck={false} aria-invalid={!!bad || undefined} aria-describedby="runner-bad" /></div><button className="btn" disabled={busy}>{busy ? "Adding" : "Add admin"}</button></form>}
        <p className="co-err" id="runner-bad" role="alert">{bad}</p>
        {down ? <p className="ad-none">{down} <button type="button" className="link" onClick={() => void load()}>Try again</button></p> : !d ? <p className="ad-none">Loading the admins</p> : (
          <ul>{d.list.map((p) => (
            <li key={p.email}><span><b>{p.email}</b><small>{p.main ? "Main account" : p.joined ? "Admin" : `Waiting for them to sign in at ${here}/sign-in`}</small></span><span className="ad-last">{p.last ? `Last signed in ${ago(p.last)}` : p.joined ? "Never signed in" : ""}</span>{d.main && !p.main && <button type="button" className="link" aria-label={`Remove ${p.email}`} onClick={() => setOut(p.email)}>Remove</button>}</li>))}</ul>)}
        {d?.main && <p className="ad-tip">They sign in at {here}/sign-in with exactly this address. For someone who only delivers orders, use <a className="link" href="/dashboard?at=team">Team</a> instead.</p>}
      </div>
      {out && <Sure title={`Remove ${out}?`} text="They lose the website editor and the dashboard at once, and are signed out everywhere. Their account stays, as a customer." action="Remove admin" no="Cancel" onYes={async () => { await ask({ do: "admin-remove", email: out }); say("Removed."); await load(); }} onClose={() => setOut("")} />}
    </>
  );
}
