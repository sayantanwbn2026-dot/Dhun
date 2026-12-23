import { useState } from "react";
import { barOf, type Layer, type Note, type Part } from "../model";
import { padName, studio, useStudio } from "../studio";
import { around, chordal, fitting } from "../make";
import { toneOf } from "../sound/tones";
import { TOOLS, evenRow, fillRow, newBeat, newTune, turnRow, type Ground } from "../tools";
import { Btn } from "./ui";
import { k, w } from "@/content/say";

/* What can be done to many notes at once: to those that are picked, or to all of them. */
const ground = (x: Part): Ground => ({ loop: x.loop, snap: studio.s.snap, key: studio.s.piece, bar: barOf(studio.s.piece) });
/** A beat or a tune nobody has heard before, in the block that is open. */
export function newOne(l: Layer) {
  const x = studio.part; if (!x) return;
  const t = toneOf(l.sound), g = { ...ground(x), loop: x.loop }, low = Math.max(t.low, t.home - 10), notes = l.kind === "drums" ? newBeat(g) : newTune(g, low, Math.min(t.high, low + 24), fitting(around(studio.s.piece, l, x, chordal)));
  studio.setNotes(x.id, notes); studio.set({ sel: new Set(), say: w("A new one is in this block. Undo brings back what was there.") }); if (!studio.s.playing) studio.player.play(x.at);
}
/** Beats keep to timing and loudness. Pitch and chords are for instruments. */
const FOR_BEATS = new Set(["tidy", "loose", "fast", "slow", "back", "grow", "fade", "even"]);
export function ToolList({ l, x, done }: { l: Layer; x: Part; done?: () => void }) {
  const s = useStudio(), drums = l.kind === "drums", mine = x.notes.filter((n) => s.sel.has(n)), some = mine.length > 0 && !drums, [hits, setHits] = useState(5);
  const put = (notes: Note[]) => studio.setNotes(x.id, notes);
  const run = (f: (n: readonly Note[], g: Ground) => Note[]) => { const from = some ? mine : x.notes, rest = some ? x.notes.filter((n) => !s.sel.has(n)) : []; if (!from.length) return; const made = f(from, ground(x)); put([...rest, ...made]); studio.set({ sel: some ? new Set(made) : new Set() }); done?.(); };
  const row = (notes: Note[]) => { put([...x.notes.filter((n) => n.p !== s.pad), ...notes]); done?.(); }, here = x.notes.filter((n) => n.p === s.pad), B = barOf(s.piece);
  const even = (n: number) => { n = Math.max(1, Math.min(Math.round(B / s.snap), n)); setHits(n); put([...x.notes.filter((o) => o.p !== s.pad), ...evenRow(s.pad, n, s.snap, x.loop, B)]); };
  const ROW: [string, () => void][] = [[k("Every beat"), () => row(fillRow(s.pad, 96, 0, x.loop))], [k("Every half beat"), () => row(fillRow(s.pad, 48, 0, x.loop))], [k("Every step"), () => row(fillRow(s.pad, s.snap, 0, x.loop))], [k("Between the beats"), () => row(fillRow(s.pad, 96, 48, x.loop))]];
  return (
    <div className="tls-in">
      <button type="button" className="btn-line" onClick={() => { newOne(l); done?.(); }}>{drums ? w("Make a new beat") : w("Make a new tune")}</button>
      {drums && <fieldset><legend>{w("Like a drummer")}</legend><button type="button" disabled={!x.notes.length} data-tip={w("Turns the corner at the end of the pattern")} onClick={() => { studio.drummer("fill"); done?.(); }}>{w("Fill at the end")}</button><button type="button" disabled={!x.notes.length} data-tip={w("Quiet hits between the loud ones")} onClick={() => { studio.drummer("ghosts"); done?.(); }}>{w("Ghost hits")}</button></fieldset>}
      {drums && <fieldset><legend>{w("Only the row {name}", { name: padName(l, s.pad) })}</legend>
        {ROW.map(([name, go]) => <button key={name} type="button" onClick={go}>{w(name)}</button>)}
        <div className="tls-n"><span>{w("Spread evenly")}</span><Btn icon="less" label={w("Fewer hits in a bar")} onClick={() => even(hits - 1)} /><b>{hits}</b><Btn icon="add" label={w("More hits in a bar")} onClick={() => even(hits + 1)} /></div>
        <div className="tls-n"><span>{w("Move the row")}</span><Btn icon="back" label={w("One step earlier")} disabled={!here.length} onClick={() => put([...x.notes.filter((n) => n.p !== s.pad), ...turnRow(here, -s.snap, x.loop)])} /><Btn icon="back" className="flip" label={w("One step later")} disabled={!here.length} onClick={() => put([...x.notes.filter((n) => n.p !== s.pad), ...turnRow(here, s.snap, x.loop)])} /></div>
        <button type="button" disabled={!here.length} onClick={() => row([])}>{w("Empty the row")}</button>
      </fieldset>}
      {TOOLS.map((g) => { const list = g.tools.filter((t) => !drums || FOR_BEATS.has(t.id)); return list.length > 0 && <fieldset key={g.name}><legend>{w(g.name)}{g === TOOLS[0] && !drums && <em>{some ? w(mine.length === 1 ? "{n} note picked" : "{n} notes picked", { n: mine.length }) : w("All notes")}</em>}</legend>{list.map((t) => <button key={t.id} type="button" data-tip={w(t.about)} disabled={!x.notes.length} onClick={() => run(t.run)}>{w(t.name)}</button>)}</fieldset>; })}
    </div>
  );
}
