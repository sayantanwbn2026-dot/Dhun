import { useEffect, useState, type CSSProperties } from "react";
import { store, studio, useStudio } from "./studio";
import { Foot, Head, Transport, type Panel } from "./view/Bar";
import { Dialogs } from "./view/Dialogs";
import { BlockActs, Editor } from "./view/Editor";
import { Tour } from "./view/Guide";
import { Layers } from "./view/Layers";
import { Lib } from "./view/Lib";
import { Btn, PHONE, Tips, typing, usePhone } from "./view/ui";
import { w } from "@/content/say";

/*
  SIDE B
  The layout every music app shares: the player on top, the layers under it, and
  one editor for whatever is picked. Every part has its own ground. Nothing
  opens over anything else, except a question that needs an answer first.
*/
export default function Studio() {
  const s = useStudio(), phone = usePhone(), [panel, setPanel] = useState<Panel | null>(null), [tour, setTour] = useState(false), [over, setOver] = useState(false), [tall, setTall] = useState<number | null>(null);
  useEffect(() => {
    const how = studio.arrive(), guide = () => setTour(true);
    if (how === "link") studio.set({ say: w("Someone sent you this piece. Press play.") }); else if (how === "back") studio.set({ say: w("Your piece is back") });
    // On a wide screen the editor is part of the picture from the start.
    if (!matchMedia(PHONE).matches) { const l = studio.s.piece.layers[0]; if (l) studio.pick(l.id, l.parts.reduce((a, x) => (x.notes.length > (a?.notes.length ?? 0) ? x : a), l.parts[0])?.id ?? null); }
    // The list of sounds is open where there is room for it, until someone closes it.
    if (innerWidth >= 1180 && innerHeight > 620 && store.get("lib") !== "0") studio.set({ lib: true });
    if (how === "new" && !store.get("guided")) setTour(true);
    addEventListener("sideb-guide", guide);
    if (store.get("mic")) { store.set("mic", ""); studio.set({ mix: "tape", open: true }); }
    const gone = () => studio.saveNow(), leaving = (e: BeforeUnloadEvent) => { if (studio.taping) e.preventDefault(); }; addEventListener("pagehide", gone); addEventListener("beforeunload", leaving);
    return () => { removeEventListener("sideb-guide", guide); removeEventListener("pagehide", gone); removeEventListener("beforeunload", leaving); studio.saveNow(); studio.player.stop(); studio.input.leave(); };
  }, []);
  const end = () => { store.set("guided", "1"); setTour(false); };
  useKeys(setPanel);
  // A song, a sound, a MIDI file or a project can be dropped anywhere on the page.
  useEffect(() => {
    let off = 0;
    const drag = (e: DragEvent) => { if (!e.dataTransfer?.types.includes("Files")) return; e.preventDefault(); setOver(true); clearTimeout(off); off = window.setTimeout(() => setOver(false), 180); };
    const drop = (e: DragEvent) => { const f = e.dataTransfer?.files[0]; if (!f) return; e.preventDefault(); setOver(false); void studio.bringAny(f); };
    addEventListener("dragover", drag); addEventListener("drop", drop);
    return () => { clearTimeout(off); removeEventListener("dragover", drag); removeEventListener("drop", drop); };
  }, []);

  const note = s.status === "none" ? w("This browser can't make sound here. Try a current version of Chrome, Edge, Safari or Firefox.") : s.status === "blocked" && !s.playing ? w("The browser is holding the sound back. Press play once more.") : "";
  const lib = s.lib && !phone, editing = s.open && (s.layer !== null || !!s.mix);
  return (
    <div className="st" data-open={editing || undefined} data-lib={lib || undefined} data-over={over || undefined} style={tall ? ({ "--ed": `${tall}px` } as CSSProperties) : undefined}>
      <Head open={setPanel} />
      <Transport open={setPanel} />
      {lib && <Lib />}
      <Layers add={() => setPanel("add")} marks={() => setPanel("marks")} plan={() => setPanel("plan")} />
      {phone && !s.open && <BlockActs />}
      {editing && <>{!phone && <Grip set={setTall} />}<Editor /></>}
      {!phone && <Foot />}
      <div className="st-note">
        {s.error ? <p role="alert"><span>{s.error}</span><Btn icon="close" label={w("Close this message")} onClick={() => studio.set({ error: null })} /></p>
          : s.busy ? <p role="status"><span>{s.busy}</span><i className="st-wait" aria-hidden="true" /></p>
          : note ? <p role="alert"><span>{note}</span></p>
          : s.many.length > 1 && <div className="st-many" role="region" aria-label={w("Picked blocks")}><p>{w("{n} blocks picked", { n: s.many.length })}</p>
            <Btn icon="copy" label={w("Duplicate")} words={w("Duplicate")} onClick={() => studio.copyPart()} /><Btn icon="hush" label={w("Mute")} words={w("Mute")} onClick={() => studio.mutePart()} /><Btn icon="bin" label={w("Delete")} words={w("Delete")} onClick={() => studio.dropPart()} /><Btn icon="close" label={w("Pick none")} onClick={() => studio.set({ many: [] })} /></div>}
      </div>
      <Dialogs panel={panel} open={setPanel} />
      {tour && <Tour end={end} help={() => { end(); setPanel("help"); }} />}
      {over && <div className="st-drop" aria-hidden="true">{w("Drop your file here")}</div>}
      <Tips />
      <p className="sr-only" role="status">{s.say}</p>
    </div>
  );
}

/** The line above the editor. Pull it up for more room to write, or press it twice to put it back. */
function Grip({ set }: { set: (v: number | null) => void }) {
  const box = () => document.querySelector(".ed")!.getBoundingClientRect(), to = (v: number) => { const h = Math.round(Math.max(200, Math.min(innerHeight - 280, v))); set(h); store.set("tall", String(h)); };
  useEffect(() => { const v = Number(store.get("tall")); if (v > 0) set(v); }, []);
  return <div className="st-grip" role="separator" tabIndex={0} aria-orientation="horizontal" aria-label={w("Height of the editor")} onDoubleClick={() => { set(null); store.set("tall", ""); }}
    onKeyDown={(e) => { const d = { ArrowUp: 24, ArrowDown: -24 }[e.key]; if (d) { e.preventDefault(); to(box().height + d); } }}
    onPointerDown={(e) => { if (e.button) return; e.preventDefault(); const y = e.clientY, h = box().height, go = (m: PointerEvent) => to(h + y - m.clientY), stop = () => { removeEventListener("pointermove", go); removeEventListener("pointerup", stop); removeEventListener("pointercancel", stop); }; addEventListener("pointermove", go); addEventListener("pointerup", stop); addEventListener("pointercancel", stop); }} />;
}

/** The keys other music apps use. Typing and open questions are left alone. */
function useKeys(open: (p: Panel) => void) {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (typing() || document.querySelector("dialog[open], .pop")) return;
      const cmd = e.ctrlKey || e.metaKey, on = document.activeElement as HTMLElement | null;
      if (cmd && !e.altKey) {
        if (e.code === "KeyZ") { e.preventDefault(); if (e.shiftKey) studio.redo(); else studio.undo(); }
        else if (e.code === "KeyY") { e.preventDefault(); studio.redo(); } else if (e.code === "KeyD" && studio.part) { e.preventDefault(); studio.copyPart(); }
        else if (e.code === "KeyA") { e.preventDefault(); studio.choose(studio.s.piece.layers.flatMap((l) => l.parts.map((x) => x.id))); }
        else if (!getSelection()?.toString() && studio.chosen.length && (e.code === "KeyC" || e.code === "KeyX")) { e.preventDefault(); studio.keepParts(e.code === "KeyX"); } else if (e.code === "KeyV" && studio.canPaste) { e.preventDefault(); studio.pasteParts(); }
        return;
      }
      if (e.altKey) return;
      if (e.code === "Space") {
        // Someone moving by keyboard presses the focused button. Anyone else means play.
        if (on?.matches("button:focus-visible, a:focus-visible, summary:focus-visible")) return;
        e.preventDefault(); if (!e.repeat) studio.toggle(); return;
      }
      if (e.repeat) return;
      if (e.code === "Escape") { if (studio.s.rec !== "off") studio.record(); else if (studio.s.many.length) studio.set({ many: [] }); else if (studio.s.open) studio.close(); return; }
      if (e.code === "Home" && !on?.matches("input, [role=slider]")) return studio.toStart();
      if ((e.code === "Delete" || e.code === "Backspace") && studio.part && !(e.target as Element).closest?.(".ed")) { e.preventDefault(); return studio.dropPart(); }
      if (e.code === "KeyR") return studio.record();
      if (e.code === "KeyL") return studio.set({ loop: !studio.s.loop, range: null });
      if (e.key === "?") return open("keys");
      if ((e.code === "ArrowUp" || e.code === "ArrowDown") && (!on || on === document.body || on.matches(".tl-name, .blk"))) { const all = studio.s.piece.layers, i = all.findIndex((l) => l.id === studio.s.layer), to = all[i < 0 ? 0 : i + (e.code === "ArrowDown" ? 1 : -1)]; if (to) { e.preventDefault(); if (studio.s.open) studio.pick(to.id); else studio.set({ layer: to.id, part: to.parts[0]?.id ?? null }); } return; }
      if (e.code === "KeyT" && !(studio.s.open && studio.s.tab === "play" && !studio.s.mix)) return studio.tap();
      // Under Play these letters are piano keys.
      if (studio.s.open && !studio.s.mix && studio.s.tab === "play") return;
      if (e.code === "KeyX") return studio.mixer();
      if (e.code === "KeyI") return studio.mixer("tape");
      if (e.code === "KeyB") return studio.shelf();
      if (e.code === "KeyW") return studio.surface("waves");
      if (e.code === "KeyM" && studio.chosen.length) return studio.mutePart();
      if (e.code === "KeyS" && studio.part) return studio.split();
      if (e.code === "KeyN" && !studio.s.open) open("new");
    };
    addEventListener("keydown", down); return () => removeEventListener("keydown", down);
  }, [open]);
}
