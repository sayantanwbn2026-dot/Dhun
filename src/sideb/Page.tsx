import { useEffect, useState, type CSSProperties } from "react";
import { store, studio, useStudio } from "./studio";
import { Head, Transport, type Panel } from "./view/Bar";
import { Dialogs } from "./view/Dialogs";
import { BlockActs, Editor } from "./view/Editor";
import { Layers } from "./view/Layers";
import { Btn, PHONE, typing, usePhone } from "./view/ui";
import { k, w } from "@/content/say";

/*
  SIDE B
  The layout every music app shares: the player on top, the layers under it, and
  one editor for whatever is picked. Every part has its own ground. Nothing
  opens over anything else, except a question that needs an answer first.
*/
const STEPS = [
  [k("Press play."), k("This piece is yours to change.")],
  [k("Each row is a layer."), k("Press a block to see what is in it. M mutes a layer, S plays it alone.")],
  [k("Press an empty square to add a sound."), k("Press it again to take it away.")],
  [k("Shape it."), k("Sound and Effects change one layer. The Mixer balances all of them.")],
  [k("Add layers until it's your own."), k("Then Export gives you the finished file.")],
] as const;

export default function Studio() {
  const s = useStudio(), phone = usePhone(), [panel, setPanel] = useState<Panel | null>(null), [step, setStep] = useState<number | null>(null), [over, setOver] = useState(false), [tall, setTall] = useState<number | null>(null);
  useEffect(() => {
    const how = studio.arrive(), guide = () => setStep(0);
    if (how === "link") studio.set({ say: w("Someone sent you this piece. Press play.") }); else if (how === "back") studio.set({ say: w("Your piece is back") });
    // On a wide screen the editor is part of the picture from the start.
    if (!matchMedia(PHONE).matches) { const l = studio.s.piece.layers[0]; if (l) studio.pick(l.id, l.parts.reduce((a, x) => (x.notes.length > (a?.notes.length ?? 0) ? x : a), l.parts[0])?.id ?? null); }
    if (how === "new" && !store.get("guided")) setStep(0);
    addEventListener("sideb-guide", guide);
    const gone = () => studio.saveNow(); addEventListener("pagehide", gone);
    return () => { removeEventListener("sideb-guide", guide); removeEventListener("pagehide", gone); studio.saveNow(); studio.player.stop(); };
  }, []);
  // The guide moves to the place it is talking about.
  useEffect(() => { if (step === 2) { const l = studio.s.piece.layers[0]; if (l) studio.pick(l.id, studio.s.layer === l.id ? undefined : l.parts.find((x) => x.notes.length)?.id ?? null, "notes"); } else if (step === 3) studio.set({ tab: "sound", mix: null }); else if (step !== null && phone) studio.close(); }, [step, phone]);
  const end = () => { store.set("guided", "1"); setStep(null); };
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
  return (
    <div className="st" data-open={(s.open && (s.layer !== null || !!s.mix)) || undefined} data-over={over || undefined} data-step={step ?? undefined} style={tall ? ({ "--ed": `${tall}px` } as CSSProperties) : undefined}>
      <Head open={setPanel} guide={() => setStep(step === null ? 0 : null)} />
      <Transport open={setPanel} />
      <div className="st-note">
        {s.error ? <p role="alert"><span>{s.error}</span><Btn icon="close" label={w("Close this message")} onClick={() => studio.set({ error: null })} /></p>
          : s.busy ? <p role="status"><span>{s.busy}</span><i className="st-wait" aria-hidden="true" /></p>
          : note ? <p role="alert"><span>{note}</span></p>
          : s.many.length > 1 ? <div className="st-many" role="region" aria-label={w("Picked blocks")}><p>{w("{n} blocks picked", { n: s.many.length })}</p>
            <Btn icon="copy" label={w("Duplicate")} words={w("Duplicate")} onClick={() => studio.copyPart()} /><Btn icon="hush" label={w("Mute")} words={w("Mute")} onClick={() => studio.mutePart()} /><Btn icon="bin" label={w("Delete")} words={w("Delete")} onClick={() => studio.dropPart()} /><Btn icon="close" label={w("Pick none")} onClick={() => studio.set({ many: [] })} /></div>
          : step !== null && <div className="st-guide" role="region" aria-label={w("Guide")}><p><b>{w(STEPS[step][0])}</b> <span>{w(STEPS[step][1])}</span></p><small aria-hidden="true">{w("{n} of {all}", { n: step + 1, all: STEPS.length })}</small>
            {!phone && <button type="button" className="st-plain" aria-haspopup="dialog" onClick={() => setPanel("keys")}>{w("Shortcuts")}</button>}<button type="button" onClick={() => (step < STEPS.length - 1 ? setStep(step + 1) : end())}>{step < STEPS.length - 1 ? w("Next") : w("Done")}</button>{step < STEPS.length - 1 && <Btn icon="close" label={w("Close the guide")} onClick={end} />}</div>}
      </div>
      <Layers add={() => setPanel("add")} marks={() => setPanel("marks")} />
      {phone && !s.open && <BlockActs />}
      {s.open && (s.layer !== null || s.mix) && <>{!phone && <Grip set={setTall} />}<Editor /></>}
      <Dialogs panel={panel} open={setPanel} />
      {over && <div className="st-drop" aria-hidden="true">{w("Drop your file here")}</div>}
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
      // Under Play these letters are piano keys.
      if (studio.s.open && !studio.s.mix && studio.s.tab === "play") return;
      if (e.code === "KeyX") return studio.mixer();
      if (e.code === "KeyM" && studio.chosen.length) return studio.mutePart();
      if (e.code === "KeyS" && studio.part) return studio.split();
      if (e.code === "KeyN" && !studio.s.open) open("new");
    };
    addEventListener("keydown", down); return () => removeEventListener("keydown", down);
  }, [open]);
}
