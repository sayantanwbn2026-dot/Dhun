import { useEffect, useRef, useState, type FormEvent } from "react";
import { Box } from "@/admin/parts";
import { dash, reason, say } from "@/admin/state";
import type { Kept, Reply } from "@/server/dash.server";
import { useAsk } from "./bits";

/** `{name}` becomes their first name, or goes away with the space before it when nobody knows it. */
export const filled = (text: string, name: string | null) => { const first = name?.trim().split(/\s+/)[0]; return text.replace(/( ?)\{name\}/g, (_, gap: string) => (first ? gap + first : "")); };

/** Answers that are given often, one press away from the writing box. */
export function Replies({ name, use }: { name: string | null; use: (text: string) => void }) {
  const ask = useAsk<{ kept: Kept }>({ do: "kept" }), list = ask.data?.kept.replies ?? [], [open, setOpen] = useState(false), [edit, setEdit] = useState(false), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", away); document.addEventListener("focusin", away); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("focusin", away); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div className="da-replies" ref={box}>
      <button type="button" className="link" ref={button} aria-expanded={open} onClick={() => setOpen(!open)}>Saved replies</button>
      {open && <div className="da-reply-list">
        {ask.bad ? <p className="co-err">{ask.bad}</p> : !ask.data ? <p className="ad-tip">Loading</p> : list.length ? <ul>{list.map((r, i) => <li key={i}><button type="button" onClick={() => { setOpen(false); use(filled(r.text, name)); }}><b>{r.name}</b><span>{filled(r.text, name)}</span></button></li>)}</ul> : <p className="ad-tip">Save the answers you give most often. Then each one is a single press.</p>}
        {ask.data && <button type="button" className="link" onClick={() => { setOpen(false); setEdit(true); }}>{list.length ? "Change them" : "Write the first one"}</button>}
      </div>}
      {edit && <Edit list={list} onClose={() => setEdit(false)} done={ask.again} />}
    </div>
  );
}
function Edit({ list, onClose, done }: { list: Reply[]; onClose: () => void; done: () => void }) {
  const next = useRef(list.length), [rows, setRows] = useState(() => (list.length ? list : [{ name: "", text: "" }]).map((r, i) => ({ ...r, id: i }))), [bad, setBad] = useState(""), [busy, setBusy] = useState(false);
  const set = (id: number, p: Partial<Reply>) => setRows(rows.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const go = async (e: FormEvent) => {
    e.preventDefault();
    const full = rows.map(({ name, text }) => ({ name: name.trim(), text: text.trim() })).filter((r) => r.name || r.text);
    if (full.some((r) => !r.name || !r.text)) return setBad("Every reply needs a name and its words.");
    setBusy(true); setBad("");
    try { await dash({ do: "replies", replies: full }); done(); onClose(); say("Saved."); } catch (x) { setBad(reason(x)); setBusy(false); }
  };
  return (
    <Box title="Saved replies" onClose={onClose} wide>
      <form className="da-form" onSubmit={go}>
        <p className="ad-tip">Write {"{name}"} where their first name should go.</p>
        <ul className="da-reply-edit">{rows.map((r) => (
          <li key={r.id}>
            <div className="co-field"><label htmlFor={`rn${r.id}`}>Name, for you</label><input id={`rn${r.id}`} maxLength={60} value={r.name} autoComplete="off" onChange={(e) => set(r.id, { name: e.target.value })} /></div>
            <div className="co-field co-area"><label htmlFor={`rt${r.id}`}>What it says</label><textarea id={`rt${r.id}`} rows={3} maxLength={2000} value={r.text} onChange={(e) => set(r.id, { text: e.target.value })} /></div>
            <button type="button" className="link" onClick={() => setRows(rows.filter((x) => x.id !== r.id))}>Remove</button>
          </li>))}</ul>
        {rows.length < 40 && <button type="button" className="ad-add" onClick={() => setRows([...rows, { id: ++next.current, name: "", text: "" }])}>Add a reply</button>}
        <p className="co-err" role="alert">{bad}</p>
        <div className="ad-end"><button type="button" className="btn btn-line" onClick={onClose}>Cancel</button><button className="btn" disabled={busy}>Save</button></div>
      </form>
    </Box>
  );
}
