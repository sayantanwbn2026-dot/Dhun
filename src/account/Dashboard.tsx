import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useReducedMotion } from "framer-motion";
import ColorField from "@/components/hero/ColorField";
import { BuyLink } from "@/components/ui/BuyButton";
import { SHOP } from "@/config";
import { changeOrder, loadMe, type MyOrder } from "@/lib/me";
import type { Beat } from "@/routes/api/beats";
import { send } from "@/shop/api";
import { planOf } from "@/shop/money";
import { k, w } from "@/content/say";

type List<T> = T[] | null | "down";
export type BeatsState = { list: List<Beat>; load: () => void; remove: (id: string) => Promise<boolean> };
const DAY = 86_400_000;
export const day = (d: string | Date) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
const STATUS: Record<string, string> = { paid: k("Paid"), preparing: k("Being prepared"), delivered: k("Delivered"), refunded: k("Refunded"), disputed: k("On hold") };
const state = (o: MyOrder) => o.status !== "delivered" || !o.endsAt ? w(STATUS[o.status] ?? o.status) : +new Date(o.endsAt) > Date.now() ? w("Until {date}", { date: day(o.endsAt) }) : w("Ended {date}", { date: day(o.endsAt) });

export function useBeats(): BeatsState {
  const [list, setList] = useState<List<Beat>>(null);
  const load = () => { setList(null); void fetch("/api/beats").then(async (r) => setList(r.ok ? ((await r.json()) as { beats: Beat[] }).beats : "down")).catch(() => setList("down")); };
  useEffect(load, []);
  return { list, load, remove: async (id) => { const r = await send("/api/beats", { remove: id }).catch(() => null); if (r?.status !== 200) return false; setList((b) => (Array.isArray(b) ? b.filter((x) => x.id !== id) : b)); return true; } };
}

/* ---------- the dashboard ---------- */
export function Home({ orders, beats }: { orders: List<MyOrder>; beats: BeatsState }) {
  return (
    <>
      <Plan orders={orders} />
      <div className="me-two">
        <Part title={w("Latest orders")} all={Array.isArray(orders) && orders.length > 3 ? "orders" : undefined}><OrderRows orders={orders} most={3} /></Part>
        <Part title={w("Latest pieces")} all={Array.isArray(beats.list) && beats.list.length > 3 ? "beats" : undefined}><BeatRows beats={beats} most={3} /></Part>
      </div>
    </>
  );
}
const Part = ({ title, all, children }: { title: string; all?: "orders" | "beats"; children: ReactNode }) => (
  <section className="me-part"><header><h2>{title}</h2>{all && <Link className="link" to="/account" search={{ view: all }} aria-label={w(all === "orders" ? "See all orders" : "See all pieces")}>{w("See all")}</Link>}</header>{children}</section>
);

/** What is running now, what is on its way, or neither. Only ever says what the orders say. */
function Plan({ orders }: { orders: List<MyOrder> }) {
  const [art, setArt] = useState(false), reduced = !!useReducedMotion();
  useEffect(() => setArt(true), []);
  const list = Array.isArray(orders) ? orders : [], now = Date.now();
  const on = list.filter((o) => o.status === "delivered" && o.endsAt && +new Date(o.endsAt) > now).sort((a, b) => +new Date(b.endsAt!) - +new Date(a.endsAt!))[0];
  const coming = list.find((o) => o.status === "paid" || o.status === "preparing");
  let body: ReactNode;
  if (orders === null) body = <p role="status">{w("One moment.")}</p>;
  else if (orders === "down") body = <><p className="me-line">{w("Your plan didn't load.")}</p><button type="button" className="btn" onClick={() => void loadMe(true)}>{w("Try again")}</button></>;
  else if (on) {
    const end = +new Date(on.endsAt!), start = on.startsAt ? +new Date(on.startsAt) : now, left = Math.ceil((end - now) / DAY), share = Math.min(1, Math.max(0, (end - now) / Math.max(1, end - start)));
    body = <>
      <div className="me-say"><p className="me-big"><span className="sunrise">{left}</span> <span>{left === 1 ? w("day left") : w("days left")}</span></p><p className="me-line">{w("{plan} of Premium.", { plan: planOf(on.plan).label })}<br />{w("Ends on {date}.", { date: day(on.endsAt!) })}</p></div>
      <div className="me-left" aria-hidden="true"><i style={{ width: `${share * 100}%` }} /></div>
      <div className="me-acts"><a className="btn" href={on.href}>{w("Open the order")}</a><BuyLink plan={on.plan} className="btn btn-line">{w("Buy more time")}</BuyLink><Reminder order={on} /></div>
    </>;
  } else if (coming) body = <>
    <div className="me-say"><p className="op-word"><span className="op-thin">{w("on its")}</span><span className="sunrise">{w("Way")}</span></p><p className="me-line">{w("{plan} of Premium.", { plan: planOf(coming.plan).label })}<br />{w("Paid on {date}.", { date: day(coming.paidAt) })}</p></div>
    <div className="me-acts"><a className="btn" href={coming.href}>{w("Follow the order")}</a></div></>;
  else body = <>
    <div className="me-say"><p className="op-word"><span className="op-thin">{w("nothing")}</span><span className="sunrise">{w("Playing")}</span></p><p className="me-line">{w("No plan is running on this account.")}</p></div>
    <div className="me-acts"><BuyLink plan={SHOP.defaultPlan}>{w("See the plans")}</BuyLink></div></>;
  return <section className="me-plan" aria-label={w("Your plan")}><div className="si-color" aria-hidden="true">{art && <ColorField reduced={reduced} />}</div>{body}</section>;
}
function Reminder({ order }: { order: MyOrder }) {
  const [said, setSaid] = useState("");
  const flip = async (on: boolean) => {
    const mark = (v: boolean) => changeOrder(order.id, { reminders: v });
    setSaid(""); mark(on);
    const r = await send(`/api/order/${order.id}/reminders`, { token: new URL(order.href, location.href).searchParams.get("t") ?? "", on }).catch(() => null);
    if (r?.status !== 200) { mark(!on); setSaid(w("That didn't save. Try again.")); }
  };
  return <><label className="si-check"><input type="checkbox" checked={order.reminders} onChange={(e) => void flip(e.target.checked)} />{w("Email me a week before it ends")}</label><p className="co-err" role="alert">{said}</p></>;
}

/* ---------- orders and beats ---------- */
export const Orders = ({ orders }: { orders: List<MyOrder> }) => <section className="me-part"><p className="quiet">{w("Everything bought while signed in, or with your email address.")}</p><OrderRows orders={orders} /></section>;
function OrderRows({ orders, most = 50 }: { orders: List<MyOrder>; most?: number }) {
  if (orders === null) return <p className="quiet">{w("One moment.")}</p>;
  if (orders === "down") return <div className="ac-none"><p className="quiet">{w("Your orders didn't load. They're safe.")}</p><button type="button" className="link" onClick={() => void loadMe(true)}>{w("Try again")}</button></div>;
  if (!orders.length) return <div className="ac-none"><p className="quiet">{w("Nothing bought yet.")}</p><BuyLink plan={SHOP.defaultPlan} className="link">{w("See the plans")}</BuyLink></div>;
  return <ul className="ac-rows">{orders.slice(0, most).map((o) => <li key={o.id}><a href={o.href}><b>{w("{plan} of Premium", { plan: planOf(o.plan).label })}</b><span>{o.total}, {day(o.paidAt)}</span><em>{state(o)}</em></a></li>)}</ul>;
}
export const Beats = ({ beats }: { beats: BeatsState }) => <section className="me-part"><p className="quiet">{w("Pieces you saved on Side B. Open one to play it or change it.")} <Link className="link" to="/side-b" reloadDocument>{w("Make a new one")}</Link></p><BeatRows beats={beats} can /></section>;
function BeatRows({ beats: { list, load, remove }, most = 100, can }: { beats: BeatsState; most?: number; can?: boolean }) {
  const [sure, setSure] = useState<string | null>(null), [said, setSaid] = useState("");
  if (list === null) return <p className="quiet">{w("One moment.")}</p>;
  if (list === "down") return <div className="ac-none"><p className="quiet">{w("Your pieces didn't load. They're safe.")}</p><button type="button" className="link" onClick={load}>{w("Try again")}</button></div>;
  if (!list.length) return <div className="ac-none"><p className="quiet">{w("Nothing saved yet.")}</p>{!can && <Link className="link" to="/side-b" reloadDocument>{w("Make a piece")}</Link>}</div>;
  const drop = async (id: string) => { setSaid(""); setSure(null); if (!(await remove(id))) setSaid(w("That piece wasn't deleted. Try again.")); };
  return (
    <><ul className="ac-rows">{list.slice(0, most).map((b) => <li key={b.id}><a href={`/studio#tape=${b.recipe}`}><b>{b.name}</b><span>{day(b.created_at)}</span></a>
      {can && (sure === b.id
        ? <span className="me-sure"><button type="button" className="link" autoFocus onClick={() => void drop(b.id)}>{w("Yes, delete")}<span className="sr-only"> {b.name}</span></button><button type="button" className="link" onClick={() => setSure(null)}>{w("Keep")}</button></span>
        : <button type="button" className="link" onClick={() => setSure(b.id)}>{w("Delete")}<span className="sr-only"> {b.name}</span></button>)}</li>)}</ul>
      <p className="co-err" role="alert">{said}</p></>
  );
}
