import { useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { SHOP } from "@/config";
import { parts, w } from "@/content/say";
import { dropGift, giftDraft } from "@/lib/giftDraft";
import type { OrderView } from "./api";
import { planOf } from "./money";
import { Star, Stars } from "./Stars";

/* What an order page offers once it's paid: how to switch it on, a gift link, the receipt, the end date, and a review. */
const TEST = SHOP.mode === "test";
type Post = (act: string, body: object, tell?: (t: string) => void) => Promise<boolean>;
const Wrong = ({ children }: { children: string }) => <p className="co-err" role="alert">{children}</p>;
const day = (d: Date | string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(d));

function Copy({ text, children, line }: { text: string; children: string; line?: boolean }) {
  const [copied, setCopied] = useState(false);
  return <button type="button" className={line ? "btn btn-line" : "btn"} onClick={() => void navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); })}>{copied ? w("Copied") : children}</button>;
}

/** How to switch it on. The buyer and whoever they gave it to see the same. */
export function GotIt({ by, secret }: { by: string | null; secret: string | null }) {
  if (secret && by === "code") return (
    <div className="os-got"><p className="os-code">{secret}</p>
      <Copy text={secret}>{w("Copy code")}</Copy>
      <ol><li>{parts(w("Open {link}."), { link: <a className="link" href="https://www.spotify.com/redeem" target="_blank" rel="noreferrer">{w("spotify.com/redeem")}</a> })}</li><li>{w("Sign in to your own account.")}</li><li>{w("Paste the code and confirm.")}</li></ol></div>
  );
  if (secret && by === "link") return <div className="os-got"><a className="btn" href={secret} target="_blank" rel="noreferrer">{w("Open activation link")}</a><ol><li>{w("Open the link.")}</li><li>{w("Sign in to your own account.")}</li><li>{w("Follow the steps on the page.")}</li></ol></div>;
  return by === "manual" ? <p className="os-say">{w("Premium is on. Close Spotify and open it again to see it.")}</p> : null;
}

/* ---------- a gift ---------- */
export const giftHref = (id: string, key: string) => `/gift/${id}#k=${key}`;
export function MakeGift({ o, post }: { o: OrderView; post: Post }) {
  const draft = useState(() => (o.gift ? null : giftDraft(true)))[0], [edit, setEdit] = useState(!o.gift), [bad, setBad] = useState(""), href = o.gift && giftHref(o.id, o.gift.key), full = href && new URL(href, location.href).href;
  const send = async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget), of = (n: string) => String(f.get(n) ?? ""); if (await post("gift", { to: of("to"), from: of("from"), note: of("note") }, setBad)) { dropGift(); setEdit(false); } };
  if (!edit && full) return (
    <div className="os-gift">
      <p className="os-say">{w("Send this link. They see your note and how to switch Premium on, never your email or the price.")}</p>
      <p className="os-link">{full.replace(/^https?:\/\//, "")}</p>
      <div className="os-two"><Copy text={full}>{w("Copy the link")}</Copy>
        {/* A practice order lives in this tab, and only a page opened from it can see it. */}
        <a className="btn btn-line" href={href} target="_blank" rel={TEST ? "opener" : "noreferrer"}>{w("See their page")}</a></div>
      {TEST && <p className="os-say">{w("This is a preview, so the link opens on this device only.")}</p>}
      <p className="os-links"><button type="button" className="link" onClick={() => setEdit(true)}>{w("Change the note")}</button><button type="button" className="link" onClick={() => void post("ungift", {}, setBad).then((ok) => ok && setEdit(true))}>{w("Stop the link")}</button></p>
      <Wrong>{bad}</Wrong>
    </div>
  );
  return (
    <form className="os-form" onSubmit={(e) => void send(e)}>
      <p>{w("You get a page to send them, with your note on it.")}</p>
      <div className="os-two"><div className="co-field"><label htmlFor="gift-to">{w("Their name")}</label><input id="gift-to" name="to" maxLength={40} defaultValue={o.gift?.to ?? draft?.to} autoComplete="off" /></div>
        <div className="co-field"><label htmlFor="gift-from">{w("Your name")}</label><input id="gift-from" name="from" maxLength={40} defaultValue={o.gift?.from ?? draft?.from} autoComplete="given-name" /></div></div>
      <div className="co-field co-area"><label htmlFor="gift-note">{w("A note, if you like")}</label><textarea id="gift-note" name="note" maxLength={240} defaultValue={o.gift?.note ?? draft?.note} /></div>
      <Wrong>{bad}</Wrong>
      <button className="btn">{o.gift ? w("Save") : w("Make the link")}</button>
    </form>
  );
}

/* ---------- things to keep ---------- */
/** The last day as a file every calendar opens, with a nudge three days before. */
function calendar(o: OrderView) {
  const at = new Date(o.endsAt!), next = new Date(+at + 86_400_000), stamp = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const esc = (t: string) => t.replace(/([\\;,])/g, "\\$1").replace(/\n/g, "\\n");
  const name = w("Your Spotify Premium from {brand} ends", { brand: SHOP.brand });
  const text = ["BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:-//${SHOP.brand}//EN`, "BEGIN:VEVENT", `UID:${o.id}@${location.host}`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`, `DTSTART;VALUE=DATE:${stamp(at)}`, `DTEND;VALUE=DATE:${stamp(next)}`, `SUMMARY:${esc(name)}`, `DESCRIPTION:${esc(w("It won't renew by itself."))} ${location.origin}/plans`, "TRANSP:TRANSPARENT", "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(name)}`, "TRIGGER:-P3D", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
  const a = document.createElement("a"), url = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" }));
  a.href = url; a.download = `${SHOP.brand.toLowerCase()}-${o.id}.ics`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export function Keep({ o }: { o: OrderView }) {
  const rows: [string, string | null][] = [
    [w("Order"), o.id], [w("Paid on"), day(o.paidAt!)], [w("For"), w("Spotify Premium, {plan}", { plan: planOf(o.plan).label })], [w("Paid with"), o.paidWith && o.paidWith[0].toUpperCase() + o.paidWith.slice(1)], [w("Buyer"), o.email],
    [w("Sold by"), o.statement === SHOP.legalName ? `${SHOP.legalName} (${SHOP.brand})` : SHOP.brand], [w("Ends on"), o.endsAt && day(o.endsAt)], [w("Total"), o.total], [w("Sent back"), o.back],
  ];
  return (
    <>
      {o.endsAt && o.status === "delivered" && <button type="button" className="link" onClick={() => calendar(o)}>{w("Add to calendar")}</button>}
      <button type="button" className="link" onClick={() => window.print()}>{w("Print receipt")}</button>
      {createPortal(
        <div className="paper" aria-hidden="true">
          <p className="paper-name">{SHOP.brand}</p><h1>{w("Receipt")}</h1>
          {TEST && <p>{w("A practice receipt. Nothing was charged.")}</p>}
          <dl>{rows.map(([k, v]) => v && <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <p>{w("One payment. It doesn't renew by itself.")}</p>
          <p>{w("{brand} is an independent reseller. Not affiliated with Spotify.", { brand: SHOP.brand })} {location.host}</p>
        </div>, document.body)}
    </>
  );
}

/* ---------- a review ---------- */
export function Review({ o, post }: { o: OrderView; post: Post }) {
  const [edit, setEdit] = useState(false), [stars, setStars] = useState(o.review?.stars ?? 0), [near, setNear] = useState(0), [bad, setBad] = useState(""), r = o.review;
  const send = async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (stars && (await post("review", { stars, text: String(f.get("text") ?? ""), name: String(f.get("name") ?? "") }, setBad))) setEdit(false); };
  if (r && !edit) return (
    <section className="os-review">
      <h3>{w("Your review")}</h3><Stars n={r.stars} />
      {r.text && <p>{r.text}</p>}
      <p className="os-say">{r.hidden ? w("We took your words down. Your stars still count.") : w("It's on the site. Thank you.")}</p>
      <p className="os-links"><button type="button" className="link" onClick={() => setEdit(true)}>{w("Change it")}</button><button type="button" className="link" onClick={() => void post("unreview", {}, setBad)}>{w("Remove it")}</button></p>
      <Wrong>{bad}</Wrong>
    </section>
  );
  return (
    <form className="os-review os-form" onSubmit={(e) => void send(e)}>
      <fieldset onPointerLeave={() => setNear(0)}><legend>{w("How was it?")}</legend>
        <div className="os-stars">{[1, 2, 3, 4, 5].map((n) => <label key={n} onPointerEnter={(e) => e.pointerType === "mouse" && setNear(n)}><input type="radio" name="stars" value={n} checked={stars === n} onChange={() => setStars(n)} aria-label={n === 1 ? w("1 star") : w("{n} stars", { n })} /><Star part={n <= (near || stars) ? 1 : 0} /></label>)}</div>
      </fieldset>
      {stars > 0 && <>
        <div className="co-field co-area"><label htmlFor="rv-text">{w("What should others know?")}</label><textarea id="rv-text" name="text" maxLength={600} defaultValue={r?.text} /></div>
        <div className="co-field"><label htmlFor="rv-name">{w("Your first name, if you like")}</label><input id="rv-name" name="name" maxLength={30} defaultValue={r?.name} autoComplete="given-name" /></div>
        <p>{w("Everyone can read it. Never your email.")}</p>
        <Wrong>{bad}</Wrong>
        <button className="btn">{r ? w("Save") : w("Put it on the site")}</button>
      </>}
    </form>
  );
}
