import { useEffect, useState } from "react";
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
  [k("Add layers until it's your own."), k("Then Export gives you the finished file.")],
] as const;

export default function Studio() {
  const s = useStudio(), phone = usePhone(), [panel, setPanel] = useState<Panel | null>(null), [step, setStep] = useState<number | null>(null), [over, setOver] = useState(false);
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
  useEffect(() => { if (step === 2) { const l = studio.s.piece.layers[0]; if (l) studio.pick(l.id, studio.s.layer === l.id ? undefined : l.parts.find((x) => x.notes.length)?.id ?? null, "notes"); } else if (step === 1 && phone) studio.close(); }, [step, phone]);
  const end = () => { store.set("guided", "1"); setStep(null); };
  useKeys(setPanel);
  // A song can be dropped anywhere on the page.
  useEffect(() => {
    let off = 0;
    const drag = (e: DragEvent) => { if (!e.dataTransfer?.types.includes("Files")) return; e.preventDefault(); setOver(true); clearTimeout(off); off = window.setTimeout(() => setOver(false), 180); };
    const drop = (e: DragEvent) => { const f = e.dataTransfer?.files[0]; if (!f) return; e.preventDefault(); setOver(false); void studio.bringSong(f); };
    addEventListener("dragover", drag); addEventListener("drop", drop);
    return () => { clearTimeout(off); removeEventListener("dragover", drag); removeEventListener("drop", drop); };
  }, []);

  const note = s.status === "none" ? w("This browser can't make sound here. Try a current version of Chrome, Edge, Safari or Firefox.") : s.status === "blocked" && !s.playing ? w("The browser is holding the sound back. Press play once more.") : "";
  return (
    <div className="st" data-open={(s.open && s.layer !== null) || undefined} data-over={over || undefined} data-step={step ?? undefined}>
      <Head open={setPanel} guide={() => setStep(step === null ? 0 : null)} />
      <Transport />
      <div className="st-note">
        {s.error ? <p role="alert"><span>{s.error}</span><Btn icon="close" label={w("Close this message")} onClick={() => studio.set({ error: null })} /></p>
          : s.busy ? <p role="status"><span>{s.busy}</span><i className="st-wait" aria-hidden="true" /></p>
          : note ? <p role="alert"><span>{note}</span></p>
          : step !== null && <div className="st-guide" role="region" aria-label={w("Guide")}><p><b>{w(STEPS[step][0])}</b> <span>{w(STEPS[step][1])}</span></p><small aria-hidden="true">{w("{n} of {all}", { n: step + 1, all: STEPS.length })}</small>
            <button type="button" onClick={() => (step < STEPS.length - 1 ? setStep(step + 1) : end())}>{step < STEPS.length - 1 ? w("Next") : w("Done")}</button>{step < STEPS.length - 1 && <Btn icon="close" label={w("Close the guide")} onClick={end} />}</div>}
      </div>
      <Layers add={() => setPanel("add")} />
      {phone && !s.open && <BlockActs />}
      {s.open && <Editor />}
      <Dialogs panel={panel} open={setPanel} />
      {over && <div className="st-drop" aria-hidden="true">{w("Drop your song here")}</div>}
      <p className="sr-only" role="status">{s.say}</p>
    </div>
  );
}

/** The keys other music apps use. Typing and open questions are left alone. */
function useKeys(open: (p: Panel) => void) {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (typing() || document.querySelector("dialog[open]")) return;
      const cmd = e.ctrlKey || e.metaKey, on = document.activeElement as HTMLElement | null;
      if (cmd && !e.altKey) {
        if (e.code === "KeyZ") { e.preventDefault(); if (e.shiftKey) studio.redo(); else studio.undo(); }
        else if (e.code === "KeyY") { e.preventDefault(); studio.redo(); } else if (e.code === "KeyD" && studio.part) { e.preventDefault(); studio.copyPart(); }
        return;
      }
      if (e.altKey) return;
      if (e.code === "Space") {
        // Someone moving by keyboard presses the focused button. Anyone else means play.
        if (on?.matches("button:focus-visible, a:focus-visible, summary:focus-visible")) return;
        e.preventDefault(); if (!e.repeat) studio.toggle(); return;
      }
      if (e.repeat) return;
      if (e.code === "Escape") { if (studio.s.rec !== "off") studio.record(); else if (studio.s.open) studio.close(); return; }
      if (e.code === "Home" && !on?.matches("input, [role=slider]")) return studio.toStart();
      if ((e.code === "Delete" || e.code === "Backspace") && studio.part && !(e.target as Element).closest?.(".ed")) { e.preventDefault(); return studio.dropPart(); }
      if (e.code === "KeyR") return studio.record();
      if (e.code === "KeyL") return studio.set({ loop: !studio.s.loop, range: null });
      if (e.code === "KeyN" && !studio.s.open) open("new");
    };
    addEventListener("keydown", down); return () => removeEventListener("keydown", down);
  }, [open]);
}
