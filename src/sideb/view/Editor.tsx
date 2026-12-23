import { useEffect, useMemo, useRef, useState } from "react";
import { BAR, LOOPS, STEP, chordOn, clamp, free, inKey, keyName, noteName, type Layer } from "../model";
import { KITS, kitOf } from "../sound/drums";
import { TONES, toneOf } from "../sound/tones";
import { ideasFor, type Idea } from "../starters";
import { nameOf, studio, useStudio, type Tab } from "../studio";
import { Beats, Roll, Wave } from "./Grids";
import { Btn, Pick, Shape, Slider, barAt, hue, typing, usePhone } from "./ui";

/* One layer, one tool at a time: write it, start from an idea, play it, or shape its sound. */
const SNAPS = [[STEP * 2, "1/8"], [STEP, "1/16"], [STEP / 2, "1/32"], [32, "1/8 triplet"], [16, "1/16 triplet"]] as const;

export function Editor() {
  const s = useStudio(), phone = usePhone(), l = studio.layer, x = studio.part, [zoom, setZoom] = useState(0);
  if (!l) return null;
  const song = l.kind === "song", drums = l.kind === "drums", TABS: (readonly [Tab, string])[] = song ? [["notes", "Song"], ["sound", "Sound"]] : [["notes", drums ? "Beat" : "Notes"], ["ideas", "Ideas"], ["play", "Play"], ["sound", "Sound"]];
  const tab = TABS.some(([t]) => t === s.tab) ? s.tab : "notes", block = tab === "notes" && x;
  const cycling = !!x && s.loop && s.range?.[0] === x.at, move = (e: React.KeyboardEvent) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = (TABS.findIndex(([t]) => t === tab) + d + TABS.length) % TABS.length; studio.set({ tab: TABS[i][0] }); (e.currentTarget.children[i] as HTMLElement).focus(); };
  return (
    <section className="ed" style={hue(l)} aria-label={`${nameOf(l)} editor`} data-tab={tab}>
      <div className="ed-top">
        <h2>{phone && <Btn icon="back" label="Back to all layers" onClick={() => studio.close()} />}<i aria-hidden="true" /><span>{nameOf(l)}</span>{x && tab !== "sound" && <small>Bar {barAt(x)}</small>}</h2>
        <div className="ed-tabs" role="tablist" aria-label="Tools" onKeyDown={move}>{TABS.map(([t, name]) => <button key={t} type="button" role="tab" id={`tab-${t}`} aria-controls="ed-body" aria-selected={t === tab} tabIndex={t === tab ? 0 : -1} onClick={() => studio.set({ tab: t })}>{name}</button>)}</div>
        {block && <div className="ed-tools">
          {!song && <Pick label="Repeats every" value={x.loop / BAR} options={LOOPS.map((n) => [n, n === 1 ? "1 bar" : `${n} bars`] as const)} onPick={(n) => studio.setLoop(x.id, n)} />}
          {!song && <Pick label="Grid" value={s.snap} options={SNAPS} onPick={(snap) => studio.set({ snap })} />}
          {l.kind === "tone" && <Btn icon="keyed" label={s.keyOnly ? `Only notes in ${keyName(s.piece)}` : "Every note"} words="In key" className="ed-key" on={s.keyOnly} onClick={() => studio.set({ keyOnly: !s.keyOnly })} />}
          {l.kind === "tone" && <Btn icon="chord" label="Write whole chords" words="Chords" on={s.chords} onClick={() => studio.set({ chords: !s.chords })} />}
          {!song && <Btn icon="loud" label="Loudness of each note" words="Loudness" on={s.loud} onClick={() => studio.set({ loud: !s.loud })} />}
          {song && <><Btn icon="less" label="See more of the song" disabled={!zoom} onClick={() => setZoom(zoom - 1)} /><Btn icon="add" label="Look closer" disabled={zoom > 6} onClick={() => setZoom(zoom + 1)} /><Btn icon="split" label="Cut the block in two at the line" words="Split" onClick={() => studio.split()} /></>}
          <span className="ed-gap" />
          <Btn icon="loop" className="ed-act ed-cycle" label={cycling ? "Stop repeating this block" : "Play only this block, again and again"} words="Loop block" on={cycling} onClick={() => studio.cycle()} />
          <Btn icon="copy" className="ed-act" label="Copy this block after itself" words="Copy" onClick={() => studio.copyPart()} />
          <Btn icon="bin" className="ed-act" label="Delete this block" words="Delete" onClick={() => studio.dropPart()} />
        </div>}
        {!phone && <Btn icon="close" label="Close the editor" className="ed-close" onClick={() => studio.close()} />}
      </div>
      <div className="ed-body" id="ed-body" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "sound" ? <Sound l={l} /> : tab === "play" ? <Hands l={l} /> : !x ? <NoBlock l={l} /> : tab === "ideas" ? <Ideas l={l} /> : song ? (s.gone.includes(l.song!.file) ? <Gone l={l} /> : <Wave l={l} x={x} zoom={zoom} />) : drums ? <Beats l={l} x={x} /> : <Roll l={l} x={x} />}
      </div>
    </section>
  );
}

function NoBlock({ l }: { l: Layer }) {
  if (l.kind === "song") return <div className="ed-empty"><p>This song has no block left.</p><button type="button" className="btn" onClick={() => studio.undo()}>Undo</button></div>;
  let bar = Math.floor(studio.player.spot / BAR); while (bar < 127 && !free(l, bar * BAR, (bar + 1) * BAR)) bar++;
  return <div className="ed-empty"><p>{l.parts.length ? "Pick a block above, or add one." : "A block holds the notes. Add the first one."}</p><button type="button" className="btn" onClick={() => studio.addPart(l.id, bar)}>Add a block at bar {bar + 1}</button></div>;
}
function Gone({ l }: { l: Layer }) {
  return <div className="ed-empty"><p>This browser no longer has the file “{l.song!.name}”. Songs stay on your device, so it needs the file from you.</p><File words="Add the file" pick={(f) => void studio.giveBack(l.id, f)} /></div>;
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
      <p>Press one to put it in this block. Change any note after that.</p>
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
        <p>{s.rec === "off" ? "Press Record, then play. What you play becomes notes." : s.rec === "count" ? "Four clicks, then play." : "Recording. Press Stop when you're done."}</p>
        {!drums && <div className="st-tempo" role="group" aria-label="Octave"><Btn icon="less" label="Lower" disabled={s.octave <= -3 || base <= 24} onClick={() => studio.set({ octave: s.octave - 1 })} /><label><b>{noteName(base)}</b><span>Octave</span></label><Btn icon="add" label="Higher" disabled={s.octave >= 3 || base >= 84} onClick={() => studio.set({ octave: s.octave + 1 })} /></div>}
        {!drums && <Btn icon="chord" label="One key plays a whole chord" words="Chords" on={s.chords} onClick={() => studio.set({ chords: !s.chords })} />}
        <Btn icon="tidy" label="Move what I record onto the beat" words={phone ? "Tidy" : "Tidy timing"} on={s.tidy} onClick={() => studio.set({ tidy: !s.tidy })} />
      </div>
      <div ref={area} className={drums ? "pads" : "keys"} onPointerDown={press} onPointerMove={slide} onPointerUp={lift} onPointerCancel={lift} onPointerLeave={(e) => { if (e.pointerType === "mouse") lift(e); }} onClick={click} onContextMenu={(e) => e.preventDefault()}>
        {drums ? kitOf(l.sound).pads.map(([name], i) => <button key={i} type="button" data-p={i}><span>{name}</span><kbd>{PADS[i].slice(3)}</kbd></button>)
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
  const groups = l.kind === "drums" ? [["Drum kits", KITS.map((k) => [k.id, k.name, k.about] as const)] as const] : [...new Set(TONES.map((t) => t.group))].map((g) => [g, TONES.filter((t) => t.group === g).map((t) => [t.id, t.name, ""] as const)] as const);
  return (
    <div className="snd" data-lenis-prevent="">
      <div className="snd-pick">
        {song ? <>
          <h3>{song.name}</h3>
          {song.bpm ? <div className="snd-rows">
            <Check on={song.fit} set={(fit) => studio.setSong(l.id, { fit })} label={`Match the piece, ${s.piece.bpm} BPM`} note="Changes the speed, not the pitch." />
            <div className="snd-row"><span>Speed of the song<small>Wrong? Try half or double.</small></span><span className="snd-half"><b>{Math.round(song.bpm * 10) / 10} BPM</b><button type="button" onClick={() => studio.setSong(l.id, { bpm: song.bpm! / 2 })} disabled={song.bpm < 60}>Half</button><button type="button" onClick={() => studio.setSong(l.id, { bpm: song.bpm! * 2 })} disabled={song.bpm > 190}>Double</button></span></div>
          </div> : <p>No steady beat was found, so it plays at its own speed.</p>}
          <div className="snd-rows"><Check on={!song.voice} set={(v) => studio.setSong(l.id, { voice: !v })} label="Take out the singer" note="Works when the voice is in the middle of a stereo song." /></div>
        </> : groups.map(([g, list]) => <fieldset key={g}><legend>{g}</legend>{list.map(([id, name, about]) => <button key={id} type="button" aria-pressed={l.sound === id} onClick={() => choose(id)}><span>{name}</span>{about && <small>{about}</small>}</button>)}</fieldset>)}
      </div>
      <div className="snd-mix">
        <Slider label="Volume" value={l.vol} text={pct(l.vol)} rest={0.75} onChange={set("vol")} />
        <Slider label="Left and right" min={-1} value={l.pan} text={l.pan ? `${pct(Math.abs(l.pan))} ${l.pan < 0 ? "left" : "right"}` : "Middle"} rest={0} onChange={set("pan")} />
        <Slider label="Tone" min={-1} value={l.tone} text={l.tone ? `${pct(Math.abs(l.tone))} ${l.tone < 0 ? "darker" : "thinner"}` : "As it is"} rest={0} onChange={set("tone")} />
        <Slider label="Room" value={l.room} text={pct(l.room)} rest={0} onChange={set("room")} />
        <Slider label="Echo" value={l.echo} text={pct(l.echo)} rest={0} onChange={set("echo")} />
        <div className="snd-acts">
          <Btn icon="up" label="Move this layer up" disabled={i <= 0} onClick={() => studio.shiftLayer(l.id, -1)} />
          <Btn icon="down" label="Move this layer down" disabled={i >= s.piece.layers.length - 1} onClick={() => studio.shiftLayer(l.id, 1)} />
          <Btn icon="copy" label="Copy this layer" words="Copy layer" onClick={() => studio.copyLayer(l.id)} />
          <Btn icon="bin" label="Delete this layer" words="Delete layer" onClick={() => studio.dropLayer(l.id)} />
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
  return <div className="st-acts" style={hue(l)}><button type="button" className="btn" onClick={() => studio.pick(l.id, x.id, "notes")}>{l.kind === "song" ? "Trim" : "Edit notes"}</button><Btn icon="copy" label="Copy" words="Copy" onClick={() => studio.copyPart()} /><Btn icon="bin" label="Delete" words="Delete" onClick={() => studio.dropPart()} /></div>;
}
