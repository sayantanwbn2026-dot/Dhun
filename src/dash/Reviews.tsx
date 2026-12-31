import { useState } from "react";
import { Box, Head, ago } from "@/admin/parts";
import { dash, reason, say } from "@/admin/state";
import type { DashReview, Reason } from "@/server/reviews.server";
import { planOf } from "@/shop/money";
import { Stars } from "@/shop/Stars";
import { Bars, Practice, Wait, count, useAsk, type Go } from "./bits";

const WHY: [Reason, string][] = [["abuse", "Insults or threats"], ["private", "Private details, such as a name or a number"], ["offtopic", "It isn't about this shop"]];
const TOOK: Record<Reason, string> = { abuse: "insults or threats", private: "private details", offtopic: "not about this shop" };

/** What buyers wrote. A bad one can be answered, not hidden. */
export function Reviews({ go }: { go: Go }) {
  const ask = useAsk<{ practice: boolean; list: DashReview[]; stars: { stars: number; n: number }[] }>({ do: "reviews" }, 60_000), d = ask.data, [down, setDown] = useState(""), [bad, setBad] = useState("");
  const total = d?.stars.reduce((n, s) => n + s.n, 0) ?? 0, average = total ? d!.stars.reduce((n, s) => n + s.n * s.stars, 0) / total : 0;
  const set = async (id: string, hide: Reason | null) => { setBad(""); try { await dash({ do: "review", id, hide }); setDown(""); ask.again(); say(hide ? "Taken down. The stars still count." : "Back on the site."); } catch (e) { setBad(reason(e)); } };
  return (
    <>
      <Head title="Reviews" />
      <div className="ad-body da-page">
        <p className="da-lead">Buyers write these on their order page once the plan has arrived. They go on the site by themselves. You can take the words down for abuse, private details, or when it isn't about the shop. Hiding one because it's bad is against the law in many places, so its stars always count.</p>
        {d?.practice && <Practice>This is a practice shop, so there are no reviews yet.</Practice>}
        <Wait ask={ask}>Loading the reviews</Wait>
        {bad && <p className="co-err" role="alert">{bad}</p>}
        {total > 0 && <section className="da-stars"><p><b>{average.toFixed(1)}</b> out of 5, from {count(total, "buyer")}</p><Bars none="" rows={d!.stars.map((s) => ({ key: String(s.stars), name: count(s.stars, "star"), n: s.n, text: String(s.n) }))} /></section>}
        {d && !d.practice && (d.list.length ? <ul className="da-reviews">{d.list.map((r) => (
          <li key={r.id} data-off={r.hidden ?? undefined}>
            <p><Stars n={r.stars} /> <b>{r.name || "No name"}</b> <span>{planOf(r.plan).label}, {ago(r.at)}{r.practice && ", practice"}</span></p>
            {r.text && <p>{r.text}</p>}
            <p className="ad-acts"><button type="button" className="link" onClick={() => go("orders", r.id)}>Order {r.id}</button>{r.hidden ? <><span>Taken down: {TOOK[r.hidden]}</span><button type="button" className="link" onClick={() => void set(r.id, null)}>Put it back</button></> : r.text || r.name ? <button type="button" className="link" onClick={() => setDown(r.id)}>Take it down</button> : null}</p>
          </li>))}</ul> : <p className="ad-none">Nobody has written one yet. The section on the site stays hidden until someone does.</p>)}
      </div>
      {down && <Box title="Why take it down?" onClose={() => setDown("")}><div className="da-why">{WHY.map(([k, name]) => <button key={k} type="button" className="btn btn-line" onClick={() => void set(down, k)}>{name}</button>)}</div></Box>}
    </>
  );
}
