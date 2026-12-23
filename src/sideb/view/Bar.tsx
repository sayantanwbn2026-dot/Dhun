import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CONFIG, SHOP } from "@/config";
import { BuyLink } from "@/components/ui/BuyButton";
import { Name } from "@/components/ui/Name";
import { Corner } from "@/components/ui/SiteBar";
import { loadMe, useMe } from "@/lib/me";
import { send } from "@/shop/api";
import { BPM, METERS, NAMES, SCALES, barOf, barsOf, clock, keyName, pulseOf, scaleOf, tickSeconds } from "../model";
import { LONGEST, encode } from "../recipe";
import { store, studio, useStudio, type Shelf } from "../studio";
import { Btn, CMD, Icon, Pick, useFrame, usePhone } from "./ui";
import { k, w } from "@/content/say";

export type Panel = "new" | "add" | "export" | "piece" | "marks" | "keys" | "help" | "plan";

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

/** What the piece is called, and where it is kept. */
export function Head({ open }: { open: (p: Panel) => void }) {
  const s = useStudio(), phone = usePhone(), { keep, text, said } = useKeep();
  return (
    <header className="st-head">
      <div className="st-left">
        <Link className="bar-logo" to="/" search={(prev) => prev} aria-label={w("{brand}, front page", { brand: CONFIG.brand })}><Name /></Link>
        <div className="st-name">
          {phone ? <button type="button" aria-haspopup="dialog" onClick={() => open("piece")}><span>{s.piece.name}</span><Icon name="down" /></button> : <label>
            <input aria-label={w("Name of the piece")} data-tip={w("Press to rename")} value={s.piece.name} maxLength={40} spellCheck={false} size={Math.max(6, Math.min(24, s.piece.name.length))} onChange={(e) => studio.setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
            <small>{said === "saved" ? w("Saved to your account") : w("Kept in this browser")}</small></label>}
        </div>
        {!phone && <Btn icon="add" className="st-new" label={w("Start or open another piece")} words={w("New")} aria-haspopup="dialog" onClick={() => open("new")} />}
        <div className="st-group">
          <Btn icon="undo" label={w("Undo")} keys={`${CMD}Z`} disabled={!s.undo} onClick={() => studio.undo()} />
          {!phone && <Btn icon="redo" label={w("Redo")} keys={`${CMD}Y`} disabled={!s.redo} onClick={() => studio.redo()} />}
        </div>
      </div>
      <div className="st-right">
        {!phone && <Btn icon={said === "saved" ? "tick" : "save"} className="st-save" label={said ? text : w("Save to your account")} words={text} onClick={keep} />}
        <button type="button" className="btn st-export" aria-haspopup="dialog" onClick={() => open("export")}><span>{w("Export")}</span></button>
        <nav className="st-site" aria-label={w("Site")}><Corner /></nav>
      </div>
    </header>
  );
}

/** Every part of the studio, by name: what can be added, then the ways to play, record and mix. A phone has it along the bottom. */
export function Rail({ open }: { open: (p: Panel) => void }) {
  const s = useStudio(), phone = usePhone(), tape = s.open && s.mix === "tape", mix = mixing(s), water = s.open && !s.mix && s.tab === "play" && s.way === "waves", shelf = (x: Shelf) => ({ on: s.lib && s.rack === x, onClick: () => studio.shelf(x) });
  const play = <><Btn icon="waves" className="st-waves" label={w("Play by dragging on water")} words={w("Waves")} keys="W" on={water} onClick={() => studio.surface("waves")} />
    <Btn icon="mic" className="st-mic" label={w("Record through a microphone or a sound card")} words={w("Record")} keys="I" on={tape} onClick={() => studio.mixer("tape")} />
    <Btn icon="mixer" className="st-mix" label={w("Every level side by side")} words={w("Mixer")} keys="X" on={mix} onClick={() => studio.mixer()} /></>;
  return (
    <nav className="rl" aria-label={w("Parts of the studio")}>
      {phone ? <><Btn icon="layers" className="rl-song" label={w("The song")} words={w("Song")} on={!water && !tape && !mix} onClick={() => studio.close()} /><Btn icon="add" className="rl-add" label={w("Add a layer")} words={w("Add")} aria-haspopup="dialog" onClick={() => open("add")} />{play}</>
        : <><Btn icon="keys" className="st-lib" label={w("Every kit and instrument")} words={w("Sounds")} keys="B" {...shelf("sounds")} /><Btn icon="loop" label={w("Ready beats, chords and tunes")} words={w("Loops")} {...shelf("loops")} /><Btn icon="dial" label={w("Room, echo, drive and the rest")} words={w("Effects")} {...shelf("fx")} /><Btn icon="files" label={w("Songs, sounds and notes from your device")} words={w("Files")} {...shelf("own")} />
          <i className="rl-cut" />{play}
          <Btn icon="help" className="st-help" label={w("A walk around, and help on every part")} words={w("Guide")} aria-haspopup="dialog" onClick={() => open("help")} /></>}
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

export function Transport({ open }: { open: (p: Panel) => void }) {
  const s = useStudio(), phone = usePhone(), rec = s.rec !== "off", tape = s.open && s.mix === "tape";
  return (
    <div className="st-bar" role="group" aria-label={w("Player")}>
      <div className="st-run">
        <Btn icon="start" label={w("Back to the start")} keys="Home" onClick={() => studio.toStart()} />
        <Btn icon={s.playing ? "stop" : "play"} label={s.playing ? w("Stop") : w("Play")} keys={w("Space")} className="st-play" data-mark="play" disabled={s.status === "none"} onClick={() => studio.toggle()} />
        <Btn icon="rec" label={rec ? w("Stop recording") : tape ? w("Record what comes in") : w("Record what you play")} keys="R" className="st-rec" on={rec} disabled={s.status === "none"} onClick={() => studio.record()} />
        <Btn icon="loop" label={w("Loop")} keys="L" on={s.loop} onClick={() => studio.set({ loop: !s.loop, range: null })} />
        <Btn icon="click" label={w("Metronome")} on={s.click} onClick={() => studio.set({ click: !s.click })} />
      </div>
      <div className="st-face">
        <Clock />
        {!phone && <><Tempo />
          <button type="button" className="st-key" aria-haspopup="dialog" data-tip={w("Key, scale, beats in a bar and swing")} onClick={() => open("piece")}><span>{keyName(s.piece)}</span><small>{meterName(s.piece.meter)}</small><Icon name="down" /></button></>}
        <Level />
      </div>
    </div>
  );
}

/* ---------- the line at the bottom ---------- */
/** What the hand can do right now, where the eye looks when it doesn't know. */
function hint(s: ReturnType<typeof useStudio>) {
  if (s.rec !== "off") return w("Recording. Press Stop when you're done.");
  if (s.many.length > 1) return w("Drag one to move them all. Arrow keys work too.");
  if (!s.open) return w("Press an empty place on a row to add a block. Shift and drag picks several.");
  if (s.mix === "tape") return w("R starts and stops a recording. It lands on the bar the line is in.");
  if (s.mix) return s.mix !== "lines" ? w("Drag a fader. Press it twice to put it back. Shift makes it finer.") : "";
  const l = studio.layer; if (!l) return "";
  if (s.tab === "play") return s.way === "waves" ? w("Drag on the water. Hold still and it repeats in rhythm.") : s.way === "strings" ? w("Drag across the strings. Keys 1 to 7 play the chords.") : l.kind === "drums" ? w("Letter keys play the pads.") : w("A to K are the white keys. Z and X change the octave.");
  if (s.tab === "sound" || s.tab === "fx") return w("Drag a dial up or down. Press it twice to put it back. Shift makes it finer.");
  if (s.tab === "lines") return w("Press to add a dot. Drag it anywhere. Press it again to take it away.");
  if (s.tab === "ideas") return w("Everything here goes into the open block, and Undo takes it back.");
  if (l.kind === "song") return w("Drag the bright part to choose what is heard. Drag its ends to trim.");
  if (l.kind === "drums") return w("Press to add a hit, and drag to paint. The right button erases.");
  return { draw: w("Press to add a note, drag its end for length. Shift and drag picks several. The right button erases."), pick: w("Drag around notes to pick them. Then move, copy or delete them together."), cut: w("Press a note to split it there."), rub: w("Drag over notes to delete them.") }[s.pen];
}
export function Foot({ open }: { open: (p: Panel) => void }) {
  const s = useStudio(), [say, setSay] = useState("");
  useEffect(() => { if (!s.say) return; setSay(s.say); const t = setTimeout(() => setSay(""), 4200); return () => clearTimeout(t); }, [s.say, s.changed]);
  return <footer className="st-foot"><p data-said={!!say || undefined}>{say || hint(s)}</p><button type="button" className="link" aria-haspopup="dialog" onClick={() => open("keys")}>{w("Shortcuts")}</button><BuyLink plan={SHOP.defaultPlan} className="link">{w("Get Premium")}</BuyLink></footer>;
}
