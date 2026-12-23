import { useEffect, useMemo, useRef, useState } from "react";
import { BAR, LOOPS, STEP, chordOn, clamp, free, inKey, keyName, noteName, type Layer } from "../model";
import { KITS, kitOf } from "../sound/drums";
import { TONES, toneOf } from "../sound/tones";
import { ideasFor, type Idea } from "../starters";
import { nameOf, studio, useStudio, type Tab } from "../studio";
import { Beats, Roll, Wave } from "./Grids";
import { Btn, Pick, Shape, Slider, barAt, hue, typing, usePhone } from "./ui";
import { k, w } from "@/content/say";

/* One layer, one tool at a time: write it, start from an idea, play it, or shape its sound. */
const SNAPS = [[STEP * 2, "1/8"], [STEP, "1/16"], [STEP / 2, "1/32"], [32, k("1/8 triplet")], [16, k("1/16 triplet")]] as const;

export function Editor() {
  const s = useStudio(), phone = usePhone(), l = studio.layer, x = studio.part, [zoom, setZoom] = useState(0);
  if (!l) return null;
  const song = l.kind === "song", drums = l.kind === "drums", TABS: (readonly [Tab, string])[] = song ? [["notes", w("Song")], ["sound", w("Sound")]] : [["notes", drums ? w("Beat") : w("Notes")], ["ideas", w("Ideas")], ["play", w("Play")], ["sound", w("Sound")]];
  const tab = TABS.some(([t]) => t === s.tab) ? s.tab : "notes", block = tab === "notes" && x;
  const cycling = !!x && s.loop && s.range?.[0] === x.at, move = (e: React.KeyboardEvent) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = (TABS.findIndex(([t]) => t === tab) + d + TABS.length) % TABS.length; studio.set({ tab: TABS[i][0] }); (e.currentTarget.children[i] as HTMLElement).focus(); };
  return (
    <section className="ed" style={hue(l)} aria-label={w("{name} editor", { name: nameOf(l) })} data-tab={tab}>
      <div className="ed-top">
        <h2>{phone && <Btn icon="back" label={w("Back to all layers")} onClick={() => studio.close()} />}<i aria-hidden="true" /><span>{nameOf(l)}</span>{x && tab !== "sound" && <small>{w("Bar {n}", { n: barAt(x) })}</small>}</h2>
        <div className="ed-tabs" role="tablist" aria-label={w("Tools")} onKeyDown={move}>{TABS.map(([t, name]) => <button key={t} type="button" role="tab" id={`tab-${t}`} aria-controls="ed-body" aria-selected={t === tab} tabIndex={t === tab ? 0 : -1} onClick={() => studio.set({ tab: t })}>{name}</button>)}</div>
        {block && <div className="ed-tools">
          {!song && <Pick label={w("Repeats every")} value={x.loop / BAR} options={LOOPS.map((n) => [n, n === 1 ? w("1 bar") : w("{n} bars", { n })] as const)} onPick={(n) => studio.setLoop(x.id, n)} />}
          {!song && <Pick label={w("Grid")} value={s.snap} options={SNAPS.map(([v, t]) => [v, w(t)] as const)} onPick={(snap) => studio.set({ snap })} />}
          {l.kind === "tone" && <Btn icon="keyed" label={s.keyOnly ? w("Only notes in {key}", { key: keyName(s.piece) }) : w("Every note")} words={w("In key")} className="ed-key" on={s.keyOnly} onClick={() => studio.set({ keyOnly: !s.keyOnly })} />}
          {l.kind === "tone" && <Btn icon="chord" label={w("Write whole chords")} words={w("Chords")} on={s.chords} onClick={() => studio.set({ chords: !s.chords })} />}
          {!song && <Btn icon="loud" label={w("Loudness of each note")} words={w("Loudness")} on={s.loud} onClick={() => studio.set({ loud: !s.loud })} />}
          {song && <><Btn icon="less" label={w("See more of the song")} disabled={!zoom} onClick={() => setZoom(zoom - 1)} /><Btn icon="add" label={w("Look closer")} disabled={zoom > 6} onClick={() => setZoom(zoom + 1)} /><Btn icon="split" label={w("Cut the block in two at the line")} words={w("Split")} onClick={() => studio.split()} /></>}
          <span className="ed-gap" />
          <Btn icon="loop" className="ed-act ed-cycle" label={cycling ? w("Stop repeating this block") : w("Play only this block, again and again")} words={w("Loop block")} on={cycling} onClick={() => studio.cycle()} />
          <Btn icon="copy" className="ed-act" label={w("Copy this block after itself")} words={w("Copy")} onClick={() => studio.copyPart()} />
          <Btn icon="bin" className="ed-act" label={w("Delete this block")} words={w("Delete")} onClick={() => studio.dropPart()} />
        </div>}
        {!phone && <Btn icon="close" label={w("Close the editor")} className="ed-close" onClick={() => studio.close()} />}
      </div>
      <div className="ed-body" id="ed-body" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "sound" ? <Sound l={l} /> : tab === "play" ? <Hands l={l} /> : !x ? <NoBlock l={l} /> : tab === "ideas" ? <Ideas l={l} /> : song ? (s.gone.includes(l.song!.file) ? <Gone l={l} /> : <Wave l={l} x={x} zoom={zoom} />) : drums ? <Beats l={l} x={x} /> : <Roll l={l} x={x} />}
      </div>
    </section>
  );
}

function NoBlock({ l }: { l: Layer }) {
  if (l.kind === "song") return <div className="ed-empty"><p>{w("This song has no block left.")}</p><button type="button" className="btn" onClick={() => studio.undo()}>{w("Undo")}</button></div>;
  let bar = Math.floor(studio.player.spot / BAR); while (bar < 127 && !free(l, bar * BAR, (bar + 1) * BAR)) bar++;
  return <div className="ed-empty"><p>{l.parts.length ? w("Pick a block above, or add one.") : w("A block holds the notes. Add the first one.")}</p><button type="button" className="btn" onClick={() => studio.addPart(l.id, bar)}>{w("Add a block at bar {n}", { n: bar + 1 })}</button></div>;
}
function Gone({ l }: { l: Layer }) {
  return <div className="ed-empty"><p>{w("This browser no longer has the file “{name}”. Songs stay on your device, so it needs the file from you.", { name: l.song!.name })}</p><File words={w("Add the file")} pick={(f) => void studio.giveBack(l.id, f)} /></div>;
}
export function File({ words, pick, className = "btn" }: { words: string; pick: (f: File) => void; className?: string }) {
  return <label className={className}><span>{words}</span><input className="sr-only" type="file" accept="audio/*,video/mp4,video/quicktime,video/webm,.mp3,.wav,.m4a,.aac,.flac,.ogg,.opus,.mp4,.mov" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) pick(f); }} /></label>;
}

/* ---------- ideas ---------- */
function Ideas({ l }: { l: Layer }) {
  const s = useStudio(), { root, minor } = s.piece, [used, setUsed] = useState("");
  const list = useMemo(() => ideasFor(l).map((i): Idea & { shown: ReturnType<Idea["notes"]> } => ({ ...i, shown: i.notes(s.piece) })), [l.sound, l.kind, root, minor]), groups = [...new Set(list.map((i) => i.group))];
  return (
    <div className="ideas" data-lenis-prevent="">
      <p>{w("Press one to put it in this block. Change any note after that.")}</p>
      {groups.map((g) => <div key={g}>{groups.length > 1 && <h3>{g}</h3>}<ul>{list.filter((i) => i.group === g).map((i) => (
        <li key={i.id}><button type="button" aria-pressed={used === i.id} onClick={() => { const x = studio.part; if (x) { setUsed(i.id); studio.useIdea(x.id, i); } }}><span>{i.name}</span><Shape notes={i.shown} loop={i.bars * BAR} drums={l.kind === "drums"} /></button></li>))}</ul></div>)}
    </div>
  );
}

/* ---------- playing by hand ---------- */
const WHITE = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK"], BLACK: Record<string, number> = { KeyW: 1, KeyE: 3, KeyT: 6, KeyY: 8, KeyU: 10, KeyO: 13 }, STEPS = [0, 2, 4, 5, 7, 9, 11, 12], PADS = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB"];
const baseOf = (l: Layer, octave: number) => clamp(Math.floor(toneOf(l.sound).home / 12) + octave, 2, 7) * 12;
function Hands({ l }: { l: Layer }) {
  const s = useStudio(), phone = usePhone(), area = useRef<HTMLDivElement>(null), fingers = useRef(new Map<string, number[]>()), drums = l.kind === "drums", base = baseOf(l, s.octave), wide = !phone || innerWidth > innerHeight;
  const light = (p: number, on: boolean) => { const el = area.current?.querySelector<HTMLElement>(`[data-p="${p}"]`); if (el) { if (on) el.dataset.held = ""; else delete el.dataset.held; } };
  const down = (who: string, p: number) => { up(who); const ps = !drums && s.chords ? chordOn(p, s.piece) : [p]; fingers.current.set(who, ps); ps.forEach((q) => { studio.player.down(`${who}:${q}`, l, q, 104); light(q, true); }); };
  const up = (who: string) => { const ps = fingers.current.get(who); if (!ps) return; fingers.current.delete(who); ps.forEach((q) => { studio.player.up(`${who}:${q}`); if (![...fingers.current.values()].some((o) => o.includes(q))) light(q, false); }); };
  const now = useRef({ down, up }); now.current = { down, up };
  useEffect(() => {
    const at = (code: string) => { if (drums) { const i = PADS.indexOf(code); return i < 0 ? null : i; } const w = WHITE.indexOf(code); return w >= 0 ? base + STEPS[w] : code in BLACK ? base + BLACK[code] : null; };
    const kd = (e: KeyboardEvent) => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing() || document.querySelector("dialog[open]")) return; if (!drums && (e.code === "KeyZ" || e.code === "KeyX")) { studio.set({ octave: clamp(studio.s.octave + (e.code === "KeyX" ? 1 : -1), -3, 3) }); return; } const p = at(e.code); if (p !== null) { e.preventDefault(); now.current.down(e.code, p); } };
    const ku = (e: KeyboardEvent) => now.current.up(e.code), off = () => { for (const k of [...fingers.current.keys()]) now.current.up(k); };
    addEventListener("keydown", kd); addEventListener("keyup", ku); addEventListener("blur", off);
    return () => { removeEventListener("keydown", kd); removeEventListener("keyup", ku); removeEventListener("blur", off); off(); };
  }, [drums, base, l.id]);
  const pOf = (el: Element | null) => { const k = el?.closest<HTMLElement>("[data-p]"); return k && area.current?.contains(k) ? +k.dataset.p! : null; };
  const press = (e: React.PointerEvent) => { if (e.button) return; const p = pOf(e.target as Element); if (p === null) return; (e.target as Element).releasePointerCapture?.(e.pointerId); down(`p${e.pointerId}`, p); };
  // Sliding across the keys plays each one, as on a real keyboard.
  const slide = (e: React.PointerEvent) => { const who = `p${e.pointerId}`, has = fingers.current.get(who); if (!has || drums) return; const p = pOf(document.elementFromPoint(e.clientX, e.clientY)); if (p !== null && p !== has[0]) down(who, p); };
  const lift = (e: React.PointerEvent) => up(`p${e.pointerId}`);
  const click = (e: React.MouseEvent) => { if (e.detail) return; const p = pOf(e.target as Element); if (p === null) return; down("tap", p); setTimeout(() => now.current.up("tap"), 180); };
  const whites = Array.from({ length: wide ? 15 : 8 }, (_, i) => base + Math.floor(i / 7) * 12 + STEPS[i % 7]).filter((p) => p <= 108), black = (p: number) => { const i = STEPS.indexOf(p % 12); return [0, 2, 5, 7, 9].includes(STEPS[i]); };
  return (
    <div className="hands">
      <div className="hands-top">
        <p>{s.rec === "off" ? w("Press Record, then play. What you play becomes notes.") : s.rec === "count" ? w("Four clicks, then play.") : w("Recording. Press Stop when you're done.")}</p>
        {!drums && <div className="st-tempo" role="group" aria-label={w("Octave")}><Btn icon="less" label={w("Lower")} disabled={s.octave <= -3 || base <= 24} onClick={() => studio.set({ octave: s.octave - 1 })} /><label><b>{noteName(base)}</b><span>{w("Octave")}</span></label><Btn icon="add" label={w("Higher")} disabled={s.octave >= 3 || base >= 84} onClick={() => studio.set({ octave: s.octave + 1 })} /></div>}
        {!drums && <Btn icon="chord" label={w("One key plays a whole chord")} words={w("Chords")} on={s.chords} onClick={() => studio.set({ chords: !s.chords })} />}
        <Btn icon="tidy" label={w("Move what I record onto the beat")} words={phone ? w("Tidy") : w("Tidy timing")} on={s.tidy} onClick={() => studio.set({ tidy: !s.tidy })} />
      </div>
      <div ref={area} className={drums ? "pads" : "keys"} onPointerDown={press} onPointerMove={slide} onPointerUp={lift} onPointerCancel={lift} onPointerLeave={(e) => { if (e.pointerType === "mouse") lift(e); }} onClick={click} onContextMenu={(e) => e.preventDefault()}>
        {drums ? kitOf(l.sound).pads.map(([name], i) => <button key={i} type="button" data-p={i}><span>{w(name)}</span><kbd>{PADS[i].slice(3)}</kbd></button>)
          : whites.map((p, i) => <div key={p}><button type="button" data-p={p} data-in={inKey(p, s.piece) || undefined} aria-label={noteName(p)}>{p % 12 === 0 && <span>{noteName(p)}</span>}{i < 8 && <kbd>{WHITE[i].slice(3)}</kbd>}</button>{black(p) && i < whites.length - 1 && <button type="button" data-black="" data-p={p + 1} data-in={inKey(p + 1, s.piece) || undefined} aria-label={noteName(p + 1)}>{i < 8 && <kbd>{Object.keys(BLACK).find((k) => BLACK[k] === p + 1 - base)?.slice(3)}</kbd>}</button>}</div>)}
      </div>
    </div>
  );
}

/* ---------- sound ---------- */
const pct = (v: number) => `${Math.round(v * 100)}%`;
function Sound({ l }: { l: Layer }) {
  const s = useStudio(), song = l.song, i = s.piece.layers.findIndex((x) => x.id === l.id), set = (k: "vol" | "pan" | "tone" | "room" | "echo") => (v: number) => studio.setLayer(l.id, { [k]: Math.abs(v) < 0.03 && (k === "pan" || k === "tone") ? 0 : v }, k);
  const choose = (id: string) => { studio.setSound(l.id, id); const now = studio.layer; if (now) studio.player.sample(now, now.kind === "drums" ? 1 : toneOf(id).home, 104); };
  const groups = l.kind === "drums" ? [[w("Drum kits"), KITS.map((kit) => [kit.id, w(kit.name), w(kit.about)] as const)] as const] : [...new Set(TONES.map((t) => t.group))].map((g) => [w(g), TONES.filter((t) => t.group === g).map((t) => [t.id, w(t.name), ""] as const)] as const);
  return (
    <div className="snd" data-lenis-prevent="">
      <div className="snd-pick">
        {song ? <>
          <h3>{song.name}</h3>
          {song.bpm ? <div className="snd-rows">
            <Check on={song.fit} set={(fit) => studio.setSong(l.id, { fit })} label={w("Match the piece, {bpm} BPM", { bpm: s.piece.bpm })} note={w("Changes the speed, not the pitch.")} />
            <div className="snd-row"><span>{w("Speed of the song")}<small>{w("Wrong? Try half or double.")}</small></span><span className="snd-half"><b>{w("{bpm} BPM", { bpm: Math.round(song.bpm * 10) / 10 })}</b><button type="button" onClick={() => studio.setSong(l.id, { bpm: song.bpm! / 2 })} disabled={song.bpm < 60}>{w("Half")}</button><button type="button" onClick={() => studio.setSong(l.id, { bpm: song.bpm! * 2 })} disabled={song.bpm > 190}>{w("Double")}</button></span></div>
          </div> : <p>{w("No steady beat was found, so it plays at its own speed.")}</p>}
          <div className="snd-rows"><Check on={!song.voice} set={(v) => studio.setSong(l.id, { voice: !v })} label={w("Take out the singer")} note={w("Works when the voice is in the middle of a stereo song.")} /></div>
        </> : groups.map(([g, list]) => <fieldset key={g}><legend>{g}</legend>{list.map(([id, name, about]) => <button key={id} type="button" aria-pressed={l.sound === id} onClick={() => choose(id)}><span>{name}</span>{about && <small>{about}</small>}</button>)}</fieldset>)}
      </div>
      <div className="snd-mix">
        <Slider label={w("Volume")} value={l.vol} text={pct(l.vol)} rest={0.75} onChange={set("vol")} />
        <Slider label={w("Left and right")} min={-1} value={l.pan} text={l.pan ? w(l.pan < 0 ? "{n} left" : "{n} right", { n: pct(Math.abs(l.pan)) }) : w("Middle")} rest={0} onChange={set("pan")} />
        <Slider label={w("Tone")} min={-1} value={l.tone} text={l.tone ? w(l.tone < 0 ? "{n} darker" : "{n} thinner", { n: pct(Math.abs(l.tone)) }) : w("As it is")} rest={0} onChange={set("tone")} />
        <Slider label={w("Room")} value={l.room} text={pct(l.room)} rest={0} onChange={set("room")} />
        <Slider label={w("Echo")} value={l.echo} text={pct(l.echo)} rest={0} onChange={set("echo")} />
        <div className="snd-acts">
          <Btn icon="up" label={w("Move this layer up")} disabled={i <= 0} onClick={() => studio.shiftLayer(l.id, -1)} />
          <Btn icon="down" label={w("Move this layer down")} disabled={i >= s.piece.layers.length - 1} onClick={() => studio.shiftLayer(l.id, 1)} />
          <Btn icon="copy" label={w("Copy this layer")} words={w("Copy layer")} onClick={() => studio.copyLayer(l.id)} />
          <Btn icon="bin" label={w("Delete this layer")} words={w("Delete layer")} onClick={() => studio.dropLayer(l.id)} />
        </div>
      </div>
    </div>
  );
}
const Check = ({ on, set, label, note }: { on: boolean; set: (v: boolean) => void; label: string; note?: string }) =>
  <button type="button" className="snd-row" role="switch" aria-checked={on} onClick={() => set(!on)}><span>{label}{note && <small>{note}</small>}</span><i aria-hidden="true" /></button>;
/** On a phone, what can be done to the picked block sits in a row of its own under the layers. */
export function BlockActs() {
  const l = studio.layer, x = studio.part; useStudio();
  if (!l || !x) return null;
  return <div className="st-acts" style={hue(l)}><button type="button" className="btn" onClick={() => studio.pick(l.id, x.id, "notes")}>{l.kind === "song" ? w("Trim") : w("Edit notes")}</button><Btn icon="copy" label={w("Copy")} words={w("Copy")} onClick={() => studio.copyPart()} /><Btn icon="bin" label={w("Delete")} words={w("Delete")} onClick={() => studio.dropPart()} /></div>;
}
