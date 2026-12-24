import { useCallback, useEffect, useRef, useState } from "react";
import { pathOf } from "@/content/store";
import { Lines, Write } from "@/chat/Room";
import type { Line } from "@/server/chat.server";
import type { ChatList, ChatRow, OpenChat } from "@/server/shop.server";
import { Sure, ago } from "./Dialogs";
import { Head } from "./PageEditor";
import { pageIds, pageOf, reason, say, setFresh, shop, st } from "./state";

type Show = "open" | "done" | "all";
/** The page by the name it has in the menu on the left. */
const placeOf = (path: string | null) => (!path ? "" : path === "/account" ? "their account" : pageOf(pageIds().find((id) => pathOf(id.slice(5)) === path) ?? "")?.name ?? path);
const nameOf = (c: { name: string | null; email: string | null }) => c.name ?? c.email ?? "Someone new";

/** Everyone who has written, newest first, with the chat that is open beside them. */
export function Chats({ id, go }: { id: string; go: (at: string, sec?: string) => void }) {
  const [list, setList] = useState<ChatList | null>(null), [show, setShow] = useState<Show>("open"), [find, setFind] = useState(""), [bad, setBad] = useState(""), [bell, setBell] = useState(() => ("Notification" in window ? Notification.permission : "denied"));
  const load = useCallback(async () => {
    try { const { list } = await shop<{ list: ChatList }>({ do: "chats", find, show }); setList(list); setFresh(list.unread); setBad(""); } catch (e) { setBad(reason(e)); }
  }, [find, show]);
  useEffect(() => {
    let timer = 0, gone = false;
    const loop = async () => { await load(); if (!gone) timer = window.setTimeout(() => void loop(), document.hidden ? 60_000 : 8000); };
    timer = window.setTimeout(() => void loop(), find ? 250 : 0);
    return () => { gone = true; clearTimeout(timer); };
  }, [load, find]);
  return (
    <div className="ad-chats" data-open={id || undefined}>
      <section className="ad-people" aria-label="Everyone who has written">
        <Head title="Chats">{bell === "default" && <button type="button" className="link" onClick={() => void Notification.requestPermission().then(setBell)}>Tell me about new ones</button>}</Head>
        <div className="ad-find-row">
          <div className="co-field ad-find"><label htmlFor="chat-find">Name, email or a word</label><input id="chat-find" type="search" value={find} onChange={(e) => setFind(e.target.value)} autoComplete="off" spellCheck={false} /></div>
          <div className="ad-tabs" role="group" aria-label="Show">{([["open", "Open"], ["done", "Done"], ["all", "All"]] as [Show, string][]).map(([k, name]) => <button key={k} type="button" aria-pressed={!find && show === k} onClick={() => { setFind(""); setShow(k); }}>{name}{k === "open" && list?.open ? ` ${list.open}` : ""}</button>)}</div>
        </div>
        {bad && <p className="co-err" role="alert">{bad}</p>}
        {!list ? !bad && <p className="ad-none">Loading the chats</p> : !list.chats.length ? <p className="ad-none">{find ? "Nobody and nothing matches that." : show === "done" ? "No chat is marked as done yet." : "Nobody is waiting. When someone writes on the site, it shows up here."}</p>
          : <ul>{list.chats.map((c) => <li key={c.id}><Row c={c} on={c.id === id} open={() => go("chats", c.id)} /></li>)}</ul>}
      </section>
      <section className="ad-talk" aria-label="The open chat">{id ? <Talk key={id} id={id} go={go} changed={() => void load()} /> : <p className="ad-none">Pick a chat to read it.</p>}</section>
    </div>
  );
}
function Row({ c, on, open }: { c: ChatRow; on: boolean; open: () => void }) {
  return (
    <button type="button" className="ad-one" aria-current={on || undefined} data-new={c.unread || undefined} onClick={open}>
      <span><b>{nameOf(c)}</b><time dateTime={c.last_at}>{ago(c.last_at)}</time></span>
      <span><span>{c.last ? `${c.last_us ? "You: " : ""}${c.last}` : "Nothing written yet"}</span>{c.unread > 0 && <i><span className="sr-only">New: </span>{c.unread}</i>}</span>
    </button>
  );
}

function Talk({ id, go, changed }: { id: string; go: (at: string, sec?: string) => void; changed: () => void }) {
  const [c, setC] = useState<OpenChat | null>(null), [bad, setBad] = useState(""), [sure, setSure] = useState(false), last = useRef(0), told = useRef(changed);
  told.current = changed;
  const add = useCallback((more: Line[]) => setC((c) => c && { ...c, messages: [...c.messages, ...more.filter((m) => !c.messages.some((o) => o.id === m.id))] }), []);
  useEffect(() => {
    let timer = 0, gone = false;
    const look = async () => {
      try {
        // Only while someone is really looking, because opening a chat marks it as read.
        if (!document.hidden) {
          const { chat } = await shop<{ chat: OpenChat }>({ do: "chat", id, since: last.current }), first = !last.current;
          if (gone) return;
          setC((old) => ({ ...chat, messages: old ? [...old.messages, ...chat.messages.filter((m) => !old.messages.some((o) => o.id === m.id))] : chat.messages }));
          if (chat.messages.length) { last.current = Math.max(last.current, chat.messages.at(-1)!.id); told.current(); } else if (first) told.current();
          setBad("");
        }
      } catch (e) { if (!gone) setBad(reason(e)); }
      if (!gone) timer = window.setTimeout(() => void look(), 4000);
    };
    void look();
    const back = () => { if (!document.hidden) { clearTimeout(timer); void look(); } };
    document.addEventListener("visibilitychange", back);
    return () => { gone = true; clearTimeout(timer); document.removeEventListener("visibilitychange", back); };
  }, [id]);
  const answer = async (text: string) => {
    try {
      const { line, mailed } = await shop<{ line: Line; mailed: boolean }>({ do: "answer", id, text });
      add([line]); setC((c) => c && { ...c, done: false });
      if (mailed) say("Sent. They aren't on the site, so it went to their email too.");
      told.current();
      return "";
    } catch (e) { return reason(e); }
  };
  const done = async () => { try { await shop({ do: "close", id, done: !c!.done }); setC({ ...c!, done: !c!.done }); say(c!.done ? "Back under Open." : "Done. If they write again, it comes back by itself."); told.current(); } catch (e) { setBad(reason(e)); } };
  if (!c) return <p className="ad-none" role="status">{bad || "Opening the chat"}</p>;
  const order = /^\/order\/([A-Z0-9]{6,16})$/.exec(c.page ?? "")?.[1], from = order ? `the page of order ${order}` : placeOf(c.page);
  return (
    <>
      <header className="ad-talk-head">
        <button type="button" className="ad-back" onClick={() => go("chats")}><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M8 1.5L3.5 6 8 10.5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>All chats</button>
        <div><h2>{nameOf(c)}</h2><p>{c.guest ? (c.email ? <>{c.name === null && "Not signed in. "}They typed this email, so check before you tell them about an order.</> : "Not signed in, and left no email.") : `${c.email}. Signed in.${c.blocked ? " Blocked." : ""}`}{from && ` Wrote from ${from}.`}</p></div>
        <div className="ad-acts">
          {order && <button type="button" className="link" onClick={() => { st.seek = order; go("orders"); }}>Open order</button>}
          {c.person && <button type="button" className="link" onClick={() => go("customers", c.person!)}>Open customer</button>}
          <button type="button" className="link" onClick={() => void done()}>{c.done ? "Open again" : "Done"}</button>
          <button type="button" className="link" onClick={() => setSure(true)}>Delete</button>
        </div>
      </header>
      {c.messages.length ? <Lines list={c.messages} mine="us" names={["You", nameOf(c)]} today="Today" before="Yesterday" /> : <p className="ad-none">Nothing written yet. Your message shows up in their chat on the site.</p>}
      {bad && <p className="co-err" role="alert">{bad}</p>}
      <Write label="Your answer" button="Send" focus send={answer} />
      {sure && <Sure title="Delete this chat?" text="Every message in it goes away, for them too. This can't be undone." action="Delete it" onYes={async () => { await shop({ do: "drop", id }); go("chats"); told.current(); say("The chat is deleted."); }} onClose={() => setSure(false)} />}
    </>
  );
}
