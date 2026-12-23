import { SHOP } from "@/config";
import type { Layer } from "../model";
import { meaning, keysOf, native, printed, TYPED, type Cmd } from "../keys";
import { dockOf, seen, studio, type Pane, type State } from "../studio";
import type { Panel } from "./Bar";
import { CMD, type Act } from "./ui";
import { w } from "@/content/say";

/*
  WHAT EVERYTHING DOES
  One place for every command. The menus, the keys and the right button all come
  here, so the same words always do the same thing.
*/
const MAC = CMD === "⌘";
/** The keys for a command, for the software someone comes from. */
export const keyText = (key: string) => printed(key, MAC).replace("Space", w("Space")).replace("Enter", w("Enter"));
export const keyFor = (id: Cmd): string | undefined => { const key = keysOf(id, studio.s.keys)[0]; return key && keyText(key); };
export const isNative = (id: Cmd) => native(id, studio.s.keys);

/** The open clip goes round and round on its own. */
export const cycling = (s: State) => { const x = studio.part; return !!x && s.loop && s.range?.[0] === x.at; };
const hands = (s: State) => seen(s, "play");
const roll = (kind: "drums" | "tone") => { const { s } = studio, now = studio.layer, l = now?.kind === kind ? now : s.piece.layers.find((x) => x.kind === kind); if (seen(s, "notes") && now?.kind === kind && !s.out.notes) return studio.close(); if (l) studio.pick(l.id, undefined, "notes"); };
/** Does it. False when there is nothing it could be done to. */
export function run(id: Cmd, open: (p: Panel) => void): void {
  const { s } = studio, l = studio.layer, move = (d: 1 | -1) => { const all = s.piece.layers, i = all.findIndex((x) => x.id === s.layer), to = all[i < 0 ? 0 : i + d]; if (to) studio.select(to.id); }, hand = (h: State["hand"], pen: State["pen"] | null) => studio.set(s.area === "pane" && pen && dockOf(s) === "notes" && l?.kind === "tone" ? { pen } : { hand: h });
  switch (id) {
    case "play": return studio.toggle();
    case "record": return void studio.record();
    case "start": return studio.toStart();
    case "loop": return studio.set({ loop: !s.loop, range: s.loop ? s.range : null });
    case "loopPicked": return studio.loopPicked();
    case "click": return studio.set({ click: !s.click });
    case "tap": return studio.tap();
    case "undo": return studio.undo();
    case "redo": return studio.redo();
    case "copy": return studio.keepParts();
    case "cut": return studio.keepParts(true);
    case "paste": return studio.pasteParts();
    case "duplicate": return studio.copyPart();
    case "remove": return studio.dropPart();
    case "all": return studio.choose(s.piece.layers.flatMap((x) => x.parts.map((q) => q.id)));
    case "split": return studio.split();
    case "join": return studio.join();
    case "mute": return studio.mutePart();
    case "quantize": return studio.quantize();
    case "save": return void dispatchEvent(new Event("sideb-save"));
    case "browser": return studio.show("lib");
    case "dock": return dockOf(s) ? studio.close() : studio.show("notes", false);
    case "roll": return roll("tone");
    case "steps": return roll("drums");
    case "sound": return studio.show("sound");
    case "lines": return studio.show("lines");
    case "mixer": return studio.show("mixer");
    case "tape": return studio.show("tape");
    case "typing": return studio.show("play");
    case "pick": return hand("pick", "pick");
    case "draw": return hand("draw", "draw");
    case "slice": return hand("slice", "cut");
    case "erase": return hand("erase", "rub");
    case "hush": return hand("hush", null);
    case "track": return open("add");
    case "trackMute": if (l) studio.setLayer(l.id, { mute: !l.mute }); return;
    case "trackSolo": if (l) studio.setLayer(l.id, { solo: !l.solo }); return;
    case "trackUp": return move(-1);
    case "trackDown": return move(1);
    case "left": return studio.nudge(-1);
    case "right": return studio.nudge(1);
    case "zoomIn": return studio.set({ zoom: s.zoom + 1 });
    case "zoomOut": return studio.set({ zoom: s.zoom - 1 });
    case "zoomFit": return studio.set({ whole: s.whole + 1 });
    case "waves": return studio.surface("waves");
    case "strings": return studio.surface("strings");
    case "hum": return studio.hum();
    case "energy": return studio.setEnergyLine(!s.energy);
    case "raga": return open("raga");
    case "check": return studio.checkMix();
    case "help": return open("help");
    case "keys": return open("keys");
  }
}
const picked = new Set<Cmd>(["copy", "cut", "duplicate", "remove", "split", "join", "mute", "loopPicked", "left", "right"]), again = new Set<Cmd>(["undo", "redo", "left", "right", "trackUp", "trackDown", "zoomIn", "zoomOut"]);
const NOTES = new Set<Cmd>(["all", "copy", "cut", "paste", "duplicate", "remove", "quantize"]);
/** What a key press means right here, or nothing. Someone who is typing, or playing, is left alone. */
/** Whether the last move over the page was made with the Tab key. */
export const walk = { on: false };
export function press(e: KeyboardEvent, open: (p: Panel) => void) {
  const { s } = studio, on = document.activeElement as HTMLElement | null, id = meaning(e, s.keys); if (!id) return;
  if (hands(s) && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && TYPED.has(e.code)) return;
  // Someone who moves by keyboard presses the button they are on, and moves through lists and sliders with the arrows.
  // Someone with a mouse pressed it a moment ago, and for them the space bar plays, as it does everywhere.
  if ((e.code === "Space" || e.code === "Enter") && !e.ctrlKey && !e.metaKey && walk.on && on?.matches("button, a, summary, [role=slider]") && !(e.code === "Space" && on.matches(".blk"))) return;
  if (/^(Arrow|Home|Page)/.test(e.code) && on && on !== document.body && !on.matches(".blk, .tl-name")) { if (on.matches("input, [role=slider], [role=tab], [role=radio], [role=menuitem], [role=separator]") || on.closest(".gr-notes, .ln-area")) return; }
  if (e.repeat && !again.has(id)) { e.preventDefault(); return; }
  // In the piano roll these are about the notes. The keyboard goes back to it first, wherever it was.
  const roll = s.area === "pane" && NOTES.has(id) && studio.layer?.kind === "tone" ? document.querySelector<HTMLElement>(".gr-roll .gr-notes") : null;
  if (roll && !roll.contains(e.target as Node)) { e.preventDefault(); roll.focus({ preventScroll: true }); roll.dispatchEvent(new KeyboardEvent("keydown", { key: e.key, code: e.code, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, shiftKey: e.shiftKey, bubbles: true, cancelable: true })); return; }
  if (picked.has(id) && !studio.chosen.length) return;
  if (id === "remove" && (e.target as Element).closest?.(".ed, .win")) return;
  if (id === "copy" && getSelection()?.toString()) return; if (id === "paste" && !studio.canPaste) return;
  e.preventDefault(); run(id, open);
}

/** One line of a menu, made from the table of keys. */
const act = (id: Cmd, name: string, open: (p: Panel) => void, more: Partial<Act> = {}): Act => ({ name, keys: keyFor(id), run: () => run(id, open), ...more });
const none = () => { /* nothing to open from here */ };
/* What can be done to a clip, or to several, in the one order used everywhere. */
export function clipActs(s: State): Act[] {
  const several = s.many.length > 1, l = studio.layer, x = studio.part, ids = new Set(studio.chosen), all = s.piece.layers.flatMap((q) => q.parts.filter((o) => ids.has(o.id)).map((o) => ({ l: q, x: o }))), song = all.every((o) => o.l.kind === "song"), quiet = all.length > 0 && all.every((o) => o.x.mute);
  return [
    ...(!several && l && x ? [{ name: l.kind === "song" ? w("Open in the audio editor") : l.kind === "drums" ? w("Open in the step sequencer") : w("Open in the piano roll"), keys: w("Double-click"), run: () => studio.pick(l.id, x.id, "notes") }] : []),
    act("duplicate", w("Duplicate"), none, { apart: !several }),
    ...(song ? [] : [{ name: w("Linked copy"), note: w("Change one, and both change"), run: () => studio.copyPart(true) }]),
    ...(!several && x?.link && l ? [{ name: w("Make it its own"), note: w("No longer changes with the others"), run: () => studio.unlink() }] : []),
    ...(several ? [act("join", w("Join"), none)] : [act("split", w("Split at the playhead"), none)]),
    act("mute", quiet ? w("Unmute") : w("Mute"), none),
    act("loopPicked", w("Loop it"), none, { on: cycling(s) || undefined }),
    act("copy", w("Copy"), none, { apart: true }), act("cut", w("Cut"), none), act("paste", w("Paste at the playhead"), none, { off: !studio.canPaste }),
    act("remove", w("Delete"), none, { apart: true }),
  ];
}
/** What can be done to a whole track. */
export function layerActs(s: State, l: Layer, rename: () => void): Act[] {
  const i = s.piece.layers.findIndex((x) => x.id === l.id);
  return [
    { name: w("Rename"), keys: w("Double-click"), run: rename },
    { name: l.kind === "song" ? w("Pitch and speed") : l.kind === "drums" ? w("Change the kit") : w("Change the instrument"), run: () => studio.pick(l.id, undefined, "sound") },
    { name: w("Copy track"), run: () => studio.copyLayer(l.id) },
    act("trackMute", l.mute ? w("Unmute track") : w("Mute track"), none, { apart: true }), act("trackSolo", l.solo ? w("Stop solo") : w("Solo track"), none),
    { name: w("Move up"), apart: true, off: i <= 0, run: () => studio.shiftLayer(l.id, -1) },
    { name: w("Move down"), off: i >= s.piece.layers.length - 1, run: () => studio.shiftLayer(l.id, 1) },
    { name: w("Delete track"), apart: true, run: () => studio.dropLayer(l.id) },
  ];
}
export const paneName = (x: Pane): string => ({ lib: w("Browser"), notes: studio.layer?.kind === "drums" ? w("Step sequencer") : studio.layer?.kind === "song" ? w("Audio editor") : w("Piano roll"), sound: w("Instrument"), lines: w("Automation"), ideas: w("Ideas"), play: w("Play"), mixer: w("Mixer"), tape: w("Record") })[x];

/** The menus along the top, in the order every other studio has them. */
export function menus(s: State, open: (p: Panel) => void, more: { save: () => void; file: () => void }): { id: string; name: string; acts: Act[] }[] {
  const none_ = !studio.chosen.length, now = dockOf(s), view = (x: Pane, id: Cmd) => act(id, paneName(x), open, { on: seen(s, x), run: () => studio.show(x) });
  return [
    { id: "file", name: w("File"), acts: [
      { name: w("New project"), run: () => open("new") }, { name: w("Your projects"), run: () => { location.href = "/side-b"; } }, { name: w("Open a project file"), run: more.file },
      act("save", w("Save to your account"), open, { apart: true, run: more.save }), { name: w("Export"), run: () => open("export") },
      { name: w("Tempo, key and swing"), apart: true, run: () => open("piece") }, { name: w("Import a song, sound or MIDI file"), run: () => { studio.set({ rack: "own" }); studio.shelf(true); } },
    ] },
    { id: "edit", name: w("Edit"), acts: [
      act("undo", w("Undo"), open, { off: !s.undo }), act("redo", w("Redo"), open, { off: !s.redo }),
      act("cut", w("Cut"), open, { apart: true, off: none_ }), act("copy", w("Copy"), open, { off: none_ }), act("paste", w("Paste at the playhead"), open, { off: !studio.canPaste }), act("duplicate", w("Duplicate"), open, { off: none_ }), act("remove", w("Delete"), open, { off: none_ }), act("all", w("Pick every clip"), open),
      act("split", w("Split at the playhead"), open, { apart: true, off: none_ }), act("join", w("Join clips"), open, { off: s.many.length < 2 }), act("mute", w("Mute clip"), open, { off: none_ }), act("quantize", w("Quantize"), open, { off: !studio.part || studio.layer?.kind === "song" }),
    ] },
    { id: "view", name: w("View"), acts: [
      view("lib", "browser"), view("notes", studio.layer?.kind === "drums" ? "steps" : "roll"), view("sound", "sound"), view("lines", "lines"), view("mixer", "mixer"), view("tape", "tape"),
      { name: w("Open this panel as a window"), apart: true, off: !now, run: () => { if (now) studio.float(now); } }, { name: s.right ? w("Browser on the left") : w("Browser on the right"), run: () => studio.setRight(!s.right) }, { name: w("Put everything back"), note: w("Every panel in its first place and size"), run: () => studio.tidyDesk() },
      act("zoomIn", w("Zoom in"), open, { apart: true }), act("zoomOut", w("Zoom out"), open), act("zoomFit", w("Show the whole song"), open),
    ] },
    { id: "sideb", name: w("Create"), acts: [
      act("hum", w("Hum it"), open, { note: w("Your voice becomes notes or drums") }), act("waves", w("Waves"), open, { note: w("Drag on water, always in tune") }), act("strings", w("Strings"), open, { note: w("Strum chords without a guitar") }),
      act("raga", w("Raga and taal"), open, { apart: true, note: w("Indian scales, tabla cycles and a tanpura") }), act("energy", w("Energy line"), open, { note: w("Pull one line to shape the song"), on: s.energy }), act("check", w("Mix check"), open, { note: w("Listens for you, and fixes what it finds") }),
      { name: w("Song layout"), apart: true, run: () => open("plan") }, { name: w("Sections"), run: () => open("marks") }, { name: w("Surprise me"), run: () => studio.surprise() },
    ] },
    { id: "help", name: w("Help"), acts: [
      { name: w("Take the tour"), run: () => { studio.set({}); dispatchEvent(new Event("sideb-guide")); } }, act("help", w("Help book"), open), act("keys", w("Shortcuts"), open), { name: w("Get Premium"), apart: true, run: () => { location.href = `/buy?plan=${SHOP.defaultPlan}`; } },
    ] },
  ];
}
