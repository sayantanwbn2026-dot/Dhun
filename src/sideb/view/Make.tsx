import { useMemo, useState } from "react";
import { BAR, barOf, type Layer } from "../model";
import { HITS, STYLES, TURNS, WALKS, chordAt, chordName, chordal, chordsFor, isBass, styleBeat, turnOf, type Hit } from "../make";
import { rebar } from "../model";
import { toneOf } from "../sound/tones";
import { studio, useStudio } from "../studio";
import { newOne } from "./Tools";
import { Btn, Pick, Seg } from "./ui";
import { w } from "@/content/say";

/* The first thing under Ideas: a helper for the kind of layer that is open. */
export function Maker({ l }: { l: Layer }) { return l.kind === "drums" ? <DrumMaker /> : isBass(l) ? <BassMaker l={l} /> : <ChordMaker l={l} />; }

/** What someone chose last, for as long as the page is open. */
const last: { steps: number[]; hit: Hit; half: boolean; from: string } = { steps: [], hit: "held", half: false, from: "" };
function ChordMaker({ l }: { l: Layer }) {
  const { piece, chords: full } = useStudio(), [q, setQ] = useState(() => ({ ...last, steps: last.steps.length ? last.steps : [...turnOf("up", piece)], from: last.from || "up" })), B = barOf(piece), long = q.half ? B / 2 : B, names = useMemo(() => [1, 2, 3, 4, 5, 6, 7].map((n) => chordName(chordAt(piece, n, full ? 4 : 3))), [piece.root, piece.minor, piece.scale, full]);
  /** Every choice is heard at once, in the block that is open. */
  const put = (more: Partial<typeof q>, fuller = full) => { const next = { ...q, ...more }; setQ(next); Object.assign(last, next); const x = studio.part; if (!x) return; const one = next.half ? B / 2 : B, bars = Math.max(1, Math.ceil((next.steps.length * one) / B)), loop = [1, 2, 4, 8, 16].find((n) => n >= bars)! * B, steps = Array.from({ length: Math.round(loop / one) }, (_, i) => next.steps[i % next.steps.length]); studio.fill(chordsFor(piece, { steps, hit: next.hit, full: fuller, long: one }, Math.min(70, Math.max(50, toneOf(l.sound).home + 2))), loop, w("These chords are in the block"), "chords"); };
  return (
    <section className="mk" aria-label={w("Chord maker")}>
      <div className="mk-top"><h3>{w("Chord maker")}</h3>
        <Pick label={w("Feeling")} value={q.from} options={[...(TURNS.some((t) => t.id === q.from) ? [] : [[q.from, w("My own")] as const]), ...TURNS.map((t) => [t.id, w(t.name)] as const)]} onPick={(id) => put({ from: id, steps: [...turnOf(id, piece)] })} />
        <Pick label={w("Played")} value={q.hit} options={HITS.map(([v, t]) => [v, w(t)] as const)} onPick={(hit) => put({ hit })} />
        <Pick label={w("Each lasts")} value={q.half ? 1 : 0} options={[[0, w("1 bar")], [1, w("Half a bar")]]} onPick={(v) => put({ half: !!v })} />
        <Btn icon="chord" label={w("Four notes in every chord")} words={w("Fuller")} on={full} onClick={() => { studio.set({ chords: !full }); put({}, !full); }} />
        <button type="button" className="btn mk-go" onClick={() => put({})}>{w("Put them in")}</button></div>
      <ol className="mk-row">{q.steps.map((n, i) => <li key={i}><Pick label={w("Chord {n}", { n: i + 1 })} value={n} options={names.map((t, j) => [j + 1, t] as const)} onPick={(v) => put({ from: "own", steps: q.steps.map((o, j) => (j === i ? v : o)) })} /><small>{(i * long) % B ? "" : Math.floor((i * long) / B) + 1}</small></li>)}
        <li className="mk-more"><Btn icon="less" label={w("One chord less")} disabled={q.steps.length <= 1} onClick={() => put({ from: "own", steps: q.steps.slice(0, -1) })} /><Btn icon="add" label={w("One chord more")} disabled={q.steps.length >= 8} onClick={() => put({ from: "own", steps: [...q.steps, 1] })} /></li></ol>
    </section>
  );
}
function BassMaker({ l }: { l: Layer }) {
  const { piece } = useStudio(), [walk, setWalk] = useState<(typeof WALKS)[number][0] | "">(""), has = piece.layers.some((o) => o.id !== l.id && chordal(o));
  return (
    <section className="mk" aria-label={w("Bass maker")}>
      <div className="mk-top"><h3>{w("Bass maker")}</h3><p>{has ? w("Plays the root of every chord above it.") : w("There are no chords yet, so it stays on the home note.")}</p></div>
      <Seg label={w("How it moves")} className="mk-seg" value={walk} options={WALKS.map(([v, t]) => [v, w(t)] as const)} onPick={(v) => { if (!v) return; setWalk(v); studio.bassLine(v); }} />
    </section>
  );
}
function DrumMaker() {
  const { piece } = useStudio(), B = barOf(piece);
  return (
    <section className="mk" aria-label={w("Beat maker")}>
      <div className="mk-top"><h3>{w("Beat maker")}</h3>
        <Pick label={w("Style")} value="" text={w("Choose")} options={STYLES.map((x) => [x.id, w(x.name)] as const)} onPick={(id) => { const x = STYLES.find((q) => q.id === id); if (x) studio.fill(rebar(styleBeat(x), BAR, B), B, w("{name} is in this block. Undo brings back what was there.", { name: w(x.name) }), "beat"); }} />
        <Btn icon="magic" label={w("Never the same twice")} words={w("Make a new beat")} onClick={() => { const l = studio.layer; if (l) newOne(l); }} />
        <Btn icon="split" label={w("Quiet hits between the loud ones")} words={w("Ghost hits")} onClick={() => studio.drummer("ghosts")} />
        <Btn icon="loud" label={w("Turns the corner at the end of the pattern")} words={w("Fill at the end")} onClick={() => studio.drummer("fill")} /></div>
    </section>
  );
}
