import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CONFIG, SHOP } from "@/config";
import { BuyLink } from "@/components/ui/BuyButton";
import { Name } from "@/components/ui/Name";
import { Corner } from "@/components/ui/SiteBar";
import { loadMe, useMe } from "@/lib/me";
import { send } from "@/shop/api";
import { BEAT, BPM, METERS, NAMES, SCALES, STEP, barOf, barsOf, clock, keyName, pulseOf, scaleOf, tickSeconds } from "../model";
import { LONGEST, encode } from "../recipe";
import type { Cmd } from "../keys";
import { seen, store, studio, useStudio, type Hand } from "../studio";
import { keyFor, menus } from "./acts";
import { Btn, CMD, Icon, Menu, PIECE_FILES, Pick, under, useFrame, usePhone, type IconName } from "./ui";
import { k, w } from "@/content/say";

export type Panel = "new" | "add" | "export" | "piece" | "marks" | "keys" | "help" | "plan" | "raga";

const mixing = (s: ReturnType<typeof useStudio>) => !!s.mix && s.mix !== "tape" && s.open;
/** Keeps the piece in the account. Someone signed out signs in, and finds it waiting. */
export function useKeep() {
  const s = useStudio(), { status, me } = useMe(), [said, setSaid] = useState<"" | "busy" | "saved">("");
  useEffect(() => setSaid(""), [s.piece]);
  const away = (to: string) => { store.set("draft", encode(studio.s.piece)); location.href = to; };
  const keep = async () => {
    if (status !== "in") return away("/sign-in?next=/side-b");
    if (!me?.complete) return away("/welcome?next=/side-b");
    if (said) return;
    const { piece } = studio.s, recipe = encode(piece);
    if (recipe.length > LONGEST) { studio.set({ error: w("This piece is too full to save to your account. It stays in this browser, and Export downloads it.") }); return; }
    setSaid("busy");
    const r = await send<{ error?: string }>("/api/beats", { name: piece.name.trim() || w("A piece"), recipe }).catch(() => null);
    if (r?.status === 401) { await loadMe(); return away("/sign-in?next=/side-b"); }
    if (r?.status === 200) { setSaid("saved"); studio.set({ say: w("Saved to your account"), error: null }); return; }
    setSaid(""); studio.set({ error: r?.status === 409 ? w("You have 100 pieces saved. Delete one in your account first.") : w("That didn't save. Check your connection and try again.") });
  };
  return { keep: () => void keep(), said, text: said === "busy" ? w("Saving") : said === "saved" ? w("Saved") : w("Save") };
}

/** The menus every other studio has, in the same order. What the piece is called stands in the middle, where a window has its title. */
export function Head({ open }: { open: (p: Panel) => void }) {
  const s = useStudio(), phone = usePhone(), { keep, text, said } = useKeep(), file = useRef<HTMLInputElement>(null), [menu, setMenu] = useState<{ i: number; at: ReturnType<typeof under> } | null>(null), bar = useRef<HTMLDivElement>(null);
  useEffect(() => { addEventListener("sideb-save", keep); return () => removeEventListener("sideb-save", keep); });
  if (phone) return (
    <header className="st-head">
      <div className="st-left">
        <Link className="bar-logo" to="/" search={(prev) => prev} aria-label={w("{brand}, front page", { brand: CONFIG.brand })}><Name /></Link>
        <div className="st-name"><button type="button" aria-haspopup="dialog" onClick={() => open("piece")}><span>{s.piece.name}</span><Icon name="down" /></button></div>
        <div className="st-group"><Btn icon="undo" label={w("Undo")} disabled={!s.undo} onClick={() => studio.undo()} /></div>
      </div>
      <div className="st-right">
        <button type="button" className="btn st-export" aria-haspopup="dialog" onClick={() => open("export")}><span>{w("Export")}</span></button>
        <nav className="st-site" aria-label={w("Site")}><Corner /></nav>
      </div>
    </header>
  );
  const list = menus(s, open, { save: keep, file: () => file.current?.click() }), show = (i: number) => { const n = (i + list.length) % list.length, el = bar.current!.children[n]; setMenu({ i: n, at: under(el) }); };
  return (
    <header className="st-head">
      <div className="st-left">
        <Link className="bar-logo" to="/" search={(prev) => prev} aria-label={w("{brand}, front page", { brand: CONFIG.brand })}><Name /></Link>
        <div className="mb" role="menubar" aria-label={w("Menus")} ref={bar} onKeyDown={(e) => { const at = [...bar.current!.children].indexOf(document.activeElement!), d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d && at >= 0) { e.preventDefault(); e.stopPropagation(); (bar.current!.children[(at + d + list.length) % list.length] as HTMLElement).focus(); } if (e.key === "ArrowDown" && at >= 0) { e.preventDefault(); e.stopPropagation(); show(at); } }}>
          {list.map((m, i) => <button key={m.id} type="button" role="menuitem" aria-haspopup="menu" aria-expanded={menu?.i === i} data-menu={m.id} tabIndex={i ? -1 : 0} onPointerDown={(e) => { if (e.button) return; e.preventDefault(); if (menu?.i === i) setMenu(null); else show(i); }} onClick={(e) => { if (!e.detail) show(i); }} onPointerEnter={() => { if (menu && menu.i !== i) show(i); }}>{m.name}</button>)}
        </div>
      </div>
      <label className="st-name"><input aria-label={w("Name of the piece")} data-tip={w("Press to rename")} value={s.piece.name} maxLength={40} spellCheck={false} size={Math.max(6, Math.min(24, s.piece.name.length))} onChange={(e) => studio.setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} /></label>
      <div className="st-right">
        <Btn icon={said === "saved" ? "tick" : "save"} className="st-save" label={said ? text : w("Save to your account. It is always kept in this browser.")} words={text} keys={keyFor("save")} onClick={keep} />
        <button type="button" className="btn st-export" aria-haspopup="dialog" onClick={() => open("export")}><span>{w("Export")}</span></button>
        <nav className="st-site" aria-label={w("Site")}><Corner /></nav>
      </div>
      <input ref={file} type="file" hidden accept={PIECE_FILES} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void studio.bringProject(f); }} />
      {menu && <Menu key={menu.i} at={menu.at} label={list[menu.i].name} acts={list[menu.i].acts} close={() => setMenu(null)} beside={(d) => show(menu.i + d)} />}
    </header>
  );
}

/** A phone has the parts of the studio along the bottom. */
export function Rail({ open }: { open: (p: Panel) => void }) {
  const s = useStudio(), tape = s.open && s.mix === "tape", mix = mixing(s), water = s.open && !s.mix && s.tab === "play" && s.way === "waves";
  return (
    <nav className="rl" aria-label={w("Parts of the studio")}>
      <Btn icon="layers" className="rl-song" label={w("The song")} words={w("Song")} on={!water && !tape && !mix} onClick={() => studio.close()} /><Btn icon="add" className="rl-add" label={w("Add a track")} words={w("Add")} aria-haspopup="dialog" onClick={() => open("add")} />
      <Btn icon="waves" className="st-waves" label={w("Play by dragging on water")} words={w("Waves")} on={water} onClick={() => studio.surface("waves")} />
      <Btn icon="mic" className="st-mic" label={w("Record through a microphone or a sound card")} words={w("Record")} on={tape} onClick={() => studio.mixer("tape")} />
      <Btn icon="mixer" className="st-mix" label={w("Every level side by side")} words={w("Mixer")} on={mix} onClick={() => studio.mixer()} />
    </nav>
  );
}

const SWINGS = [[50, k("None")], [54, k("Light")], [58, k("Medium")], [62, k("Strong")], [66, k("Full")]] as const;

/** A number to type, or to nudge. */
export function Tempo() {
  const { bpm } = useStudio().piece, [text, setText] = useState<string | null>(null);
  const done = () => { const v = parseInt(text ?? "", 10); if (v) studio.setBpm(v); setText(null); };
  return (
    <div className="st-tempo" role="group" aria-label={w("Tempo")}>
      <Btn icon="less" label={w("Slower")} disabled={bpm <= BPM[0]} onClick={() => studio.setBpm(bpm - 1)} />
      <label><input inputMode="numeric" aria-label={w("Beats per minute")} value={text ?? bpm} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 3))} onBlur={done}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); const d = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); setText(null); studio.setBpm(bpm + d); } }} /><span>{w("BPM")}</span></label>
      <Btn icon="add" label={w("Faster")} disabled={bpm >= BPM[1]} onClick={() => studio.setBpm(bpm + 1)} />
    </div>
  );
}
export const RootPick = () => { const { root, minor, scale } = useStudio().piece; return <Pick label={w("Key")} value={root} options={NAMES.map((n, i) => [i, n] as const)} onPick={(v) => studio.setKey({ root: v, minor, scale })} />; };
/** The two everyone knows first, then the rest. */
export const ScalePick = () => { const { piece } = useStudio(); return <Pick label={w("Scale")} value={scaleOf(piece).id} options={SCALES.map((x, i) => [x.id, w(x.name), i < 2 ? undefined : w("More scales")] as const)} onPick={(id) => { const x = SCALES.find((q) => q.id === id)!; studio.setKey({ root: piece.root, minor: x.minor, scale: id === "major" || id === "minor" ? undefined : id }); }} />; };
export const MeterPick = () => { const { meter = 8 } = useStudio().piece; return <Pick label={w("Beats in a bar")} value={meter} options={METERS.map(([v, t]) => [v, t] as const)} onPick={(v) => studio.setMeter(v)} />; };
export const meterName = (meter = 8) => METERS.find((m) => m[0] === meter)?.[1] ?? "4/4";
export const SwingPick = () => { const v = Math.round(useStudio().piece.swing * 100), near = SWINGS.reduce((a, b) => (Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a))[0]; return <Pick label={w("Swing")} value={near} options={SWINGS.map(([v, t]) => [v, w(t)] as const)} onPick={(x) => studio.setSwing(x / 100)} />; };

function Clock() {
  const bar = useRef<HTMLElement>(null), time = useRef<HTMLSpanElement>(null), s = useStudio(), bar_ = barOf(s.piece), pulse = pulseOf(s.piece), all = barsOf(s.piece) * bar_ * tickSeconds(s.piece.bpm);
  useFrame((t) => {
    const count = studio.player.counting, a = count !== null && t < count ? `−${Math.min(bar_ / pulse, Math.ceil((count - t) / pulse))}` : `${Math.floor(t / bar_) + 1}.${Math.floor((t % bar_) / pulse) + 1}`, b = clock(Math.max(0, t) * tickSeconds(s.piece.bpm));
    if (bar.current && bar.current.textContent !== a) bar.current.textContent = a;
    if (time.current && time.current.textContent !== b) time.current.textContent = b;
  });
  return <p className="st-clock" aria-hidden="true"><b ref={bar}>1.1</b><small><span ref={time}>0:00</span><i> / {clock(all)}</i></small></p>;
}
function Level() {
  const ref = useRef<HTMLElement>(null), v = useRef(0);
  // The level of the whole piece runs along the bottom of the numbers.
  useFrame(() => { v.current = Math.max(studio.player.level(), v.current * 0.9); if (ref.current) ref.current.style.scale = `${Math.min(1, v.current ** 0.6).toFixed(3)} 1`; });
  return <span className="st-level" aria-hidden="true"><i ref={ref} /></span>;
}

/** What a press does on the tracks. The same five every studio has. */
const HANDS: readonly [Hand, Cmd, IconName, string][] = [["pick", "pick", "point", k("Pointer: pick, move and stretch clips")], ["draw", "draw", "draw", k("Draw: press or drag to add a clip")], ["slice", "slice", "cut", k("Slice: press a clip to cut it there")], ["erase", "erase", "rub", k("Erase: drag over clips to delete them")], ["hush", "hush", "hush", k("Mute: drag over clips to silence them")]];
const GRIDS = [[0, k("Smart")], [-1, k("Bar")], [BEAT, k("Beat")], [BEAT / 2, "1/8"], [STEP, "1/16"]] as const;
/** The bar under the menus: getting around on the left, playing in the middle, the tools on the right. */
export function Transport({ open }: { open: (p: Panel) => void }) {
  const s = useStudio(), phone = usePhone(), rec = s.rec !== "off", tape = seen(s, "tape");
  return (
    <div className="st-bar" role="group" aria-label={w("Player and tools")}>
      {!phone && <div className="st-side">
        <Btn icon="side" className="st-lib" label={seen(s, "lib") ? w("Hide the browser") : w("Sounds, loops, effects and files")} words={w("Browser")} keys={keyFor("browser")} on={seen(s, "lib")} onClick={() => studio.show("lib")} />
        <i className="st-cut" /><Btn icon="undo" label={w("Undo")} keys={keyFor("undo")} disabled={!s.undo} onClick={() => studio.undo()} /><Btn icon="redo" label={w("Redo")} keys={keyFor("redo")} disabled={!s.redo} onClick={() => studio.redo()} />
      </div>}
      <div className="st-mid">
        <div className="st-run">
          <Btn icon="start" label={w("Back to the start")} keys={keyFor("start")} onClick={() => studio.toStart()} />
          <Btn icon={s.playing ? "stop" : "play"} label={s.playing ? w("Stop") : w("Play")} keys={keyFor("play")} className="st-play" data-mark="play" disabled={s.status === "none"} onClick={() => studio.toggle()} />
          <Btn icon="rec" label={rec ? w("Stop recording") : tape ? w("Record what comes in") : w("Record what you play")} keys={keyFor("record")} className="st-rec" on={rec} disabled={s.status === "none"} onClick={() => studio.record()} />
          <Btn icon="loop" label={w("Loop")} keys={keyFor("loop")} on={s.loop} onClick={() => studio.set({ loop: !s.loop, range: s.loop ? s.range : null })} />
          <Btn icon="click" label={w("Metronome")} keys={keyFor("click")} on={s.click} onClick={() => studio.set({ click: !s.click })} />
        </div>
        <div className="st-face">
          <Clock />
          {!phone && <><Tempo />
            <button type="button" className="st-key" aria-haspopup="dialog" data-tip={w("Key, scale, beats in a bar and swing")} onClick={() => open("piece")}><span>{keyName(s.piece)}</span><small>{meterName(s.piece.meter)}</small><Icon name="down" /></button></>}
          <Level />
        </div>
      </div>
      {!phone && <div className="st-side st-tools">
        <div className="ed-pens" role="radiogroup" aria-label={w("What a press on the tracks does")}>{HANDS.map(([id, cmd, icon, label]) => <Btn key={id} icon={icon} label={w(label)} keys={keyFor(cmd)} role="radio" aria-checked={s.hand === id} data-on={s.hand === id || undefined} onClick={() => studio.set({ hand: id })} />)}</div>
        <Pick label={w("Snap")} value={s.grid} options={GRIDS.map(([v, t]) => [v, w(t)] as const)} onPick={(grid) => studio.set({ grid })} />
      </div>}
    </div>
  );
}

/* ---------- the line at the bottom ---------- */
const COPY = CMD === "⌘" ? "⌥" : "Ctrl";
/** What the hand can do right now, where the eye looks when it doesn't know. */
function hint(s: ReturnType<typeof useStudio>) {
  if (s.rec !== "off") return w("Recording. Press Stop when you're done.");
  if (s.area === "song" || !s.open) {
    if (s.hand === "draw") return w("Press to add a clip, or drag for a longer one. Clips can still be moved and stretched.");
    if (s.hand === "slice") return w("Press a clip to cut it in two there."); if (s.hand === "erase") return w("Drag over clips to delete them."); if (s.hand === "hush") return w("Drag over clips to silence them, or to let them sound again.");
    return s.many.length > 1 ? w("Drag one to move them all. Hold {key} to drag a copy.", { key: COPY }) : w("Drag a clip to move it, or its ends to resize it. Hold {key} to drag a copy. Press twice on empty ground for a new one.", { key: COPY });
  }
  if (s.mix === "tape") return s.make === "sound" ? w("The recording lands on the bar the playhead is in.") : s.make === "tune" ? w("Hum or whistle one note at a time. It lands in the key of the piece.") : w("Say boom for the kick, ka for the snare and ts for the hi-hat.");
  if (s.mix) return s.mix !== "lines" ? w("Drag a fader. Press it twice to put it back. Shift makes it finer.") : "";
  const l = studio.layer; if (!l) return "";
  if (s.tab === "play") return s.way === "waves" ? w("Drag on the water. Hold still and it repeats in rhythm.") : s.way === "strings" ? w("Drag across the strings. Keys 1 to 7 play the chords.") : l.kind === "drums" ? w("Letter keys play the pads.") : w("A to K are the white keys. Z and X change the octave.");
  if (s.tab === "sound" || s.tab === "fx") return w("Drag a dial up or down. Press it twice to put it back. Shift makes it finer.");
  if (s.tab === "lines") return w("Press to add a dot. Drag it anywhere. Press it again to take it away.");
  if (s.tab === "ideas") return w("Everything here goes into the open clip, and Undo takes it back.");
  if (l.kind === "song") return w("Drag the bright part to choose what is heard. Drag its ends to trim.");
  if (l.kind === "drums") return w("Press to add a hit, and drag to paint. The right button erases.");
  return { draw: w("Press to add a note, drag its end for length. Shift and drag picks several. The right button erases."), pick: w("Drag around notes to pick them. Then move, copy or delete them together."), cut: w("Press a note to split it there."), rub: w("Drag over notes to delete them.") }[s.pen];
}
export function Foot({ open }: { open: (p: Panel) => void }) {
  const s = useStudio(), [say, setSay] = useState("");
  useEffect(() => { if (!s.say) return; setSay(s.say); const t = setTimeout(() => setSay(""), 4200); return () => clearTimeout(t); }, [s.say, s.changed]);
  return <footer className="st-foot"><p data-said={!!say || undefined}>{say || hint(s)}</p><button type="button" className="link" aria-haspopup="dialog" onClick={() => open("keys")}>{w("Shortcuts")}</button><BuyLink plan={SHOP.defaultPlan} className="link">{w("Get Premium")}</BuyLink></footer>;
}
