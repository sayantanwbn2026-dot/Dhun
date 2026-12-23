import { useDeferredValue, useMemo, useState } from "react";
import all from "virtual:words";
import type { WordsDoc } from "@/content/types";
import { Head } from "./PageEditor";
import { Grow } from "./Fields";
import { change, useAdmin } from "./state";

/** Where on the site the words are, by the folder they are written in. The first that fits wins. */
const AREAS: [name: string, tip: string, fits: RegExp][] = [
  ["Checkout", "Buying a plan, step by step.", /^shop\/(?!Order|money|Forms)/],
  ["Help and find an order", "The two forms on those pages.", /^shop\/Forms/],
  ["Order page", "What buyers see after paying.", /^shop\/Order|^routes\/order|^shop\/money/],
  ["Emails", "Sent to buyers about their order.", /^server\/mail/],
  ["Sign in and account", "Signing in, and the visitor's own page.", /^account\/|^routes\/(sign-in|account|welcome)/],
  ["Guitar", "The guitar processor beside Side B.", /^rig\/|^routes\/guitar/],
  ["Song splitter", "The page that takes a song apart.", /^split\/|^routes\/splitter/],
  ["Tuner", "The tuner page.", /^tuner\/|^routes\/tuner/],
  ["Side B start page", "The page in front of the studio, and Side B's own menu.", /^side\/|^routes\/side-b/],
  ["Studio", "The music maker.", /^sideb\/|^routes\/studio/],
  ["Menus and small labels", "Buttons and labels used around the site.", /./],
];
const GROUPS = AREAS.map(([name, tip]) => ({ name, tip, words: [...new Set(all.filter((f) => AREAS.find(([, , fits]) => fits.test(f.file))![0] === name).flatMap((f) => f.words))] })).filter((g) => g.words.length);

export function Words() {
  const { now } = useAdmin(), said = (now.words as WordsDoc).said, [find, setFind] = useState(""), q = useDeferredValue(find.trim().toLowerCase()), [open, setOpen] = useState<string | null>(null), [only, setOnly] = useState(false);
  const n = Object.keys(said).length;
  const shown = useMemo(() => GROUPS.map((g) => ({ ...g, words: g.words.filter((t) => (!only || t in said) && (!q || t.toLowerCase().includes(q) || (said[t] ?? "").toLowerCase().includes(q))) })).filter((g) => g.words.length), [q, only, said]);
  const set = (t: string, v: string) => { const next = { ...said }; if (v === t || !v.trim()) delete next[t]; else next[t] = v; change("words", { said: next }, `words.${t}`); };
  return (
    <>
      <Head title="Other words" />
      <div className="ad-body">
        <p className="ad-tip">Every label, message and button that isn't part of a page. Search for what you see on the site, then type over it.</p>
        <div className="co-field ad-find"><label htmlFor="wq">Find words</label><input id="wq" type="search" value={find} onChange={(e) => setFind(e.target.value)} /></div>
        {n > 0 && <div className="ad-acts"><button type="button" className="link" aria-pressed={only} onClick={() => setOnly(!only)}>{only ? "Show all of them" : `Show the ${n} you changed`}</button></div>}
        {!shown.length && <p>{only ? "You haven't changed any of these." : "Nothing matches. Words on pages are edited in the page itself."}</p>}
        {shown.map((g) => { const is = !!q || only || open === g.name; return (
          <div className="ad-list ad-wordset" key={g.name}>
            <button type="button" className="ad-area" aria-expanded={is} onClick={() => setOpen(is ? null : g.name)}><span>{g.name}</span><span>{g.words.length}</span></button>
            {is && <ul>{g.words.slice(0, 400).map((t) => <Word key={t} text={t} now={said[t]} set={(v) => set(t, v)} />)}</ul>}
          </div>
        ); })}
      </div>
    </>
  );
}
function Word({ text, now, set }: { text: string; now?: string; set: (v: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null), v = typed ?? now ?? text, holes = [...new Set(text.match(/\{[a-z_0-9]+\}/g) ?? [])], lost = holes.filter((h) => !v.includes(h));
  return (
    <li data-changed={now !== undefined || undefined}>
      <Grow value={v} aria-label={text} maxLength={1000} onChange={(t) => { setTyped(t); set(t); }} onBlur={() => setTyped(null)} />
      {now !== undefined && <p className="ad-tip"><span>Was:</span> {text} <button type="button" className="link" onClick={() => { setTyped(null); set(text); }}>Put it back</button></p>}
      {lost.length > 0 && typed !== null && <p className="ad-tip">{lost.join(" and ")} {lost.length > 1 ? "are" : "is"} missing. The site fills {lost.length > 1 ? "them" : "it"} in, for example with a number or a name.</p>}
    </li>
  );
}
