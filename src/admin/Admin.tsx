import { useCallback, useEffect, useRef, useState } from "react";
import { FIXED } from "@/content/defaults";
import { COUNTRY_FIELDS, DESIGN_FIELDS, SHOP_FIELDS, SITE_FIELDS } from "@/content/schema";
import type { Fields } from "@/content/fields";
import { pathOf } from "@/content/store";
import type { Values } from "@/content/types";
import { SHOP } from "@/config";
import { Box, History, NewPage, PARTS, Publish } from "./Dialogs";
import { Fills, Form, Picker } from "./Fields";
import { Login } from "./Login";
import { Head, PageEditor } from "./PageEditor";
import { Library } from "./Pictures";
import { PreviewPane } from "./PreviewPane";
import { Words } from "./Words";
import { Chats } from "./Chats";
import { Customers } from "./Customers";
import { Orders } from "./Orders";
import { change, changed, flush, isChanged, leave, listen, open as load, own, pageIds, pageOf, redo, say, undo, unsaved, useAdmin } from "./state";

/** `spot` is the kind of section where these settings show, so the preview can go to it. */
const FORMS: Record<string, { fields: Fields; tip: string; view: string; fills: boolean; spot?: string }> = {
  site: { fields: SITE_FIELDS, tip: "What every page shares: the logo, the menu at the top and the footer.", view: "home", fills: true },
  shop: { fields: SHOP_FIELDS, tip: "Your name, your prices and your promises. Pages and checkout use these everywhere.", view: "premium", fills: false, spot: "buy" },
  countries: { fields: COUNTRY_FIELDS, tip: "What Spotify charges in each country, for the comparisons. Check them against Spotify's own site.", view: "home", fills: false, spot: "grooves" },
  design: { fields: DESIGN_FIELDS, tip: "Colours and sizes for the whole site.", view: "home", fills: false },
};
const signedOut = () => void load();
/** The shop itself: people, chats and orders. These need the whole width, and nothing about them waits to be published. */
const SHOP_PARTS: Record<string, string> = { chats: "Chats", customers: "Customers", orders: "Orders" };
/** On a phone one of these fills the screen. */
type Tab = "list" | "edit" | "see";

export default function Admin({ at, sec, go }: { at: string; sec: string; go: (at: string, sec?: string) => void }) {
  const s = useAdmin();
  useEffect(() => { void load(); }, []);
  if (s.phase === "wait") return <div className="adm ad-wait"><p>Opening the editor</p></div>;
  if (s.phase === "down") return <div className="adm ad-wait"><div><p>The editor can't reach the database right now. Your site is still up.</p><button type="button" className="btn" onClick={() => void load()}>Try again</button></div></div>;
  if (s.phase === "out") return <div className="adm"><Login /></div>;
  return <Desk at={at in s.docs || at === "pictures" || at in SHOP_PARTS ? at : "page:home"} sec={sec} go={go} />;
}

function Desk({ at, sec, go }: { at: string; sec: string; go: (at: string, sec?: string) => void }) {
  const s = useAdmin(), [tab, setTab] = useState<Tab>("edit"), [box, setBox] = useState<"" | "publish" | "new" | "history">(""), [seen, setSeen] = useState(at.startsWith("page:") ? at.slice(5) : FORMS[at]?.view ?? "home");
  const [asked, setAsked] = useState<{ done: (n: string | null) => void } | null>(null), pick = useCallback(() => new Promise<string | null>((done) => setAsked({ done })), []);
  const list = changed(), body = useRef<HTMLDivElement>(null);
  const open = (to: string, sub?: string) => { go(to, sub); setTab("edit"); if (to.startsWith("page:")) setSeen(to.slice(5)); else if (FORMS[to] && !(["checkout", "sign-in"].includes(seen) && to !== "site")) setSeen(FORMS[to].view); };
  useEffect(() => { body.current?.scrollTo(0, 0); }, [at, sec]);
  useEffect(() => { if (at.startsWith("page:")) setSeen(at.slice(5)); }, [at]);

  const back = useCallback((id: string | null) => { if (id && id !== at) go(id); }, [at, go]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "z") { e.preventDefault(); back(e.shiftKey ? redo() : undo()); } else if (k === "y") { e.preventDefault(); back(redo()); } else if (k === "s") { e.preventDefault(); void flush().then(() => say("Saved. Publish to put it on the site.")); }
    };
    const stay = (e: BeforeUnloadEvent) => { if (unsaved()) { void flush(); e.preventDefault(); } };
    const hide = () => { if (document.visibilityState === "hidden" && unsaved()) void flush(); };
    addEventListener("keydown", key); addEventListener("beforeunload", stay); document.addEventListener("visibilitychange", hide);
    return () => { removeEventListener("keydown", key); removeEventListener("beforeunload", stay); document.removeEventListener("visibilitychange", hide); };
  }, [back]);

  useEffect(listen, []);
  const run = at in SHOP_PARTS, wide = run || at === "pictures";
  useEffect(() => { document.title = `${s.fresh ? `(${s.fresh}) ` : ""}${SHOP_PARTS[at] ?? "Edit the site"} | ${SHOP.brand}`; }, [s.fresh, at]);
  const page = at.startsWith("page:"), form = FORMS[at], href = page ? pathOf(at.slice(5)) : "/", live = !page || !!s.docs[at]?.at || FIXED.includes(at.slice(5));
  const state = s.trouble === "newer" ? "Not saved" : s.trouble ? "Not saved, trying again" : s.busy || unsaved() ? "Saving" : list.length ? "Saved, not published" : "All published";
  const spot = (form?.spot && s.docs[`page:${seen}`] && pageOf(`page:${seen}`).blocks.find((b) => b.type === form.spot && b.on)?.id) || null;
  const item = (id: string, name: string) => <li key={id}><button type="button" aria-current={at === id ? "page" : undefined} onClick={() => open(id)}><span>{name}</span>{id in s.docs && isChanged(id) && <i title={own(id) && !s.docs[id].at ? "Not published yet" : "Has changes that aren't published"}><span className="sr-only">Not published</span></i>}</button></li>;

  return (
    <Picker.Provider value={pick}>
      <div className="adm ad-desk" data-tab={tab} data-wide={wide || undefined} data-run={run || undefined}>
        <header className="ad-bar">
          <p className="ad-name">{SHOP.brand}</p>
          <p className="ad-state" role="status" data-bad={s.trouble ? "" : undefined}>{run && !s.trouble && !list.length ? "" : state}</p>
          <div className="ad-undo" hidden={wide}><button type="button" disabled={!s.undo.length} onClick={() => back(undo())} aria-label="Undo" title="Undo (Ctrl Z)"><Turn /></button><button type="button" disabled={!s.redo.length} onClick={() => back(redo())} aria-label="Redo" title="Redo (Ctrl Shift Z)"><Turn flip /></button></div>
          {live && <a className="link" href={href} target="_blank" rel="noreferrer">Open the site</a>}
          <button type="button" className="btn" onClick={() => setBox("publish")} data-idle={!list.length || undefined}>Publish{list.length ? <span> {list.length}</span> : null}</button>
        </header>
        <nav className="ad-nav" aria-label="Parts of the site">
          <h2>Your shop</h2>
          <ul>{Object.entries(SHOP_PARTS).map(([id, name]) => <li key={id}><button type="button" aria-current={at === id ? "page" : undefined} onClick={() => { s.seek = ""; open(id); }}><span>{name}</span>{id === "chats" && s.fresh > 0 && <b className="ad-count"><span className="sr-only">New: </span>{s.fresh}</b>}</button></li>)}</ul>
          <h2>Pages</h2>
          <ul>{pageIds().map((id) => item(id, pageOf(id).name || id.slice(5)))}<li><button type="button" className="ad-new" onClick={() => setBox("new")}>New page</button></li></ul>
          <h2>Whole site</h2>
          <ul>{Object.entries(PARTS).map(([id, name]) => item(id, name))}{item("pictures", "Pictures")}</ul>
          <div className="ad-who"><p title={s.who}>{s.who}</p>{live && <a className="link ad-out" href={href} target="_blank" rel="noreferrer">Open the site</a>}<button type="button" className="link" onClick={() => void leave()}>Sign out</button></div>
        </nav>
        <div className="ad-edit" ref={body}>
          {s.trouble === "newer" && <p className="ad-note" role="alert">This was changed in another window, so your last change here wasn't saved. <button type="button" className="link" onClick={() => void load()}>Load the newest version</button></p>}
          {s.trouble === "size" && <p className="ad-note" role="alert">This page has become too large to save. Remove a section or shorten its text.</p>}
          {page ? <PageEditor key={at} id={at} sec={sec} go={(x) => go(at, x)} open={(id) => open(id)} />
            : at === "chats" ? <Chats id={sec} go={go} />
            : at === "customers" ? <Customers id={sec} go={go} />
            : at === "orders" ? <><Head title="Orders" /><div className="ad-body ad-list-page"><Orders start={s.seek} out={signedOut} go={open} /></div></>
            : at === "words" ? <Words />
            : at === "pictures" ? <><Head title="Pictures" /><div className="ad-body"><Library /></div></>
            : form && <Fills.Provider value={form.fills}><Head title={PARTS[at]}><button type="button" className="link" onClick={() => setBox("history")}>Earlier versions</button></Head><div className="ad-body"><p className="ad-tip">{form.tip}</p><Form fields={form.fields} v={s.now[at] as Values} onChange={(v, tag) => change(at, v, tag && at + tag)} /></div></Fills.Provider>}
        </div>
        {!wide && <PreviewPane view={seen} setView={(v) => { setSeen(v); if (`page:${v}` in s.docs && page) go(`page:${v}`); }} pick={page ? (at === `page:${seen}` && !/^(page|add.*)?$/.test(sec) ? sec : null) : spot} onPick={(id) => { go(`page:${seen}`, id); setTab("edit"); }} onOpen={(part) => open(part)} />}
        <div className="ad-tabbar" role="group" aria-label="Show">{([["list", "Menu"], ["edit", SHOP_PARTS[at] ?? (wide ? "Pictures" : "Edit")], ...(wide ? [] : [["see", "See it"]])] as [Tab, string][]).map(([t, name]) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>{name}</button>)}</div>
        <p className="ad-toast" role="status">{s.toast && <span>{s.toast}</span>}</p>
        {box === "publish" && <Publish onClose={() => setBox("")} onOpen={(id) => open(id)} />}
        {box === "new" && <NewPage onClose={() => setBox("")} onOpen={(id) => open(id)} />}
        {box === "history" && <History id={at} onClose={() => setBox("")} />}
        {asked && <Box title="Choose a picture" wide onClose={() => { asked.done(null); setAsked(null); }}><Library onPick={(n) => { asked.done(n); setAsked(null); }} /></Box>}
      </div>
    </Picker.Provider>
  );
}
const Turn = ({ flip }: { flip?: boolean }) => <svg viewBox="0 0 16 14" width="16" height="14" aria-hidden="true" style={flip ? { transform: "scaleX(-1)" } : undefined}><path d="M5.5 1L2 4.5 5.5 8M2 4.5h7.5a4 4 0 0 1 0 8H5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>;
