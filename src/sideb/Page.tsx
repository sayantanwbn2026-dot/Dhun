import { useEffect, useRef, useState, type CSSProperties } from "react";
import { dockOf, store, studio, useStudio } from "./studio";
import { Foot, Head, Rail, Transport, type Panel } from "./view/Bar";
import { Dialogs } from "./view/Dialogs";
import { Dock, Drawer, Grip, Windows } from "./view/Desk";
import { BlockActs, Editor } from "./view/Editor";
import { press, walk } from "./view/acts";
import { Tour } from "./view/Guide";
import { Song } from "./view/Layers";
import { Btn, PHONE, Tips, typing, usePhone } from "./view/ui";
import { w } from "@/content/say";

/*
  SIDE B
  Laid out the way every other music studio is, so nobody has to look for
  anything: menus on top, the player and the tools under them, the browser on the
  left, the tracks in the middle and one panel at the bottom. Any panel can be
  pulled out into a window of its own. A phone shows one part at a time.
*/
export default function Studio() {
  const s = useStudio(), phone = usePhone(), [panel, setPanel] = useState<Panel | null>(null), [tour, setTour] = useState(false), [over, setOver] = useState(false), [tall, setTall] = useState<number | null>(null), first = useRef(false);
  useEffect(() => {
    const how = studio.arrive(), guide = () => setTour(true);
    if (how === "link") studio.set({ say: w("Someone sent you this piece. Press play.") }); else if (how === "back") studio.set({ say: w("Your piece is back") });
    // On a wide screen the editor is part of the picture from the start.
    if (!matchMedia(PHONE).matches) { const l = studio.s.piece.layers[0]; if (l) studio.pick(l.id, l.parts.reduce((a, x) => (x.notes.length > (a?.notes.length ?? 0) ? x : a), l.parts[0])?.id ?? null); }
    // The list of sounds is open where there is room for it, until someone closes it.
    if (innerWidth >= 1180 && innerHeight > 620 && store.get("lib") !== "0") studio.set({ lib: true });
    // Someone new is shown around, after they have chosen what to start from.
    if (how === "ask") { setPanel("new"); first.current = !store.get("guided"); } else if (how === "new" && !store.get("guided")) setTour(true);
    addEventListener("sideb-guide", guide);
    if (store.get("mic")) { store.set("mic", ""); studio.set({ mix: "tape", open: true }); }
    const gone = () => studio.saveNow(), leaving = (e: BeforeUnloadEvent) => { if (studio.taping) e.preventDefault(); }; addEventListener("pagehide", gone); addEventListener("beforeunload", leaving);
    return () => { removeEventListener("sideb-guide", guide); removeEventListener("pagehide", gone); removeEventListener("beforeunload", leaving); studio.saveNow(); studio.player.stop(); studio.input.leave(); };
  }, []);
  const end = () => { store.set("guided", "1"); setTour(false); };
  useEffect(() => { if (!panel && first.current) { first.current = false; setTour(true); } }, [panel]);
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
  const lib = s.lib && !phone && !s.out.lib, editing = phone ? s.open && (s.layer !== null || !!s.mix) : dockOf(s) !== null;
  return (
    <div className="st" data-open={editing || undefined} data-lib={lib || undefined} data-right={(s.right && !phone) || undefined} data-over={over || undefined} style={tall ? ({ "--ed": `${tall}px` } as CSSProperties) : undefined}>
      <Head open={setPanel} />
      <Transport open={setPanel} />
      {lib && <Drawer />}
      <Song add={() => setPanel("add")} />
      {phone ? <>{editing ? <Editor /> : <BlockActs />}<Rail open={setPanel} /></> : <>{editing && <Grip set={setTall} />}<Dock /><Foot open={setPanel} /><Windows /></>}
      <div className="st-note">
        {s.error ? <p role="alert"><span>{s.error}</span><Btn icon="close" label={w("Close this message")} onClick={() => studio.set({ error: null })} /></p>
          : s.busy ? <p role="status"><span>{s.busy}</span><i className="st-wait" aria-hidden="true" /></p>
          : note && <p role="alert"><span>{note}</span></p>}
      </div>
      <Dialogs panel={panel} open={setPanel} />
      {tour && <Tour end={end} help={() => { end(); setPanel("help"); }} />}
      {over && <div className="st-drop" aria-hidden="true">{w("Drop your file here")}</div>}
      <Tips />
      <p className="sr-only" role="status">{s.say}</p>
    </div>
  );
}

/** The keys of whichever studio someone comes from. Typing and open questions are left alone. */
function useKeys(open: (p: Panel) => void) {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.isComposing || typing() || document.querySelector("dialog[open], .pop")) return;
      if (e.key === "Escape") { if (studio.s.rec !== "off") studio.record(); else if (studio.s.many.length) studio.set({ many: [] }); else if (studio.s.hand !== "pick") studio.set({ hand: "pick" }); return; }
      press(e, open);
    };
    const area = (e: Event) => { const el = e.target as Element, to = el.closest?.(".song") ? "song" : el.closest?.(".dock, .win") ? "pane" : null; if (to && to !== studio.s.area) studio.set({ area: to }); };
    const tab = (e: KeyboardEvent) => { if (e.key === "Tab") { walk.on = true; delete document.documentElement.dataset.mouse; } }, point = () => { walk.on = false; document.documentElement.dataset.mouse = ""; };
    // Some browsers press a button when the space bar comes up again, even if it already did something else.
    const up = (e: KeyboardEvent) => { if (e.code === "Space" && !walk.on && !typing() && !document.querySelector("dialog[open], .pop") && (e.target as Element).matches?.("button, a")) e.preventDefault(); };
    addEventListener("keydown", tab, true); addEventListener("pointerdown", point, true); addEventListener("keyup", up);
    addEventListener("keydown", down); addEventListener("pointerdown", area, true); addEventListener("focusin", area); return () => { removeEventListener("keydown", tab, true); removeEventListener("pointerdown", point, true); removeEventListener("keyup", up); removeEventListener("keydown", down); removeEventListener("pointerdown", area, true); removeEventListener("focusin", area); };
  }, [open]);
}
