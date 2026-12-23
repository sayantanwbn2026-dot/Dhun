import { useEffect, useMemo, useRef, useState } from "react";
import { BAR, BEAT, LOOPS, STEP, barOf, free, isTake, keyName, roundAt, roundsOf, type Layer } from "../model";
import { ideasFor, type Idea } from "../starters";
import { nameOf, studio, useStudio, type Pane, type Pen, type Tab } from "../studio";
import { clipActs, cycling, keyFor, layerActs } from "./acts";
import { Beats, Roll, Wave } from "./Grids";
import { Hands } from "./Hands";
import { Lines } from "./Lines";
import { Maker } from "./Make";
import { Mixer } from "./Mixer";
import { Device } from "./Device";
import { Tape } from "./Tape";
import { ToolList } from "./Tools";
import { Btn, FileButton, Icon, Menu, Pick, Shape, Sheet, hue, iconOf, under, usePhone, type IconName } from "./ui";
import { k, w } from "@/content/say";

/* One layer, one thing at a time: write it, start from an idea, play it, shape its sound, or draw how it moves. */
const SNAPS = [[STEP * 4, "1/4"], [STEP * 2, "1/8"], [STEP, "1/16"], [STEP / 2, "1/32"], [32, k("1/8 triplet")], [16, k("1/16 triplet")]] as const;
const PENS: readonly [Pen, IconName, string][] = [["draw", "draw", k("Draw: press to add a note, press it again to take it away")], ["pick", "pick", k("Select: drag around notes to pick several")], ["cut", "cut", k("Cut: press a note to split it there")], ["rub", "rub", k("Erase: drag over notes to delete them")]];

/** The row of tabs both the editor and the mixer have. */
export function Tabs<T extends string>({ list, now, pick }: { list: (readonly [T, string])[]; now: T; pick: (t: T) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const b = box.current!, el = b.querySelector<HTMLElement>("[aria-selected=true]"); if (el && b.scrollWidth > b.clientWidth) b.scrollLeft = el.offsetLeft - (b.clientWidth - el.offsetWidth) / 2; }, [now]);
  const move = (e: React.KeyboardEvent) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = (list.findIndex(([t]) => t === now) + d + list.length) % list.length; pick(list[i][0]); (e.currentTarget.children[i] as HTMLElement).focus(); };
  return <div ref={box} className="ed-tabs" role="tablist" aria-label={w("Tools")} onKeyDown={move}>{list.map(([t, name]) => <button key={t} type="button" role="tab" id={`tab-${t}`} aria-selected={t === now} tabIndex={t === now ? 0 : -1} onClick={() => pick(t)}>{name}</button>)}</div>;
}
/** One panel of the picked track. On a phone it has the track's name and the tabs above it. */
export function Editor({ pane }: { pane?: Exclude<Pane, "lib" | "mixer" | "tape"> }) {
  const s = useStudio(), phone = usePhone(), l = studio.layer, x = studio.part, [zoom, setZoom] = useState(0), [menu, setMenu] = useState<ReturnType<typeof under> | null>(null);
  useEffect(() => setZoom(0), [s.layer, s.tab]);
  if (!pane && s.mix === "tape") return <Tape />;
  if (!pane && s.mix) return <Mixer />;
  if (!l) return pane ? <section className="ed"><div className="ed-empty"><p>{w("Pick a track first. What is on it shows up here.")}</p></div></section> : null;
  const song = l.kind === "song", drums = l.kind === "drums", B = barOf(s.piece), last = [["sound", phone ? w("Sound") : w("Sound and effects")], ["lines", w("Automation")]] as const, TABS: (readonly [Tab, string])[] = song ? [["notes", isTake(l) ? w("Recording") : w("Song")], ...last] : [["notes", drums ? w("Beat") : w("Notes")], ["ideas", w("Ideas")], ["play", w("Play")], ...last];
  const want = pane ?? s.tab, device = want === "sound" || want === "fx", tab = device ? "sound" : TABS.some(([t]) => t === want) ? want : "notes", block = tab === "notes" && x, given = x ? x.loop / B : 1, rounds = l.song ? roundsOf(l.song) : null;
  const repeats = [...new Set([...LOOPS, given])].sort((a, b) => a - b).map((n) => [n, n === 1 ? w("1 bar") : w("{n} bars", { n: Math.round(n * 100) / 100 })] as const);
  const fade = (side: "in" | "out") => <Pick label={side === "in" ? w("Fade in") : w("Fade out")} value={x?.[side] ?? 0} options={[...new Set([0, BEAT, B, B * 2, B * 4, x?.[side] ?? 0])].sort((a, b) => a - b).map((t) => [t, !t ? w("None") : t === BEAT ? w("1 beat") : t === B ? w("1 bar") : w("{n} bars", { n: Math.round((t / B) * 100) / 100 })] as const)} onPick={(t) => { if (x) studio.setPart(x.id, { [side]: t ? Math.min(t, x.len) : undefined }); }} />;
  return (
    <section className="ed" style={hue(l)} aria-label={w("{name} editor", { name: nameOf(l) })} data-tab={tab}>
      {phone && <div className="ed-top">
        <h2>{phone && <Btn icon="back" label={w("Back to all tracks")} onClick={() => studio.close()} />}<Icon name={iconOf(l)} />
          <input aria-label={w("Name of this track")} data-tip={w("Press to rename")} value={l.name ?? ""} placeholder={nameOf({ ...l, name: undefined })} maxLength={24} spellCheck={false} onChange={(e) => studio.setLayer(l.id, { name: e.target.value || undefined }, "name")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") { e.stopPropagation(); e.currentTarget.blur(); } }} /></h2>
        <Tabs list={TABS} now={tab} pick={(t) => studio.set({ tab: t })} />
        <div className="ed-acts">
          {block && <Btn icon="cycle" className="ed-cycle" label={cycling(s) ? w("Stop repeating this clip") : w("Play only this clip, again and again")} on={cycling(s)} onClick={() => studio.cycle()} />}
          <Btn icon="more" label={w("More for {name}", { name: nameOf(l) })} aria-haspopup="menu" onClick={(e) => setMenu(under(e.currentTarget))} />
        </div>
      </div>}
      {block && <div className="ed-tools" data-lenis-prevent="">
        {l.kind === "tone" && <div className="ed-pens" role="radiogroup" aria-label={w("What a press does")}>{PENS.map(([id, icon, label]) => <Btn key={id} icon={icon} label={w(label)} role="radio" aria-checked={s.pen === id} data-on={s.pen === id || undefined} onClick={() => studio.set({ pen: id })} />)}</div>}
        {!song && <div className="ed-set"><Pick label={phone ? w("Grid") : w("Snap")} value={s.snap} options={SNAPS.map(([v, t]) => [v, w(t)] as const)} onPick={(snap) => studio.set({ snap })} /><Pick label={w("Repeats every")} value={given} options={repeats} onPick={(n) => studio.setLoop(x.id, n)} /></div>}
        {l.kind === "tone" && <div className="ed-set"><Btn icon="keyed" label={s.keyOnly ? w("Only notes in {key}", { key: keyName(s.piece) }) : w("Every note")} words={w("In key")} on={s.keyOnly} onClick={() => studio.set({ keyOnly: !s.keyOnly })} /><Btn icon="chord" label={w("Write whole chords")} words={w("Chords")} on={s.chords} onClick={() => studio.set({ chords: !s.chords })} /></div>}
        {rounds && <Pick label={w("Take")} value={roundAt(l.song!, rounds, x.from)} options={Array.from({ length: rounds.n }, (_, i) => [i, w("{n} of {all}", { n: i + 1, all: rounds.n })] as const)} onPick={(i) => studio.round(x.id, i)} />}
        {song && <div className="ed-set">{fade("in")}{fade("out")}</div>}
        <span className="ed-gap" />
        <div className="ed-set ed-look" role="group" aria-label={w("What is shown")}>
          {l.kind === "tone" && <Btn icon="ghost" label={w("Show the notes of the other tracks behind these")} words={w("Ghost notes")} on={s.ghosts} onClick={() => studio.set({ ghosts: !s.ghosts })} />}
          {!song && <Btn icon="loud" label={w("How hard each note is played")} words={w("Velocity")} on={s.loud} onClick={() => studio.set({ loud: !s.loud })} />}
          <Btn icon="less" label={w("See more at once")} disabled={!zoom} onClick={() => setZoom(zoom - 1)} /><Btn icon="add" label={w("Look closer")} disabled={zoom > 6} onClick={() => setZoom(zoom + 1)} />
        </div>
        {!song && !phone && <Btn icon="snap" label={w("Pull notes onto the grid")} words={w("Quantize")} keys={keyFor("quantize")} onClick={() => studio.quantize()} />}
        {!song && <Btn icon="tools" className="ed-more" label={w("Change many notes at once")} words={w("Tools")} on={s.tools} onClick={() => studio.set({ tools: !s.tools })} />}
      </div>}
      <div className="ed-body" id={`ed-${pane ?? "body"}`} role="tabpanel" aria-labelledby={`tab-${tab}`} data-side={(block && !song && s.tools && !phone) || undefined}>
        {tab === "sound" ? <Device id={l.id} /> : tab === "lines" ? <Lines id={l.id} /> : tab === "play" ? <Hands l={l} /> : !x ? <NoBlock l={l} /> : tab === "ideas" ? <Ideas l={l} /> : song ? (s.gone.includes(l.song!.file) ? <Gone name={l.song!.name} pick={(f) => void studio.giveBack(l.id, f)} /> : <Wave l={l} x={x} zoom={zoom} />) : drums ? <Beats l={l} x={x} zoom={zoom} /> : <Roll l={l} x={x} zoom={zoom} />}
        {block && !song && s.tools && (phone ? <Sheet title={w("Tools")} close={() => studio.set({ tools: false })}><ToolList l={l} x={x} done={() => studio.set({ tools: false })} /></Sheet> : <aside className="tls" aria-label={w("Tools")} data-lenis-prevent=""><ToolList l={l} x={x} /></aside>)}
      </div>
      {menu && <Menu at={menu} label={nameOf(l)} acts={layerActs(s, l, () => { const el = document.querySelector<HTMLInputElement>(".ed-top h2 input"); el?.focus(); el?.select(); })} close={() => setMenu(null)} />}
    </section>
  );
}

function NoBlock({ l }: { l: Layer }) {
  if (l.kind === "song") return <div className="ed-empty"><p>{isTake(l) ? w("This recording has no clip left.") : w("This song has no clip left.")}</p><button type="button" className="btn" onClick={() => studio.undo()}>{w("Undo")}</button></div>;
  const B = barOf(studio.s.piece); let bar = Math.floor(studio.player.spot / B); while (bar < 127 && !free(l, bar * B, (bar + 1) * B)) bar++;
  return <div className="ed-empty"><p>{l.parts.length ? w("Pick a clip above, or add one.") : w("A clip holds the notes. Add the first one.")}</p><button type="button" className="btn" onClick={() => studio.addPart(l.id, bar)}>{w("Add a clip at bar {n}", { n: bar + 1 })}</button></div>;
}
export const Gone = ({ name, pick }: { name: string; pick: (f: File) => void }) =>
  <div className="ed-empty"><p>{w("This browser no longer has the file “{name}”. Songs stay on your device, so it needs the file from you.", { name })}</p><FileButton words={w("Add the file")} pick={pick} /></div>;

/* ---------- ideas ---------- */
function Ideas({ l }: { l: Layer }) {
  const s = useStudio(), { root, minor, scale } = s.piece, [used, setUsed] = useState(""), drums = l.kind === "drums";
  const list = useMemo(() => ideasFor(l).map((i): Idea & { shown: ReturnType<Idea["notes"]> } => ({ ...i, shown: i.notes(s.piece) })), [l.sound, l.kind, root, minor, scale]), groups = [...new Set(list.map((i) => i.group))];
  return (
    <div className="ideas" data-lenis-prevent="">
      <Maker key={l.id} l={l} />
      {groups.map((g) => <div key={g}><h3>{groups.length > 1 ? g : drums ? w("Ready beats") : g}</h3><ul>{list.filter((i) => i.group === g).map((i) => (
        <li key={i.id}><button type="button" aria-pressed={used === i.id} onClick={() => { const x = studio.part; if (x) { setUsed(i.id); studio.useIdea(x.id, i); } }}><span>{i.name}</span><Shape notes={i.shown} loop={i.bars * BAR} drums={drums} /></button></li>))}</ul></div>)}
    </div>
  );
}

/** On a phone, what can be done to the picked clip sits in a row of its own under the layers. */
export function BlockActs() {
  const s = useStudio(), l = studio.layer, x = studio.part, [menu, setMenu] = useState<ReturnType<typeof under> | null>(null);
  if (!l || !x) return null;
  return <div className="st-acts" style={hue(l)}><button type="button" className="btn" onClick={() => studio.pick(l.id, x.id, "notes")}>{l.kind === "song" ? w("Trim") : w("Edit notes")}</button>{l.kind !== "song" && <Btn icon="waves" label={w("Play by dragging on water")} words={w("Waves")} onClick={() => studio.surface("waves")} />}<Btn icon="copy" label={w("Duplicate")} onClick={() => studio.copyPart()} /><Btn icon="bin" label={w("Delete")} onClick={() => studio.dropPart()} /><Btn icon="more" label={w("More for this clip")} aria-haspopup="menu" onClick={(e) => setMenu(under(e.currentTarget))} />{menu && <Menu at={menu} label={w("Clip")} acts={clipActs(s)} close={() => setMenu(null)} />}</div>;
}
