import { coinOf } from "./pay/coins";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { SHOP } from "@/config";
import { getOrder, orderHref, send, type OrderView, type Ref } from "./api";
import { emailProblem, tidy } from "./email";
import { planOf } from "./money";
import { Ask } from "@/chat/Ask";
import { k, parts, w } from "@/content/say";
import { giftDraft } from "@/lib/giftDraft";
import { GotIt, Keep, MakeGift, Review } from "./After";

const TEST = SHOP.mode === "test";

const time = (d: Date | string | null) => (d ? new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", ...(new Date(d).toDateString() === new Date().toDateString() ? {} : { day: "numeric", month: "short" }) }).format(new Date(d)) : "");
const day = (d: Date | string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(d));
const REASONS = [k("It hasn't arrived"), k("It doesn't work"), k("I changed my mind")];

/** Everything after paying. The checkout shows it first, and the order page keeps showing it. */
export function OrderStatus({ order: given, fresh = false, page = false, onChange, start, asked }: { order: Ref; fresh?: boolean; page?: boolean; onChange?: (o: OrderView) => void; start?: OrderView; asked?: "refund" | "stop" }) {
  // Correcting the address changes the key.
  const [newer, setNewer] = useState<string | null>(null), order = { id: given.id, token: newer ?? given.token };
  const [o, setO] = useState<OrderView | null>(start ?? null), [open, setOpen] = useState<"email" | "refund" | "gift" | null>(null), [said, setSaid] = useState("");
  const head = useRef<HTMLHeadingElement>(null);
  const take = useCallback((v: OrderView) => { setO(v); onChange?.(v); }, [onChange]);
  useEffect(() => {
    let id = 0, gone = false;
    const look = async () => {
      const v = await getOrder(order).catch(() => null);
      if (gone) return;
      if (v) take(v);
      if (!v || !["refunded", "disputed", "expired"].includes(v.status)) id = window.setTimeout(look, !v?.paidAt ? 1500 : v.status === "delivered" ? 60_000 : document.hidden ? 20_000 : 5000);
    };
    void look();
    // Coming back to the tab asks again at once, so nobody stares at an old answer.
    const back = () => { if (!document.hidden) { clearTimeout(id); void look(); } };
    document.addEventListener("visibilitychange", back);
    return () => { gone = true; clearTimeout(id); document.removeEventListener("visibilitychange", back); };
  }, [order.id, order.token, take]);
  useEffect(() => { if (fresh) head.current?.focus(); }, [fresh]);
  // They wrote a card before buying, so the form that turns it into a link is open and filled in.
  const paidNow = !!o?.paidAt && !o.gift && ["paid", "preparing", "delivered"].includes(o.status);
  useEffect(() => { if (paidNow && !asked && giftDraft(true)) setOpen("gift"); }, [paidNow, asked]);
  useEffect(() => { if (asked === "refund") setOpen("refund"); if (asked === "stop") void post("reminders", { on: false }).then((ok) => ok && setSaid(w("You won't get any more reminders about this order."))); }, []);

  /** `tell`: where to say what went wrong, for a form further down the page. */
  async function post(act: string, body: object, tell: (t: string) => void = setSaid) {
    tell("");
    try {
      const r = await send(`/api/order/${order.id}/${act}`, { token: order.token, ...body });
      if (r.status === 200) { const { token, ...v } = r.body; if (token) { setNewer(token); if (!fresh) history.replaceState(history.state, "", orderHref({ id: given.id, token })); } take(v); return true; }
      tell({ proof: w("That doesn't match how this order was paid."), busy: w("That was a lot of tries. Wait an hour."), used: w("This can't be changed any more."), address: w("That doesn't look like an address on this network. Copy it from your wallet."), private: w("Leave out links, email addresses, phone numbers and codes.") }[r.body.error as string] ?? w("Check the address and try again."));
    } catch { tell(w("We couldn't reach the shop. Try again.")); }
    return false;
  }
  const form = (run: (f: FormData) => Promise<unknown>) => (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); setSaid(""); void run(new FormData(e.currentTarget)); };
  const asEmail = (f: FormData) => { const v = tidy(String(f.get("email") ?? "")), bad = emailProblem(v); if (bad) setSaid(bad); return bad ? null : v; };

  const st = o?.status ?? "pending", back = st === "refunded";
  const title = !o ? w("Order placed") : back ? w("Your money is on its way back") : st === "delivered" ? w("It's ready") : st === "pending" ? (fresh ? w("Order placed") : w("Checking your payment")) : st === "failed" || st === "expired" ? w("This order wasn't paid") : st === "disputed" ? w("Your bank is looking into this payment") : o.needsAccount ? w("We need one thing from you") : w("We're getting it ready");
  // The provider has confirmed by the time a fresh order shows, so Paid is on even while our own record catches up.
  const paid = !!o?.paidAt || fresh, out = st === "delivered", H = fresh && !page ? "h3" : "h2";
  const rows: [name: string, is: "done" | "now" | "next", at: Date | null | undefined][] = [[w("Paid"), paid ? "done" : "now", o?.paidAt], [w("Preparing"), out ? "done" : paid ? "now" : "next", out ? o?.preparingAt : null], [w("Delivered"), out ? "done" : "next", o?.deliveredAt]];
  const told = { done: w(", done"), now: w(", now"), next: w(", not yet") };

  return (
    <div className="os">
      <H className="title" ref={head} tabIndex={-1}>{title}</H>
      <p className="os-id">{w("Order")} <b>{order.id}</b>{o && <>, {planOf(o.plan).label}, {o.total}</>}</p>
      {st !== "failed" && st !== "expired" && st !== "disputed" && !back && <ol className="os-steps">{rows.map(([name, is, at], i) => <li key={name} data-is={is}><i aria-hidden="true" /><span>{name}<span className="sr-only">{told[is]}</span></span><span>{is === "done" ? time(at ?? null) : is === "now" ? w("Now") : i === 2 && SHOP.delivery.promise}</span></li>)}</ol>}
      {back && o?.back && <p className="os-say">{o.coin ? w("We sent {total} back in crypto, to the address you gave us.", { total: o.back }) : w("We sent {total} back to the card or wallet you paid with. Your bank decides how quickly it shows.", { total: o.back })}</p>}
      {o?.held && <p className="os-say">{w("A person is looking at this order. We'll email you.")}</p>}

      {o?.needsAccount && (
        <form className="os-form" onSubmit={form(async (f) => { const v = asEmail(f); if (v) await post("details", { email: v }); })} noValidate>
          <div className="co-field"><label htmlFor="os-account">{w("Which email is on your Spotify account?")}</label><input id="os-account" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="off" spellCheck={false} /></div>
          <button className="btn">{w("Send it")}</button>
          <p>{w("We will never ask for your password. If someone does, it is not us.")}</p>
        </form>
      )}
      {st === "delivered" && <GotIt by={o!.deliveredBy} secret={o!.secret} />}
      {o?.endsAt && !back && <p className="os-say">{w("Your plan ends on {date}.", { date: day(o.endsAt) })} {!SHOP.renews && w("It won't renew by itself.")}</p>}

      {o?.paidAt && !out && !back && st !== "disputed" && !o.needsAccount && !o.held && <p className="os-say os-rest">{w("You have nothing left to do. We'll email you when it's ready.")}</p>}
      {o?.paidAt && <p className="os-say">{TEST ? parts(w("This was a preview. Nothing was charged, and no email was sent to {email}."), { email: <b>{o.email}</b> }) : o.coin ? parts(w("Receipt sent to {email}."), { email: <b>{o.email}</b> }) : parts(w("Receipt sent to {email}. Your bank statement will say {name}."), { email: <b>{o.email}</b>, name: o.statement })} {o.canFixEmail && !back && <button type="button" className="link" aria-expanded={open === "email"} onClick={() => { setSaid(""); setOpen(open === "email" ? null : "email"); }}>{w("Wrong address?")}</button>}{o.wrongEmail && !back && <Ask about={w("My email on order {id} is wrong. It should be: ", { id: order.id })}>{w("Wrong address? Tell us")}</Ask>}</p>}
      {open === "email" && o?.canFixEmail && (
        <form className="os-form" onSubmit={form(async (f) => { const v = asEmail(f); if (v && (await post("email", { email: v, proof: String(f.get("proof") ?? "") }))) setOpen(null); })} noValidate>
          <div className="co-field"><label htmlFor="os-email">{w("Right email address")}</label><input id="os-email" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="off" spellCheck={false} /></div>
          <div className="co-field"><label htmlFor="os-proof">{w("Last four digits of the card")}</label><input id="os-proof" name="proof" inputMode="numeric" maxLength={4} autoComplete="off" /></div>
          <button className="btn">{w("Change it")}</button>
        </form>
      )}
      <p className="co-err" role="alert">{said}</p>

      <div className="os-acts">
        {fresh && <a className="btn" href={orderHref(order)}>{w("Track order")}</a>}
        {!fresh && (st === "failed" || st === "expired") && <a className="btn" href={o ? `/checkout?plan=${o.plan}` : "/checkout"}>{w("Try again")}</a>}
        {!fresh && st === "delivered" && !SHOP.renews && <a className="btn btn-line" href={`/checkout?plan=${o!.plan}#renew=${order.id}.${order.token}`}>{w("Get {plan} more", { plan: planOf(o!.plan).label })}</a>}
        <Ask about={w("About order {id}: ", { id: order.id })}>{w("Get help")}</Ask>
        {!fresh && o?.paidAt && !back && (!o.refund || o.refund === "declined") && <button type="button" className="link" aria-expanded={open === "refund"} onClick={() => setOpen(open === "refund" ? null : "refund")}>{w("Request a refund")}</button>}
        {(!fresh || open === "gift") && o?.paidAt && !back && st !== "disputed" && <button type="button" className="link" aria-expanded={open === "gift"} onClick={() => { setSaid(""); setOpen(open === "gift" ? null : "gift"); }}>{o.gift ? w("Your gift link") : w("Make it a gift")}</button>}
        {!fresh && o?.paidAt && <Keep o={o} />}
      </div>
      {open === "gift" && o?.paidAt && !back && <MakeGift o={o} post={post} />}
      {o?.refund === "requested" && <p className="os-say">{w(SHOP.support.replyTime ? "We have your refund request. A person will reply {time}." : "We have your refund request. A person will reply.", { time: SHOP.support.replyTime ?? "" })}</p>}
      {o?.refund === "declined" && !open && <p className="os-say">{w("We answered your refund request by email.")}</p>}
      {open === "refund" && o?.paidAt && (!o.refund || o.refund === "declined") && !back && (
        <form className="os-form" onSubmit={form(async (f) => { if (await post("refund", { reason: f.get("reason"), note: String(f.get("note") ?? ""), to: String(f.get("to") ?? "").trim() })) setOpen(null); })}>
          <fieldset className="os-pick"><legend>{w("What went wrong?")}</legend>{REASONS.map((r, i) => <label key={r}><input type="radio" name="reason" value={r} defaultChecked={!i} />{w(r)}</label>)}</fieldset>
          {o.coin && <><div className="co-field"><label htmlFor="os-to">{w("Your {coin} address on {network}", { coin: coinOf(o.coin).name, network: coinOf(o.coin).net })}</label><input id="os-to" name="to" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={120} required /></div><p>{w("From your own wallet. The address an exchange paid from may not be yours.")}</p></>}
          <div className="co-field co-area"><label htmlFor="os-note">{w("Anything we should know")}</label><textarea id="os-note" name="note" rows={3} maxLength={1000} /></div>
          <button className="btn">{w("Ask for a refund")}</button>
        </form>
      )}
      {!fresh && o?.canReview && <Review key={o.review ? "has" : "new"} o={o} post={post} />}
    </div>
  );
}
