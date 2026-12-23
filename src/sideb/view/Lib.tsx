import { useEffect, useMemo, useRef, useState } from "react";
import { BAR, barOf, layer, rebar, type Effect, type Layer } from "../model";
import { loops, taste, type Loop } from "../starters";
import { KITS } from "../sound/drums";
import { CHAINS, EFFECTS, effect } from "../sound/fx";
import { TONES } from "../sound/tones";
import { nameOf, studio, useStudio, type Shelf } from "../studio";
import { keyFor } from "./acts";
import { Btn, FileButton, Icon, MIDI_FILES, PIECE_FILES, SOUND_FILES, Seg, Shape, iconOf, usePhone, type IconName } from "./ui";
import { w } from "@/content/say";

/*
  THE SOUNDS
  Everything there is to add, in one list beside the layers. A press lets you
  hear it, in time and in key with the piece. The plus adds it, and so does
  dragging it to where it should go.
*/
type Row = { id: string; name: string; about?: string; group: string; icon?: IconName; hear?: () => number; add: () => void; drop: (at: Place | null) => void; loop?: Loop; onlyRow?: boolean };
/** Where something was let go: over which layer, at which bar, on its name or on its lane. */
type Place = { id: number | null; bar: number; head: boolean };
function placeOf(x: number, y: number): Place | null {
  const el = document.elementFromPoint(x, y), tl = el?.closest<HTMLElement>(".tl"); if (!tl) return null;
  const row = el!.closest<HTMLElement>("[data-layer]"), lane = row?.querySelector(".tl-lane") ?? tl.querySelector(".tl-ruler"), wide = parseFloat(getComputedStyle(tl).getPropertyValue("--w")) || 60;
  return { id: row ? +row.dataset.layer! : null, bar: Math.max(0, Math.min(255, Math.floor((x - (lane?.getBoundingClientRect().left ?? 0)) / wide))), head: !!el!.closest(".tl-head") };
}
function rows(shelf: Shelf, l: Layer | null): Row[] {
  if (shelf === "sounds") return [
    ...KITS.map((x) => sound("drums", x.id, x.name, w("Drums"), x.about)), ...TONES.filter((t) => t.id !== "own").map((t) => sound("tone", t.id, t.name, w(t.group))),
  ];
  if (shelf === "loops") return loops().map((x): Row => ({
    id: x.id, name: x.name, group: x.group, loop: x, hear: () => { const p = studio.s.piece, B = barOf(p); return studio.player.hear(layer(x.kind, x.sound, 0, [], { room: x.kind === "drums" ? 0.06 : 0.2 }), rebar(x.notes(p), BAR, B), x.bars * B, Math.min(2, x.bars * 2)); },
    add: () => { studio.player.quiet(); studio.addLoop(x); }, drop: (at) => { studio.player.quiet(); if (at?.id != null && !at.head) studio.dropLoop(at.id, x, at.bar); else if (at) studio.addLoop(x, at.head ? 0 : at.bar); },
  }));
  if (shelf === "fx") {
    const put = (id: number | null | undefined, list: Effect[], name: string) => { const to = id === undefined ? l?.id ?? null : id; if (to !== null) studio.pick(to, undefined, "fx"); else studio.set({ mix: "fx", open: true }); studio.addFx(to, list, name); };
    return [...CHAINS.map((c): Row => ({ id: c.id, name: w(c.name), about: w(c.about), group: w("Ready to use"), onlyRow: true, add: () => put(undefined, c.make(), w(c.name)), drop: (at) => { if (at?.id != null) put(at.id, c.make(), w(c.name)); } })), ...EFFECTS.map((x): Row => ({ id: x.id, name: w(x.name), about: w(x.about), group: w(x.group), onlyRow: true, add: () => put(undefined, [effect(x.id)], w(x.name)), drop: (at) => { if (at?.id != null) put(at.id, [effect(x.id)], w(x.name)); } }))];
  }
  return [];
}
function sound(kind: "drums" | "tone", id: string, name: string, group: string, about?: string): Row {
  return {
    id, name: w(name), group, about: about && w(about), icon: iconOf({ kind, sound: id }), hear: () => { const t = taste(kind, id, studio.s.piece); return studio.player.hear(layer(kind, id, 0, [], { room: kind === "drums" ? 0.06 : 0.2 }), t.notes, t.loop, 2); },
    add: () => { studio.player.quiet(); studio.addLayer(kind, id); },
    // On the name of a layer of the same kind, it becomes that layer's sound. Anywhere else it is a new layer.
    drop: (at) => { studio.player.quiet(); if (!at) return; const on = at.head ? studio.s.piece.layers.find((q) => q.id === at.id) : null; if (on?.kind === kind) { studio.setSound(on.id, id); studio.pick(on.id); } else studio.addLayer(kind, id); },
  };
}
export function Lib({ done, window: window_ }: { /** On a phone it fills a sheet, and closes once something is added. */ done?: () => void; /** It stands on its own, and the window has the buttons. */ window?: boolean }) {
  const s = useStudio(), phone = usePhone(), shelf = s.rack, setShelf = (rack: Shelf) => studio.set({ rack }), [text, setText] = useState(""), [heard, setHeard] = useState(""), [ghost, setGhost] = useState<{ name: string; x: number; y: number } | null>(null), timer = useRef(0), l = studio.layer, dragged = useRef(false);
  const all = useMemo(() => rows(shelf, l), [shelf, l?.id, s.piece.root, s.piece.minor, s.piece.scale]), q = text.trim().toLowerCase(), list = q ? all.filter((x) => `${x.name} ${x.group} ${x.about ?? ""}`.toLowerCase().includes(q)) : all, groups = [...new Set(list.map((x) => x.group))];
  useEffect(() => () => { clearTimeout(timer.current); studio.player.quiet(); setHeard(""); setText(""); }, [shelf]);
  const stop = () => { clearTimeout(timer.current); studio.player.quiet(); setHeard(""); };
  const hear = (x: Row) => { if (!x.hear) return; if (heard === x.id) return stop(); const long = x.hear(); setHeard(x.id); clearTimeout(timer.current); timer.current = window.setTimeout(() => setHeard(""), long * 1000 + 120); };
  const add = (x: Row) => { stop(); x.add(); done?.(); };
  const drag = (e: React.PointerEvent, x: Row) => {
    dragged.current = false; if (e.button || e.pointerType !== "mouse" || done) return; const x0 = e.clientX, y0 = e.clientY; let lit: Element | null = null;
    const light = (el: Element | null) => { if (el === lit) return; lit?.removeAttribute("data-drop"); lit = el; lit?.setAttribute("data-drop", ""); };
    const go = (m: PointerEvent) => { if (!dragged.current && Math.hypot(m.clientX - x0, m.clientY - y0) < 6) return; dragged.current = true; setGhost({ name: x.name, x: m.clientX, y: m.clientY }); const el = document.elementFromPoint(m.clientX, m.clientY); light(x.onlyRow ? el?.closest("[data-layer]") ?? null : el?.closest("[data-layer]") ?? el?.closest(".tl") ?? null); };
    const end = (m: PointerEvent) => { removeEventListener("pointermove", go); removeEventListener("pointerup", end); removeEventListener("pointercancel", end); light(null); setGhost(null); if (dragged.current && m.type === "pointerup") { const at = placeOf(m.clientX, m.clientY); if (at) x.drop(at); } };
    addEventListener("pointermove", go); addEventListener("pointerup", end); addEventListener("pointercancel", end);
  };
  const OWN: [string, string, string, IconName, (f: File) => unknown][] = [[w("Your own song"), w("MP3, WAV, M4A or MP4. It stays on your device."), SOUND_FILES, "song", (f) => studio.bringSong(f)], [w("One sound"), w("A voice, a bottle, a door. Play it from the keys."), SOUND_FILES, "keys", (f) => studio.bringOwn(f, null)], [w("Notes"), w("A MIDI file from any other music software."), MIDI_FILES, "keyed", (f) => studio.bringMidi(f)], [w("A project"), w("A Side B file you saved with Export."), PIECE_FILES, "files", (f) => studio.bringProject(f)]];
  const FIND: Record<Shelf, string> = { sounds: w("Find a sound"), loops: w("Find a loop"), fx: w("Find an effect"), own: w("Find a sound") };
  const mic = <button type="button" className="lib-card" onClick={() => { done?.(); studio.set({ mix: "tape", open: true }); }}><span><Icon name="mic" /><span><b>{w("Your voice or instrument")}</b><small>{w("Recorded through a microphone or a sound card.")}</small></span></span></button>;
  return (
    <aside className="lib" aria-label={{ sounds: w("Sounds"), loops: w("Loops"), fx: w("Effects"), own: w("Files") }[shelf]} data-sheet={!!done || undefined}>
      <div className="lib-top">
        <label className="lib-find"><Icon name="search" /><input type="search" value={text} placeholder={FIND[shelf]} aria-label={FIND[shelf]} spellCheck={false} onChange={(e) => { setText(e.target.value); if (shelf === "own") setShelf("sounds"); }} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); if (text) setText(""); else e.currentTarget.blur(); } }} /></label>
        {!done && !window_ && <Btn icon="window" className="lib-out" label={w("Open the browser as a window")} onClick={() => studio.float("lib")} />}{!done && !window_ && <Btn icon="close" label={w("Close the browser")} keys={keyFor("browser")} onClick={() => studio.shelf(false)} />}
      </div>
      <Seg<Shelf> label={w("What to look through")} className="lib-tabs" value={shelf} options={[["sounds", w("Sounds")], ["loops", w("Loops")], ["fx", w("Effects")], ["own", w("Files")]]} onPick={(v) => { stop(); setShelf(v); }} />
      <div className="lib-list" data-lenis-prevent="">
        {shelf === "own" ? <ul className="lib-own"><li>{mic}</li>{OWN.map(([name, about, accept, icon, bring]) => <li key={name}><FileButton className="lib-card" accept={accept} words={<><Icon name={icon} /><span><b>{name}</b><small>{about}</small></span></>} pick={(f) => { done?.(); void bring(f); }} /></li>)}</ul>
          : !list.length && !(done && shelf === "sounds" && !q) ? <p className="lib-none">{w("Nothing here has that name.")}</p>
          : <>{done && shelf === "sounds" && !q && <div className="lib-own">{mic}</div>}{groups.map((g) => <section key={g}><h3>{g}</h3><ul>{list.filter((x) => x.group === g).map((x) => (
            <li key={x.id} data-on={heard === x.id || undefined}>
              <button type="button" className="lib-item" data-tip={x.about} aria-label={x.hear ? w("Hear {name}", { name: x.name }) : w("Add {name}", { name: x.name })} onPointerDown={(e) => drag(e, x)} onClick={() => { if (dragged.current) { dragged.current = false; return; } if (x.hear) hear(x); else add(x); }} onDoubleClick={() => { if (x.hear) add(x); }}>
                {x.hear && <Icon name={heard === x.id ? "stop" : x.icon ?? "play"} />}<span>{x.name}{phone && x.about && <small>{x.about}</small>}</span>{x.loop && <LoopShape x={x.loop} />}</button>
              <Btn icon="add" label={w("Add {name}", { name: x.name })} onClick={() => add(x)} />
            </li>))}</ul></section>)}</>}
      </div>
      <p className="lib-foot">{shelf === "fx" ? (l ? w("Goes on {name}", { name: nameOf(l) }) : w("Goes on the whole piece")) : shelf === "own" ? w("Your files stay on your device.") : done ? w("Press to hear it. Plus adds it.") : w("Press to hear. Plus or drag to add.")}</p>
      {ghost && <span className="lib-ghost" style={{ left: ghost.x, top: ghost.y }} aria-hidden="true">{ghost.name}</span>}
    </aside>
  );
}
function LoopShape({ x }: { x: Loop }) { const { piece: { root, minor, scale } } = useStudio(), notes = useMemo(() => x.notes(studio.s.piece), [x.id, root, minor, scale]); return <Shape notes={notes} loop={x.bars * BAR} drums={x.kind === "drums"} />; }
