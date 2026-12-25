import { useState } from "react";
import { ago, Head } from "@/admin/parts";
import { dash, reason, say, shop } from "@/admin/state";
import { SHOP } from "@/config";
import { planOf } from "@/shop/money";
import type { Ending } from "@/server/dash.server";
import { Practice, Tabs, Wait, day, share, useAsk, type Go } from "./bits";

type Show = "soon" | "ended";
type List = { practice: boolean; ended: number; again: number; list: Ending[] };
const left = (at: string) => { const n = Math.ceil((Date.parse(at) - Date.now()) / 86_400_000); return n <= 0 ? `Ended ${ago(at)}` : n === 1 ? "Ends within a day" : `Ends in ${n} days`; };

/** Plans that end and haven't been bought again: the easiest sales there are. */
export function Renewals({ go }: { go: Go }) {
  const [show, setShow] = useState<Show>("soon"), [bad, setBad] = useState(""), [busy, setBusy] = useState(""), ask = useAsk<List>({ do: "renewals", show }), d = ask.data;
  const remind = async (o: Ending) => { setBusy(o.id); setBad(""); try { await dash({ do: "remind", id: o.id }); say("The reminder is on its way."); ask.again(); } catch (e) { setBad(reason(e)); } setBusy(""); };
  const write = async (o: Ending) => { try { go("chats", (await shop<{ id: string }>({ do: "with", person: o.person })).id); } catch (e) { setBad(reason(e)); } };
  return (
    <>
      <Head title="Renewals" />
      <div className="ad-body ad-list-page">
        <div className="ad-find-row"><Tabs label="Show" of={[["soon", "Ending in 30 days"], ["ended", "Ended, not bought again"]]} v={show} set={setShow} />{!!d?.ended && <p className="ad-tip">{share(d.again, d.ended)} came back: {d.again} of the {d.ended} plans that ended in the last 90 days.</p>}</div>
        {d?.practice && <Practice>This is a practice shop, so no plan is running yet.</Practice>}
        <Wait ask={ask}>Looking for plans that end</Wait>
        {bad && <p className="co-err" role="alert">{bad}</p>}
        {d && !d.practice && (d.list.length ? <ul className="ad-table-list da-rows" data-stale={ask.stale || undefined}>{d.list.map((o) => (
          <li key={o.id}>
            <span><button type="button" onClick={() => go("orders", o.id)}><b>{o.email}</b></button><small>{planOf(o.plan).label}, {o.total}</small></span>
            <span>{left(o.endsAt)}<small>{day(o.endsAt)}</small></span>
            <span>{o.reminded === "sent" ? `Reminded ${ago(o.remindedAt!)}` : o.reminded === "going" ? "Reminder on its way" : o.reminded === "failed" ? "The reminder couldn't be sent" : !o.reminders ? "Asked not to be reminded" : show === "soon" ? "Reminded by itself a week before" : "Never reminded"}</span>
            <span className="ad-acts">
              {show === "soon" && !o.reminded && o.reminders && <button type="button" className="link" disabled={busy === o.id} onClick={() => void remind(o)}>Remind now</button>}
              {o.person ? <button type="button" className="link" onClick={() => void write(o)}>Write</button> : <a className="link" href={`mailto:${encodeURIComponent(o.email).replace("%40", "@")}?subject=${encodeURIComponent(`Your ${SHOP.brand} plan`)}`}>Email</a>}
            </span>
          </li>))}</ul>
          : <p className="ad-none">{show === "soon" ? "No plan ends in the next 30 days." : "Nobody whose plan ended in the last 60 days is missing."}</p>)}
      </div>
    </>
  );
}
