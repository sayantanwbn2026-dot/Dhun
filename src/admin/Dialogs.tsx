import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { FIXED, LOOK } from "@/content/defaults";
import { KINDS, SLUG, TAKEN, cleanPage } from "@/content/schema";
import type { Block, PageDoc, Values } from "@/content/types";
import { Cross, slugOf } from "./Fields";
import { Glyph } from "./Glyph";
import { addPage, ask, change, changed, discard, movePage, own, pageOf, publish, reason, removePage, say, st, useAdmin } from "./state";

export function Box({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const d = box.current!; if (!d.open) d.showModal(); }, []);
  return (
    <dialog ref={box} className="ad-box" data-wide={wide || undefined} aria-labelledby={id} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) box.current!.close(); }}>
      <div className="ad-box-in">
        <header><h2 id={id}>{title}</h2><button type="button" className="ad-x" aria-label="Close" onClick={() => box.current!.close()}><Cross /></button></header>
        {children}
      </div>
    </dialog>
  );
}
export const PARTS: Record<string, string> = { site: "Menu and footer", shop: "Shop and prices", countries: "Prices by country", design: "Design", words: "Other words" };
export const nameOf = (id: string) => PARTS[id] ?? pageOf(id)?.name ?? id;
const FEW = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
export function ago(at: string) {
  const s = (Date.parse(at) - Date.now()) / 1000;
  if (s > -60) return "just now";
  for (const [unit, n] of [["minute", 60], ["hour", 3600], ["day", 86400]] as const) if (-s < n * (unit === "day" ? 30 : unit === "hour" ? 24 : 60)) return FEW.format(Math.round(s / n), unit);
  return new Date(at).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });
}

export function Publish({ onClose, onOpen }: { onClose: () => void; onOpen: (id: string) => void }) {
  useAdmin();
  const list = changed(), [off, setOff] = useState<string[]>([]), [busy, setBusy] = useState(false), [bad, setBad] = useState(""), picked = list.filter((id) => !off.includes(id));
  const go = async () => { setBusy(true); setBad(""); try { await publish(picked); onClose(); } catch (e) { setBad(reason(e)); setBusy(false); } };
  return (
    <Box title={list.length ? "Put these changes on the site" : "Everything is published"} onClose={onClose}>
      {list.length ? <>
        <ul className="ad-changes">{list.map((id) => (
          <li key={id}>
            <label><input type="checkbox" checked={!off.includes(id)} onChange={(e) => setOff(e.target.checked ? off.filter((x) => x !== id) : [...off, id])} /><span>{nameOf(id)}</span><span>{own(id) && !st.docs[id].at ? "New page" : st.docs[id].saved ? `Changed ${ago(st.docs[id].saved!)}` : "Changed"}</span></label>
            <div className="ad-acts"><button type="button" className="link" onClick={() => { onClose(); onOpen(id); }}>Open</button>{st.docs[id].at || !own(id) ? <button type="button" className="link" onClick={() => { discard(id); say(`${nameOf(id)} is back to what the site shows. Undo brings your changes back.`); }}>Discard changes</button> : null}</div>
          </li>
        ))}</ul>
        <p className="co-err" role="alert">{bad}</p>
        <div className="ad-end"><button type="button" className="btn" disabled={busy || !picked.length} onClick={go}>{busy ? "Publishing" : picked.length === list.length ? "Publish" : `Publish ${picked.length} of ${list.length}`}</button></div>
      </> : <p>There is nothing new to publish. Whatever you change is kept here until you put it on the site.</p>}
    </Box>
  );
}

export function Sure({ title, text, action, no = "Keep it", onYes, onClose }: { title: string; text: string; action: string; no?: string; onYes: () => Promise<unknown>; onClose: () => void }) {
  const [busy, setBusy] = useState(false), [bad, setBad] = useState("");
  return (
    <Box title={title} onClose={onClose}>
      <p>{text}</p><p className="co-err" role="alert">{bad}</p>
      <div className="ad-end"><button type="button" className="btn btn-line" onClick={onClose}>{no}</button><button type="button" className="btn" disabled={busy} onClick={async () => { setBusy(true); try { await onYes(); onClose(); } catch (e) { setBad(reason(e)); setBusy(false); } }}>{action}</button></div>
    </Box>
  );
}

/* ---------- pages ---------- */
const uid = () => Math.random().toString(36).slice(2, 7).padEnd(5, "0");
export const makeBlock = (type: string, v: Values = {}): Block => ({ id: `${type}-${uid()}`, type, on: true, look: { ...LOOK }, v: { ...KINDS[type].make(), ...v } });
const STARTS: { id: string; name: string; tip: string; kinds: string[]; make: (name: string) => Partial<PageDoc> }[] = [
  { id: "project", name: "Project", tip: "Pictures, details and the story behind it.", kinds: ["cover", "details", "split", "gallery"], make: (n) => ({ kind: "project", blocks: [makeBlock("cover", { title: n, layout: "below", text: "One or two sentences about this project." }), makeBlock("details", { title: "Details", items: [{ label: "Year", text: String(new Date().getFullYear()) }, { label: "What it is", text: "" }, { label: "Made by", text: "{brand}" }] }), makeBlock("text", { title: "The idea", text: "Write what you set out to do." }), makeBlock("split", { title: "Up close", text: "Say what this picture shows." }), makeBlock("gallery", { columns: 2 }), makeBlock("action", { title: "See the plans", buttons: [{ label: "See the plans", to: "/#plans", style: "solid" }] })] }) },
  { id: "landing", name: "Landing page", tip: "One offer, explained, with the plans on it.", kinds: ["cover", "cards", "plans", "questions"], make: (n) => ({ kind: "page", blocks: [makeBlock("cover", { title: n, buttons: [{ label: "Get {plan}", to: "/checkout", style: "solid" }] }), makeBlock("cards", { title: "Why" }), { ...makeBlock("plans"), look: { ...LOOK, anchor: "plans" } }, makeBlock("questions"), makeBlock("action")] }) },
  { id: "text", name: "Text page", tip: "Terms, refunds or anything that is mostly words.", kinds: ["clauses"], make: (n) => ({ kind: "page", blocks: [makeBlock("clauses", { title: n })] }) },
  { id: "blank", name: "Blank", tip: "A heading, and the rest is up to you.", kinds: ["cover"], make: (n) => ({ kind: "page", blocks: [makeBlock("cover", { title: n })] }) },
];
const slugBad = (s: string, but = "") => (!s ? "Give the page an address." : !SLUG.test(s) ? "Use letters, numbers and dashes." : s !== but && (TAKEN.includes(s) || st.docs[`page:${s}`]) ? "That address is already used. Choose another." : "");
function SlugField({ v, set, bad }: { v: string; set: (v: string) => void; bad: string }) {
  const id = useId();
  return <div className="ad-f"><div className="co-field ad-hash"><label htmlFor={id}>Address</label><span aria-hidden="true">/</span><input id={id} value={v} spellCheck={false} autoComplete="off" aria-invalid={!!bad || undefined} onChange={(e) => set(slugOf(e.target.value))} /></div><p className="co-err ad-err" role="alert">{bad}</p></div>;
}
export function NewPage({ onClose, onOpen, copy }: { onClose: () => void; onOpen: (id: string) => void; copy?: string }) {
  const [name, setName] = useState(copy ? `${pageOf(copy).name} copy` : ""), [slug, setSlug] = useState<string | null>(null), [kind, setKind] = useState("project"), [bad, setBad] = useState(""), [busy, setBusy] = useState(false), [tried, setTried] = useState(false), id = useId();
  const address = slug ?? slugOf(name).replace(/-+$/, ""), wrong = tried ? slugBad(address) : "";
  const make = async (e: FormEvent) => {
    e.preventDefault(); setTried(true);
    if (!name.trim() || slugBad(address) || busy) return;
    setBusy(true); setBad("");
    const n = name.trim(), base = copy ? structuredClone(pageOf(copy)) : (cleanPage(address, { name: n, ...STARTS.find((s) => s.id === kind)!.make(n) }));
    try { onOpen(await addPage(address, { ...base, name: n, title: copy ? base.title : `${n} | {brand}` })); onClose(); } catch (x) { setBad(reason(x)); setBusy(false); }
  };
  return (
    <Box title={copy ? "Copy this page" : "New page"} onClose={onClose} wide={!copy}>
      <form className="ad-form" onSubmit={make} noValidate>
        <div className="ad-f"><div className="co-field"><label htmlFor={id}>Name</label><input id={id} autoFocus value={name} maxLength={60} autoComplete="off" aria-invalid={(tried && !name.trim()) || undefined} onChange={(e) => setName(e.target.value)} /></div><p className="co-err ad-err" role="alert">{tried && !name.trim() ? "Give the page a name." : ""}</p></div>
        <SlugField v={address} set={setSlug} bad={name.trim() ? wrong : ""} />
        {!copy && <fieldset className="ad-starts"><legend>Start from</legend>{STARTS.map((s) => <label key={s.id}><input type="radio" name="start" checked={kind === s.id} onChange={() => setKind(s.id)} /><span className="ad-start-pic" aria-hidden="true">{s.kinds.map((k) => <Glyph key={k} kind={k} />)}</span><span>{s.name}</span><span>{s.tip}</span></label>)}</fieldset>}
        <p className="co-err" role="alert">{bad}</p>
        <div className="ad-end"><p className="ad-tip">Nobody can see it until you publish it.</p><button className="btn" disabled={busy}>{copy ? "Make the copy" : "Make the page"}</button></div>
      </form>
    </Box>
  );
}

export function Address({ id, onClose, onOpen }: { id: string; onClose: () => void; onOpen: (id: string) => void }) {
  const was = id.slice(5), [slug, setSlug] = useState(was), [bad, setBad] = useState(""), [busy, setBusy] = useState(false);
  const go = async (e: FormEvent) => { e.preventDefault(); const w = slugBad(slug, was); if (w) { setBad(w); return; } if (slug === was) { onClose(); return; } setBusy(true); try { onOpen(await movePage(id, slug)); onClose(); } catch (x) { setBad(reason(x)); setBusy(false); } };
  return (
    <Box title="Change the address" onClose={onClose}>
      <form className="ad-form" onSubmit={go} noValidate>
        <p>{st.docs[id].at ? "This happens on the site straight away. Links to the old address will stop working, so change them too." : "Nobody has seen this page yet, so nothing else has to change."}</p>
        <SlugField v={slug} set={(v) => { setSlug(v); setBad(""); }} bad={bad} />
        <div className="ad-end"><button className="btn" disabled={busy}>Change it</button></div>
      </form>
    </Box>
  );
}
export function Delete({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => void }) {
  return <Sure title={`Delete ${pageOf(id).name}?`} text={`${st.docs[id].at ? "The page leaves the site straight away." : "Nobody has seen this page yet."} If you want it back later, make a new page with the address ${id.slice(5)} and look in its Earlier versions. Its pictures stay in your library.`} action="Delete the page" onYes={async () => { await removePage(id); onDone(); }} onClose={onClose} />;
}
export function History({ id, onClose }: { id: string; onClose: () => void }) {
  const [list, setList] = useState<{ n: number; at: string }[] | null>(null), [bad, setBad] = useState("");
  useEffect(() => { ask<{ versions: { n: number; at: string }[] }>({ do: "history", id }).then((r) => setList(r.versions), (e) => setBad(reason(e))); }, [id]);
  const back = async (n: number) => { try { const { body } = await ask<{ body: unknown }>({ do: "version", id, n }); if (!body) throw new Error(); change(id, body); say("That version is in the editor. Publish to put it on the site."); onClose(); } catch (e) { setBad(reason(e)); } };
  return (
    <Box title={`Earlier versions of ${nameOf(id)}`} onClose={onClose}>
      {list ? list.length ? <ul className="ad-changes">{list.map((v) => <li key={v.n}><p><span>{new Date(v.at).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" })}</span><span>{ago(v.at)}</span></p><button type="button" className="link" onClick={() => void back(v.n)}>Bring back</button></li>)}</ul> : <p>When you publish, the version it replaces is kept here. There are none yet.</p> : !bad && <p>Loading</p>}
      <p className="co-err" role="alert">{bad}</p>
    </Box>
  );
}
export const isFixed = (id: string) => FIXED.includes(id.slice(5));
