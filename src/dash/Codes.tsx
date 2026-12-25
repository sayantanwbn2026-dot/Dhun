import { useState, type FormEvent } from "react";
import type { PlanId } from "@/config";
import { Box, Head, Sure } from "@/admin/parts";
import { dash, reason, say } from "@/admin/state";
import { planOf } from "@/shop/money";
import type { Shelf } from "@/server/dash.server";
import { Practice, Wait, count, save, useAsk } from "./bits";
import { look } from "./state";

/** Codes that wait on the shelf, and go to a buyer the moment the payment is in. */
export function Codes() {
  const ask = useAsk<Shelf & { practice: boolean }>({ do: "shelves" }), d = ask.data, [add, setAdd] = useState<PlanId | null>(null), [take, setTake] = useState<PlanId | null>(null), one = d?.method ?? "code";
  const again = () => { ask.again(); void look().catch(() => {}); };
  return (
    <>
      <Head title="Automatic delivery" />
      <div className="ad-body da-page">
        <p className="da-lead">{d && !d.method ? "You switch each plan on by hand, so nothing can be sent by itself. To use codes or links, change how it arrives under Shop and prices in the editor." : `Add your ${one}s here. When an order is paid, one is sent by itself. When there are none left, the order waits for you.`}</p>
        {d?.practice && <Practice>This is a practice shop. It can't keep {one}s until it has its own database.</Practice>}
        <Wait ask={ask}>Counting what is left</Wait>
        {d && !d.practice && d.method && (
          <ul className="da-shelves">{d.plans.map((p) => (
            <li key={p.plan}>
              <h2>{planOf(p.plan).label}</h2>
              <p className="da-big" data-low={p.left <= 3 && (p.sent > 0 || p.left > 0) || undefined}>{p.left}<span>{p.left === 1 ? `${one} left` : `${one}s left`}</span></p>
              <p className="ad-tip">{p.waiting ? `${count(p.waiting, "order")} waiting for one. ` : ""}{p.sent ? `${p.sent} sent in the last 30 days.` : "None sent in the last 30 days."}</p>
              <div className="ad-acts"><button type="button" className="btn" onClick={() => setAdd(p.plan)}>Add {one}s</button>{p.left > 0 && <button type="button" className="link" onClick={() => setTake(p.plan)}>Take them back</button>}</div>
            </li>))}</ul>
        )}
      </div>
      {add && <Add plan={add} one={one} onClose={() => setAdd(null)} done={again} />}
      {take && <Sure title={`Take back the ${planOf(take).label.toLowerCase()} ${one}s?`} text={`The ones that haven't been sent are saved in a file on this device and removed from here. New orders then wait for you.`} action="Take them back" no="Leave them" onYes={async () => { const { codes } = await dash<{ codes: string[] }>({ do: "unstock", plan: take }); if (codes.length) save(`unused-${take}.txt`, "text/plain;charset=utf-8", codes.join("\n")); again(); say(codes.length ? `${count(codes.length, one)} taken back. They are in your downloads.` : "They had all been sent already."); }} onClose={() => setTake(null)} />}
    </>
  );
}
function Add({ plan, one, onClose, done }: { plan: PlanId; one: string; onClose: () => void; done: () => void }) {
  const [text, setText] = useState(""), [bad, setBad] = useState(""), [busy, setBusy] = useState(false), n = new Set(text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)).size;
  const go = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setBad("");
    try {
      const r = await dash<{ added: number; known: number; sent: number }>({ do: "stock", plan, text });
      done(); onClose();
      say([r.added ? `${count(r.added, one)} added.` : "Nothing new was added.", r.known && `${r.known} had been added before, so ${r.known === 1 ? "it was" : "they were"} left out.`, r.sent && `${count(r.sent, "waiting order")} got one.`].filter(Boolean).join(" "));
    } catch (x) { setBad(reason(x)); setBusy(false); }
  };
  return (
    <Box title={`Add ${planOf(plan).label.toLowerCase()} ${one}s`} onClose={onClose}>
      <form className="da-form" onSubmit={go}>
        <p className="ad-tip">One on each line. They're locked away the moment you add them, and nobody can read them here again.</p>
        <div className="co-field co-area da-paste"><label htmlFor="codes">{one === "link" ? "Links" : "Codes"}</label><textarea id="codes" rows={8} value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" spellCheck={false} autoFocus /></div>
        <p className="co-err" role="alert">{bad}</p>
        <div className="ad-end"><button type="button" className="btn btn-line" onClick={onClose}>Cancel</button><button className="btn" disabled={busy || !n}>{n ? `Add ${count(n, one)}` : `Add ${one}s`}</button></div>
      </form>
    </Box>
  );
}
