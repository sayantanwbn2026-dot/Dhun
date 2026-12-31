import { useEffect, useRef, useState } from "react";
import { SHOP } from "@/config";
import { leave, useAdmin } from "@/admin/state";
import { Login } from "@/admin/Login";
import type { Todo } from "@/server/dash.server";
import type { Go } from "./bits";
import { Chats } from "./Chats";
import { Checkout } from "./Checkout";
import { Codes } from "./Codes";
import { Customers } from "./Customers";
import { Orders } from "./Orders";
import { Overview } from "./Overview";
import { Profit } from "./Profit";
import { Renewals } from "./Renewals";
import { Reviews } from "./Reviews";
import { enter, keepLooking, useNow } from "./state";
import { Activity, Team } from "./Team";

/** What the menu holds, in the order a day goes. The number says how much of it waits for a person. */
const MENU: [head: string, parts: [id: string, name: string, n?: (t: Todo) => number][]][] = [
  ["", [["home", "Overview"]]],
  ["Clients", [["orders", "Orders", (t) => t.waiting], ["chats", "Chats", (t) => t.unread], ["customers", "Customers"], ["renewals", "Renewals"], ["reviews", "Reviews"]]],
  ["Business", [["checkout", "Checkout"], ["profit", "Profit"]]],
  ["Set up", [["codes", "Automatic delivery"], ["team", "Team"], ["activity", "Activity"]]],
];
const NAMES = Object.fromEntries(MENU.flatMap(([, parts]) => parts.map(([id, name]) => [id, name])));
const QUICK = ["home", "orders", "chats", "customers"];

/** The business, apart from the editor: `/admin` changes the website, this runs the shop. */
export default function Dash({ at, sec, go }: { at: string; sec: string; go: Go }) {
  const s = useAdmin();
  useEffect(() => { void enter(); }, []);
  if (s.phase === "wait") return <div className="adm ad-wait"><p>Opening the dashboard</p></div>;
  if (s.phase === "down") return <div className="adm ad-wait"><div><p>The dashboard can't reach the shop right now. Your site is still up.</p><button type="button" className="btn" onClick={() => void enter()}>Try again</button></div></div>;
  if (s.phase === "out") return <div className="adm"><Login title="Run your shop" then={enter} /></div>;
  return <Desk at={at in NAMES ? at : "home"} sec={sec} go={go} />;
}

function Desk({ at, sec, go }: { at: string; sec: string; go: Go }) {
  const s = useAdmin(), { todo } = useNow(), [menu, setMenu] = useState(false), body = useRef<HTMLDivElement>(null);
  const open: Go = (to, sub) => { setMenu(false); go(to, sub); };
  useEffect(keepLooking, []);
  useEffect(() => { body.current?.scrollTo(0, 0); }, [at, sec]);
  const waits = todo ? todo.unread + todo.deliver : 0;
  useEffect(() => { document.title = `${waits ? `(${waits}) ` : ""}${NAMES[at]} | ${SHOP.brand}`; }, [waits, at]);
  const number = (id: string) => { const n = todo && MENU.flatMap(([, p]) => p).find(([x]) => x === id)?.[2]?.(todo); return n ? <b className="ad-count"><span className="sr-only">Waiting: </span>{n > 99 ? "99+" : n}</b> : null; };
  return (
    <div className="adm ad-desk da" data-tab={menu ? "list" : "edit"} data-wide="" data-run="">
      <header className="ad-bar">
        <p className="ad-name">{SHOP.brand}</p>
        <p className="ad-state" role="status" />
        <a className="link" href="/admin">Edit the site</a>
        <a className="link" href="/" target="_blank" rel="noreferrer">Open the site</a>
      </header>
      <nav className="ad-nav" aria-label="Dashboard">
        {MENU.map(([head, parts]) => <div key={head}>{head && <h2>{head}</h2>}<ul>{parts.map(([id, name]) => <li key={id}><button type="button" aria-current={at === id ? "page" : undefined} onClick={() => open(id)}><span>{name}</span>{number(id)}</button></li>)}</ul></div>)}
        <div className="ad-who"><p title={s.who}>{s.who}</p><a className="link ad-out" href="/admin">Edit the site</a><a className="link ad-out" href="/" target="_blank" rel="noreferrer">Open the site</a><button type="button" className="link" onClick={() => void leave()}>Sign out</button></div>
      </nav>
      <main className="ad-edit" ref={body}>
        {at === "home" ? <Overview go={open} /> : at === "orders" ? <Orders sec={sec} go={open} /> : at === "chats" ? <Chats id={sec} go={open} /> : at === "customers" ? <Customers id={sec} go={open} /> : at === "renewals" ? <Renewals go={open} />
          : at === "reviews" ? <Reviews go={open} /> : at === "checkout" ? <Checkout /> : at === "profit" ? <Profit /> : at === "codes" ? <Codes /> : at === "team" ? <Team /> : <Activity go={open} />}
      </main>
      <div className="ad-tabbar" role="group" aria-label="Show">{QUICK.map((id) => <button key={id} type="button" aria-pressed={!menu && at === id} onClick={() => open(id)}>{NAMES[id]}{number(id)}</button>)}<button type="button" aria-pressed={menu || !QUICK.includes(at)} onClick={() => setMenu(!menu)}>Menu</button></div>
      <p className="ad-toast" role="status">{s.toast && <span>{s.toast}</span>}</p>
    </div>
  );
}
