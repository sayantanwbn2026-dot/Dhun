import { useEffect, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Details, Page } from "@/account/parts";
import { SHOP } from "@/config";
import { countryOf } from "@/lib/countries";
import { loadMe, setMe, useMe, type MeView, type MyOrder } from "@/lib/me";
import type { Beat } from "@/routes/api/beats";
import { send } from "@/shop/api";
import { planOf } from "@/shop/money";
import { BuyLink } from "@/components/ui/BuyButton";

export const Route = createFileRoute("/account")({
  head: () => ({ meta: [{ title: `Your account | ${SHOP.brand}` }, { name: "robots", content: "noindex" }] }),
  component: Account,
});
const day = (d: string | Date) => new Date(d).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });
const STATUS: Record<string, string> = { paid: "Paid", preparing: "Being prepared", delivered: "Delivered", refunded: "Refunded", disputed: "On hold" };

function Account() {
  const { status, me, orders } = useMe(false), navigate = useNavigate();
  useEffect(() => { void loadMe(true); }, []);
  useEffect(() => { if (status === "out") void navigate({ to: "/sign-in", replace: true }); if (status === "in" && me && !me.complete) void navigate({ to: "/welcome", replace: true }); }, [status, me, navigate]);
  if (status === "down") return <Page words={["your", "Place"]} title="We couldn't load your account"><button type="button" className="btn" onClick={() => void loadMe(true)}>Try again</button></Page>;
  if (!me?.complete) return <Page words={["your", "Place"]} title="Your account"><p className="quiet">One moment.</p></Page>;
  return (
    <Page words={["your", "Place"]} title={`Hello, ${me.name!.split(" ")[0]}`}>
      {me.owner && <p className="ac-owner">You own this shop. <Link className="link" to="/desk">Open the desk</Link></p>}
      <Orders orders={orders} />
      <Beats />
      <You me={me} />
      <Leave />
    </Page>
  );
}

function Orders({ orders }: { orders: MyOrder[] | null }) {
  return (
    <section className="ac-part"><h2>Orders</h2>
      {orders === null ? <p className="quiet">One moment.</p> : !orders.length ? <div className="ac-none"><p className="quiet">Nothing bought yet. Orders made with this email show up here.</p><BuyLink plan={SHOP.defaultPlan} className="link">See the plans</BuyLink></div>
        : <ul className="ac-rows">{orders.map((o) => <li key={o.id}><a href={o.href}><b>{planOf(o.plan).label} of Premium</b><span>{o.total}, {day(o.paidAt)}</span><em>{STATUS[o.status] ?? o.status}{o.status === "delivered" && o.endsAt ? ` until ${day(o.endsAt)}` : ""}</em></a></li>)}</ul>}
    </section>
  );
}
function Beats() {
  const [beats, setBeats] = useState<Beat[] | null | "down">(null);
  useEffect(() => { void fetch("/api/beats").then(async (r) => setBeats(r.ok ? (await r.json()).beats : "down")).catch(() => setBeats("down")); }, []);
  const remove = async (id: string) => { const r = await send("/api/beats", { remove: id }).catch(() => null); if (r?.status === 200) setBeats((b) => (Array.isArray(b) ? b.filter((x) => x.id !== id) : b)); };
  return (
    <section className="ac-part"><h2>Saved beats</h2>
      {beats === null ? <p className="quiet">One moment.</p> : beats === "down" ? <p className="quiet">Your beats didn't load. Reload the page to try again.</p>
        : !beats.length ? <div className="ac-none"><p className="quiet">Beats you save on Side B are kept here.</p><Link className="link" to="/side-b">Make one</Link></div>
        : <ul className="ac-rows">{beats.map((b) => <li key={b.id}><a href={`/side-b#tape=${b.recipe}`}><b>{b.name}</b><span>{day(b.created_at)}</span></a><button type="button" className="link" onClick={() => void remove(b.id)}>Delete<span className="sr-only"> {b.name}</span></button></li>)}</ul>}
    </section>
  );
}
function You({ me }: { me: MeView }) {
  const [edit, setEdit] = useState(false);
  return (
    <section className="ac-part"><h2>Your details</h2>
      {edit ? <Details me={me} save="Save changes" onSaved={() => setEdit(false)} onCancel={() => setEdit(false)} /> : (
        <><dl className="ac-facts"><div><dt>Name</dt><dd>{me.name}</dd></div><div><dt>Email</dt><dd>{me.email}</dd></div><div><dt>Location</dt><dd>{me.city}, {countryOf(me.country)?.name}</dd></div><div><dt>Phone</dt><dd>{me.phone}</dd></div></dl>
          <button type="button" className="link" onClick={() => setEdit(true)}>Change your details</button></>)}
    </section>
  );
}
function Leave() {
  const [sure, setSure] = useState(false), [said, setSaid] = useState("");
  const out = async () => { const r = await send("/api/auth/out", {}).catch(() => null); if (r?.status === 200) { setMe({ status: "out", me: null, orders: null }); location.href = "/"; } else setSaid("We couldn't sign you out. Try again."); };
  const erase = async () => { const r = await send("/api/me/delete", { sure: true }).catch(() => null); if (r?.status === 200) location.href = "/"; else setSaid("We couldn't delete the account. Nothing was removed. Try again."); };
  return (
    <section className="ac-part ac-leave">
      <button type="button" className="btn btn-line" onClick={() => void out()}>Sign out</button>
      {sure ? <div className="ac-sure" role="alert"><p>This removes your details and saved beats for good. Records of paid orders stay with the shop.</p><button type="button" className="link" onClick={() => void erase()}>Yes, delete my account</button><button type="button" className="link" onClick={() => setSure(false)}>Keep it</button></div>
        : <button type="button" className="link" onClick={() => setSure(true)}>Delete account</button>}
      <p className="co-err" role="alert">{said}</p>
    </section>
  );
}
