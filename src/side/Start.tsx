import { useEffect, useMemo, useState } from "react";
import { w } from "@/content/say";
import { useMe } from "@/lib/me";
import type { Beat } from "@/routes/api/beats";
import { ask } from "@/shop/api";
import { add, all, copy, drop, hand, put, read, rename, show, sync, type Kept } from "@/sideb/library";
import { barsOf, clock, endOf, notesIn, tickSeconds, type Piece } from "@/sideb/model";
import { saveProject } from "@/sideb/project";
import { store } from "@/sideb/store";
import { Btn, FileButton, MIDI_FILES, Menu, PIECE_FILES, SOUND_FILES, saveFile, under } from "@/sideb/view/parts";
import { HUES as SOFT } from "@/sideb/view/ui";
import { starter } from "@/sideb/starters";
import { PedalArt, SplitArt, TuneArt } from "./art";
import { End, Mark } from "./Top";
import { TOOLS } from "./tools";

const go = (to: string) => { location.href = to; };
const open = (k: Pick<Kept, "id" | "recipe">) => { show(k); go("/studio"); };
const fresh = () => { store.set("ask", "new"); go("/studio"); };
const bring = async (f: File) => { await hand(f); go("/studio"); };

/** A piece as it stands in the studio: a line for each track, a block for each clip, and the notes in them. */
function Shape({ piece, notes }: { piece: Piece; notes?: boolean }) {
  const T = Math.max(1, endOf(piece)), list = piece.layers.slice(0, 12), H = Math.max(3, list.length), pad = T * 0.0016;
  const inside = useMemo(() => { if (!notes) return ""; let d = "", n = 0; list.forEach((l, y) => { if (l.kind === "song") return; const every = [...notesIn(l, 0, T)].slice(0, 700); if (!every.length) return; const lo = Math.min(...every.map((q) => q.p)), hi = Math.max(...every.map((q) => q.p)); for (const q of every) { if (n++ > 2600) return; const h = 0.09, at = y + 0.16 + (hi === lo ? 0.3 : (1 - (q.p - lo) / (hi - lo)) * 0.6), long = Math.max(T * 0.0022, (l.kind === "drums" ? T * 0.0032 : q.d - T * 0.0008)); d += `M${q.t.toFixed(0)} ${at.toFixed(3)}h${long.toFixed(1)}v${h}h-${long.toFixed(1)}z`; } }); return d; }, [piece, notes]); // eslint-disable-line react-hooks/exhaustive-deps
  return <svg className="sb-song" viewBox={`0 0 ${T} ${H}`} preserveAspectRatio="none" aria-hidden="true">{list.map((l, y) => l.parts.map((x) => <rect key={x.id} x={x.at + pad / 2} y={y + 0.06} width={Math.max(pad, x.len - pad)} height={0.88} fill={SOFT[l.hue]} opacity={l.mute ? 0.3 : 1} />))}<path d={inside} fill="#0d0d0f" /></svg>;
}
const when = (t: number) => { const d = new Date(t), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return days <= 0 ? w("Today") : days === 1 ? w("Yesterday") : d.toLocaleDateString(undefined, { day: "numeric", month: "short", ...(days > 300 && { year: "numeric" }) }); };
const facts = (p: Piece) => w("{time}, {n} BPM", { time: clock(barsOf(p) ? endOf(p) * tickSeconds(p.bpm) : 0), n: p.bpm });

/** Drawn until there is something of one's own. */
const DEMO = starter(3);
/** The page in front of Side B: go on where you were, start something, or pick another tool. */
export default function Start() {
  const [list, setList] = useState<Kept[] | null>(null), [wrong, setWrong] = useState(false), [gone, setGone] = useState<Kept | null>(null), [most, setMost] = useState(6);
  useEffect(() => { // Links to a piece from before the studio had an address of its own.
    if (location.hash.startsWith("#tape=")) { location.replace(`/studio${location.hash}`); return; }
    const look = () => void sync().then((l) => { setWrong(!l); setList(l ?? []); }); look();
    const back = (e: PageTransitionEvent) => { if (e.persisted) look(); }; addEventListener("pageshow", back); return () => removeEventListener("pageshow", back);
  }, []);
  useEffect(() => { if (!gone) return; const t = setTimeout(() => setGone(null), 9000); return () => clearTimeout(t); }, [gone]);
  const now = list?.[0], piece = useMemo(() => (now ? read(now.recipe) : null), [now]), look = () => void all().then((l) => setList(l ?? []));
  const [studio, guitar, splitter, tuner] = TOOLS;
  return (
    <div className="st sb">
      <header className="st-head sb-head"><div className="st-left"><Mark /></div><div className="st-right"><End /></div></header>
      <main>
        <h1>{w("What do you want to do?")}</h1>
        <div className="sb-tools">
          <section className="sb-studio" data-ready={list ? "" : undefined} aria-label={w(studio.name)}>
            <a className="sb-pic" href={studio.to} tabIndex={-1} aria-hidden="true" onClick={(e) => { if (!now) { e.preventDefault(); fresh(); } }}><Shape piece={piece ?? DEMO} notes /></a>
            <div className="sb-say"><h2>{w(studio.name)}</h2><p>{now && piece ? <><b>{now.name}</b> {when(now.at)}, {facts(piece)}</> : w(studio.about)}</p></div>
            <div className="sb-do">
              {now && <button type="button" className="btn" data-first="" onClick={() => open(now)}><span>{w("Continue")}</span></button>}
              <button type="button" className={now ? "btn-line" : "btn"} data-first={now ? undefined : ""} onClick={fresh}><span>{w("New project")}</span></button>
              <FileButton words={w("Open a file")} pick={(f) => void bring(f)} accept={`${PIECE_FILES},${SOUND_FILES},${MIDI_FILES}`} className="btn-line" />
            </div>
          </section>
          {([[guitar, PedalArt], [splitter, SplitArt], [tuner, TuneArt]] as const).map(([t, Art]) => <a key={t.id} className="sb-tool" href={t.to}><Art className="sb-art" /><span><b>{w(t.name)}</b><small>{w(t.about)}</small></span></a>)}
        </div>
        {!!list?.length && <section className="sb-list" aria-labelledby="sb-mine"><h2 id="sb-mine">{w("Your projects")}</h2>
          <ul>{list.slice(0, most).map((k) => <Row key={k.id} k={k} look={look} gone={setGone} />)}</ul>
          {list.length > most && <button type="button" className="link" onClick={() => setMost(999)}>{w("Show all {n}", { n: list.length })}</button>}
        </section>}
        <Account list={list} />
        <p className="sb-foot">{wrong ? w("This browser isn't keeping projects. In a private window they are gone when you close it.") : w("Projects stay in this browser. Save one to your account in the studio to open it on any device.")}</p>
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
        : <button type="button" className="sb-row" onClick={() => open(k)}><b>{k.name}</b><Shape piece={p} /><span>{facts(p)}</span><span>{when(k.at)}</span></button>}
      <Btn icon="more" label={w("More for {name}", { name: k.name })} aria-haspopup="menu" aria-expanded={!!menu} onClick={(e) => setMenu(under(e.currentTarget))} />
      {menu && <Menu at={menu} label={k.name} close={() => setMenu(null)} acts={[{ name: w("Rename"), run: () => setName(k.name) }, { name: w("Duplicate"), run: () => void copy(k, w("{name} copy", { name: k.name })).then(look) }, { name: w("Download the project file"), run: () => void saveProject(p).then((b) => saveFile(b, `${k.name.replace(/[\\/:*?"<>|]/g, "") || "side-b"}.sideb`)) }, { name: w("Delete"), apart: true, run: () => void drop(k).then(() => { gone(k); look(); }) }]} />}
    </li>
  );
}

/** What someone saved to their account on any device, without what is in the list above already. */
function Account({ list }: { list: Kept[] | null }) {
  const { status, me } = useMe(), [mine, setMine] = useState<Beat[]>([]);
  useEffect(() => { if (status === "in" && me?.complete) void ask("/api/beats").then(async (r) => { if (r.ok) setMine(((await r.json()) as { beats?: Beat[] }).beats ?? []); }).catch(() => { /* the list above still works */ }); }, [status, me?.complete]);
  const more = mine.filter((b) => !list?.some((k) => k.recipe === b.recipe)); if (!list || !more.length) return null;
  return <section className="sb-list" aria-labelledby="sb-kept"><h2 id="sb-kept">{w("In your account")}</h2><ul>{more.map((b) => { const p = read(b.recipe); return p && <li key={b.id}><button type="button" className="sb-row" onClick={() => void add({ ...p, name: b.name }).then(open)}><b>{b.name}</b><Shape piece={p} /><span>{facts(p)}</span><span>{when(+new Date(b.created_at))}</span></button></li>; })}</ul></section>;
}
