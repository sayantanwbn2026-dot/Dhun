import { useEffect, useMemo, useState } from "react";
import { w } from "@/content/say";
import { useMe } from "@/lib/me";
import type { Beat } from "@/routes/api/beats";
import { ask } from "@/shop/api";
import { add, all, copy, drop, hand, put, read, rename, show, sync, type Kept } from "@/sideb/library";
import { barsOf, clock, endOf, tickSeconds, type Piece } from "@/sideb/model";
import { saveProject } from "@/sideb/project";
import { store } from "@/sideb/store";
import { Btn, FileButton, MIDI_FILES, Menu, PIECE_FILES, SOUND_FILES, saveFile, under } from "@/sideb/view/parts";
import { LINES } from "./art";
import { End, Mark } from "./Top";
import { TOOLS } from "./tools";

const go = (to: string) => { location.href = to; };
const open = (k: Pick<Kept, "id" | "recipe">) => { show(k); go("/studio"); };
const fresh = () => { store.set("ask", "new"); go("/studio"); };
const bring = async (f: File) => { await hand(f); go("/studio"); };

const when = (t: number) => { const d = new Date(t), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return days <= 0 ? w("Today") : days === 1 ? w("Yesterday") : d.toLocaleDateString(undefined, { day: "numeric", month: "short", ...(days > 300 && { year: "numeric" }) }); };
const facts = (p: Piece) => w("{time}, {n} BPM", { time: clock(barsOf(p) ? endOf(p) * tickSeconds(p.bpm) : 0), n: p.bpm });

/** How many projects show before someone asks for all of them: what fits under the tools without scrolling. */
const FIRST = 3;
/** The page in front of Side B, on one screen: pick a tool, or go on with a project. */
export default function Start() {
  const [list, setList] = useState<Kept[] | null>(null), [wrong, setWrong] = useState(false), [gone, setGone] = useState<Kept | null>(null), [every, setEvery] = useState(false);
  useEffect(() => { // Links to a piece from before the studio had an address of its own.
    if (location.hash.startsWith("#tape=")) { location.replace(`/studio${location.hash}`); return; }
    const look = () => void sync().then((l) => { setWrong(!l); setList(l ?? []); }); look();
    const back = (e: PageTransitionEvent) => { if (e.persisted) look(); }; addEventListener("pageshow", back); return () => removeEventListener("pageshow", back);
  }, []);
  useEffect(() => { if (!gone) return; const t = setTimeout(() => setGone(null), 9000); return () => clearTimeout(t); }, [gone]);
  const now = list?.[0], look = () => void all().then((l) => setList(l ?? [])), kept = useAccount(list), total = (list?.length ?? 0) + kept.length;
  const rows = [...(list ?? []).map((k) => <Row key={k.id} k={k} look={look} gone={setGone} />), ...kept.map((b) => <Saved key={b.id} b={b} />)];
  return (
    <div className="st sb" data-every={every || undefined}>
      <header className="st-head sb-head"><div className="st-left"><Mark /></div><div className="st-right"><End /></div></header>
      <main>
        <h1>{w("What do you want to do?")}</h1>
        <nav className="sb-tools" data-ready={list ? "" : undefined} aria-label={w("Tools")}>
          {TOOLS.map((t) => <a key={t.id} className="sb-tool" href={t.to} onClick={(e) => { if (t.id === "studio" && list && !now) { e.preventDefault(); fresh(); } }}>{LINES[t.id]}<span><b>{w(t.name)}</b><small>{w(t.about)}</small></span></a>)}
        </nav>
        <section className="sb-mine" aria-labelledby="sb-mine">
          <div className="sb-do">
            <h2 id="sb-mine">{w("Your projects")}</h2>
            <FileButton words={w("Open a file")} pick={(f) => void bring(f)} accept={`${PIECE_FILES},${SOUND_FILES},${MIDI_FILES}`} className="btn-line" />
            <button type="button" className="btn" onClick={fresh}><span>{w("New project")}</span></button>
          </div>
          {total > 0 ? <ul className="sb-list">{every ? rows : rows.slice(0, FIRST)}</ul> : list && <p className="sb-none">{wrong ? w("This browser isn't keeping projects. In a private window they are gone when you close it.") : w("What you make is kept here, in this browser.")}</p>}
          {total > FIRST && <button type="button" className="link" aria-expanded={every} onClick={() => setEvery(!every)}>{every ? w("Show fewer") : w("Show all {n}", { n: total })}</button>}
        </section>
      </main>
      {gone && <div className="st-note"><p role="status"><span>{w("{name} was deleted", { name: gone.name })}</span><button type="button" className="btn-line" onClick={() => { void put(gone).then(look); setGone(null); }}>{w("Undo")}</button></p></div>}
    </div>
  );
}

function Row({ k, look, gone }: { k: Kept; look: () => void; gone: (k: Kept) => void }) {
  const p = useMemo(() => read(k.recipe), [k.recipe]), [menu, setMenu] = useState<ReturnType<typeof under> | null>(null), [name, setName] = useState<string | null>(null);
  const named = () => { if (name !== null) void rename(k, name).then(look); setName(null); };
  if (!p) return null;
  return (
    <li>
      {name !== null ? <input autoFocus aria-label={w("Name of the project")} value={name} maxLength={40} onFocus={(e) => e.target.select()} onChange={(e) => setName(e.target.value)} onBlur={named} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setName(null); }} />
        : <button type="button" className="sb-row" onClick={() => open(k)}><b>{k.name}</b><span>{facts(p)}</span><span>{when(k.at)}</span></button>}
      <Btn icon="more" label={w("More for {name}", { name: k.name })} aria-haspopup="menu" aria-expanded={!!menu} onClick={(e) => setMenu(under(e.currentTarget))} />
      {menu && <Menu at={menu} label={k.name} close={() => setMenu(null)} acts={[{ name: w("Rename"), run: () => setName(k.name) }, { name: w("Duplicate"), run: () => void copy(k, w("{name} copy", { name: k.name })).then(look) }, { name: w("Download the project file"), run: () => void saveProject(p).then((b) => saveFile(b, `${k.name.replace(/[\\/:*?"<>|]/g, "") || "side-b"}.sideb`)) }, { name: w("Delete"), apart: true, run: () => void drop(k).then(() => { gone(k); look(); }) }]} />}
    </li>
  );
}

/** What someone saved to their account on any device, without what this browser has already. */
function useAccount(list: Kept[] | null) {
  const { status, me } = useMe(), [mine, setMine] = useState<Beat[]>([]);
  useEffect(() => { if (status === "in" && me?.complete) void ask("/api/beats").then(async (r) => { if (r.ok) setMine(((await r.json()) as { beats?: Beat[] }).beats ?? []); }).catch(() => { /* this browser's own still show */ }); }, [status, me?.complete]);
  return useMemo(() => (list ? mine.filter((b) => !list.some((k) => k.recipe === b.recipe) && read(b.recipe)) : []), [list, mine]);
}
function Saved({ b }: { b: Beat }) {
  const p = useMemo(() => read(b.recipe), [b.recipe]); if (!p) return null;
  return <li><button type="button" className="sb-row" onClick={() => void add({ ...p, name: b.name }).then(open)}><b>{b.name}</b><span>{w("In your account")}</span><span>{when(+new Date(b.created_at))}</span></button></li>;
}
