import { k } from "@/content/say";

/*
  THE KEYS OTHER STUDIOS USE
  One table for everything that has a key: the menus, the names that appear on
  hover, the list of shortcuts and the keyboard itself all read it. Someone picks
  the software their hands already know, and the whole studio answers to it.
  A key that starts with ~ is ours: that software has none for this, or a browser
  keeps it for itself (Ctrl T, Ctrl N and Ctrl W can't be used on a web page, and
  F5 still loads the page again).
*/
export type KeySet = "fl" | "live" | "logic";
export const KEY_SETS: readonly (readonly [KeySet, string])[] = [["fl", "FL Studio"], ["live", "Ableton Live"], ["logic", "Logic, GarageBand"]];
export type Cmd = "play" | "record" | "start" | "loop" | "loopPicked" | "click" | "tap"
  | "undo" | "redo" | "cut" | "copy" | "paste" | "duplicate" | "remove" | "all" | "split" | "join" | "mute" | "quantize" | "save"
  | "browser" | "roll" | "steps" | "sound" | "lines" | "mixer" | "tape" | "typing" | "dock"
  | "pick" | "draw" | "slice" | "erase" | "hush"
  | "track" | "trackMute" | "trackSolo" | "trackUp" | "trackDown" | "left" | "right" | "zoomIn" | "zoomOut" | "zoomFit"
  | "waves" | "strings" | "hum" | "energy" | "raga" | "check" | "help" | "keys";
type Row = readonly [id: Cmd, name: string, fl: string, live?: string, logic?: string];
/** In small groups, in the order the list shows them. A row with one set of keys has the same ones everywhere. */
export const TABLE: readonly (readonly [string, readonly Row[]])[] = [
  [k("Playing"), [
    ["play", k("Play or stop"), "Space"],
    ["record", k("Record"), "KeyR", "F9", "KeyR"],
    ["start", k("Back to the start"), "~Home", "Home", "Enter ~Home"],
    ["loop", k("Loop on or off"), "~KeyL", "~KeyL", "KeyC"],
    ["loopPicked", k("Loop what is picked"), "mod+Enter", "mod+KeyL", "KeyU"],
    ["click", k("Metronome"), "mod+KeyM", "KeyO", "KeyK"],
    ["tap", k("Tap the tempo"), "~shift+KeyT", "~shift+KeyT", "~shift+KeyT"],
  ]],
  [k("Editing"), [
    ["undo", k("Undo"), "mod+KeyZ mod+alt+KeyZ", "mod+KeyZ", "mod+KeyZ"],
    ["redo", k("Redo"), "mod+KeyY mod+shift+KeyZ", "mod+KeyY mod+shift+KeyZ", "mod+shift+KeyZ mod+KeyY"],
    ["copy", k("Copy"), "mod+KeyC"],
    ["cut", k("Cut"), "mod+KeyX"],
    ["paste", k("Paste at the playhead"), "mod+KeyV"],
    ["duplicate", k("Duplicate"), "mod+KeyB", "mod+KeyD", "~mod+KeyD"],
    ["remove", k("Delete"), "Delete Backspace"],
    ["all", k("Pick everything"), "mod+KeyA"],
    ["save", k("Save"), "mod+KeyS"],
  ]],
  [k("Clips and notes"), [
    ["split", k("Split at the playhead"), "~KeyS", "mod+KeyE", "~mod+KeyE"],
    ["join", k("Join"), "~mod+KeyG", "mod+KeyJ", "mod+KeyJ"],
    ["mute", k("Mute clip"), "~alt+KeyM", "Digit0", "ctrl+KeyM"],
    ["quantize", k("Quantize"), "mod+KeyQ", "mod+KeyU", "KeyQ"],
    ["left", k("Move left"), "ArrowLeft"],
    ["right", k("Move right"), "ArrowRight"],
  ]],
  [k("Tools"), [
    ["pick", k("Pointer"), "KeyE", "~Digit1", "~Digit1"],
    ["draw", k("Draw"), "KeyP KeyB", "KeyB ~Digit2", "~Digit2"],
    ["slice", k("Slice"), "KeyC", "~Digit3", "~Digit3"],
    ["erase", k("Erase"), "KeyD", "~Digit4", "~Digit4"],
    ["hush", k("Mute tool"), "KeyT", "~Digit5", "~Digit5"],
  ]],
  [k("Panels"), [
    ["browser", k("Browser"), "alt+F8 F8", "mod+alt+KeyB", "KeyY KeyO"],
    ["dock", k("Bottom panel"), "~shift+KeyP", "mod+alt+KeyL", "KeyE"],
    ["roll", k("Piano roll"), "F7", "~F7", "KeyP"],
    ["steps", k("Step sequencer"), "F6", "~F6", "~F6"],
    ["mixer", k("Mixer"), "F9", "mod+alt+KeyM", "KeyX"],
    ["sound", k("Instrument"), "~KeyI", "~KeyI", "KeyB"],
    ["lines", k("Automation"), "~KeyA", "KeyA", "KeyA"],
    ["typing", k("Play notes on this keyboard"), "~KeyK", "KeyM", "mod+KeyK"],
  ]],
  [k("Tracks and view"), [
    ["track", k("Add a track"), "~shift+KeyN", "~shift+KeyN", "mod+alt+KeyN"],
    ["trackMute", k("Mute track"), "~KeyM", "~shift+KeyM", "KeyM"],
    ["trackSolo", k("Solo track"), "~alt+KeyS", "KeyS", "KeyS"],
    ["trackUp", k("Track above"), "ArrowUp"],
    ["trackDown", k("Track below"), "ArrowDown"],
    ["zoomIn", k("Zoom in"), "PageUp ~Equal", "Equal", "mod+ArrowRight ~Equal"],
    ["zoomOut", k("Zoom out"), "PageDown ~Minus", "Minus", "mod+ArrowLeft ~Minus"],
    ["zoomFit", k("Show the whole song"), "~KeyZ", "KeyW", "KeyZ"],
  ]],
  [k("Only in Side B"), [
    ["waves", k("Waves"), "~shift+KeyW"],
    ["strings", k("Strings"), "~shift+KeyG"],
    ["hum", k("Hum it"), "~shift+KeyH"],
    ["energy", k("Energy line"), "~shift+KeyE"],
    ["raga", k("Raga and taal"), "~shift+KeyR"],
    ["check", k("Mix check"), "~shift+KeyC"],
    ["tape", k("Record sound"), "~shift+KeyV"],
    ["help", k("Help book"), "F1"],
    ["keys", k("Shortcuts"), "?"],
  ]],
];
const AT = { fl: 2, live: 3, logic: 4 } as const, all = TABLE.flatMap(([, rows]) => rows);
const own = (key: string) => key.startsWith("~");
/** Every key a command has, as it is written in the table. */
export const keysOf = (id: Cmd, set: KeySet): string[] => { const r = all.find((x) => x[0] === id)!; return (r[AT[set]] ?? r[2]).split(" ").filter(Boolean); };
/** The software itself uses this key for this. */
export const native = (id: Cmd, set: KeySet) => !own(keysOf(id, set)[0] ?? "~");

export type Press = { code: string; key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean };
const said = (e: Press) => e.key === "?" && !e.ctrlKey && !e.metaKey && !e.altKey ? "?" : `${e.ctrlKey || e.metaKey ? "mod+" : ""}${e.altKey ? "alt+" : ""}${e.shiftKey ? "shift+" : ""}${e.code.replace(/^Numpad(?=Enter)/, "").replace("NumpadAdd", "Equal").replace("NumpadSubtract", "Minus")}`;
const plain = (key: string) => { const b = key.replace(/^~/, "").split("+"), code = b.pop()!, has = (m: string) => (b.includes(m) ? `${m}+` : ""); return `${has("mod") || (b.includes("ctrl") ? "mod+" : "")}${has("alt")}${has("shift")}${code}`; };
const MAPS = Object.fromEntries(KEY_SETS.map(([set]) => [set, new Map(all.flatMap((r) => keysOf(r[0], set).map((key) => [plain(key), r[0]] as const)))])) as Record<KeySet, Map<string, Cmd>>;
/** What a press means to someone who knows this software. */
export const meaning = (e: Press, set: KeySet): Cmd | null => MAPS[set].get(said(e)) ?? null;

const NAMES: Record<string, string> = { Delete: "Del", Backspace: "⌫", Enter: "Enter", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", PageUp: "PgUp", PageDown: "PgDn", Equal: "+", Minus: "−", Space: "Space" };
/** A key the way it is printed on the keyboard in front of someone. */
export function printed(key: string, mac: boolean) {
  const b = key.replace(/^~/, "").split("+"), code = b.pop()!, name = NAMES[code] ?? code.replace(/^(Key|Digit)/, "");
  return b.map((m) => (m === "ctrl" ? (mac ? "⌃" : "Ctrl ") : m === "mod" ? (mac ? "⌘" : "Ctrl ") : m === "alt" ? (mac ? "⌥" : "Alt ") : mac ? "⇧" : "Shift ")).join("") + name;
}
/** Letters that are piano keys while the typing keyboard is on. */
export const TYPED = new Set(["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyW", "KeyE", "KeyT", "KeyY", "KeyU", "KeyO", "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyQ", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7"]);
