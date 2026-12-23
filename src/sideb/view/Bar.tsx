import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CONFIG, SHOP } from "@/config";
import { BuyLink } from "@/components/ui/BuyButton";
import { Corner } from "@/components/ui/SiteBar";
import { loadMe, useMe } from "@/lib/me";
import { send } from "@/shop/api";
import { BAR, BPM, NAMES, barsOf, clock, tickSeconds } from "../model";
import { LONGEST, encode } from "../recipe";
import { store, studio, useStudio } from "../studio";
import { Btn, Icon, Pick, useFrame, usePhone } from "./ui";

export type Panel = "new" | "add" | "export" | "piece";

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
    if (recipe.length > LONGEST) { studio.set({ error: "This piece is too full to save to your account. It stays in this browser, and Export downloads it." }); return; }
    setSaid("busy");
    const r = await send<{ error?: string }>("/api/beats", { name: piece.name.trim() || "A piece", recipe }).catch(() => null);
    if (r?.status === 401) { await loadMe(); return away("/sign-in?next=/side-b"); }
    if (r?.status === 200) { setSaid("saved"); studio.set({ say: "Saved to your account", error: null }); return; }
    setSaid(""); studio.set({ error: r?.status === 409 ? "You have 100 pieces saved. Delete one in your account first." : "That didn't save. Check your connection and try again." });
  };
  return { keep: () => void keep(), text: said === "busy" ? "Saving" : said === "saved" ? "Saved" : "Save" };
}

export function Head({ open, guide }: { open: (p: Panel) => void; guide: () => void }) {
  const s = useStudio(), phone = usePhone(), { keep, text } = useKeep();
  return (
    <header className="st-head">
      <Link className="bar-logo" to="/" search={(prev) => prev} aria-label={`${CONFIG.brand}, front page`}>{CONFIG.brand}</Link>
      <div className="st-name">
        {phone ? <button type="button" aria-haspopup="dialog" onClick={() => open("piece")}><span>{s.piece.name}</span><Icon name="down" /></button> : <>
          <input aria-label="Name of the piece" value={s.piece.name} maxLength={40} spellCheck={false} size={Math.max(6, s.piece.name.length)} onChange={(e) => studio.setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
          <Btn icon="add" label="Start or open another piece" words="New" onClick={() => open("new")} />
        </>}
      </div>
      <div className="st-group">
        <Btn icon="undo" label="Undo" disabled={!s.undo} onClick={() => studio.undo()} />
        {!phone && <Btn icon="redo" label="Redo" disabled={!s.redo} onClick={() => studio.redo()} />}
      </div>
      {!phone && <button type="button" className="st-word" onClick={guide}>Guide</button>}
      {!phone && <button type="button" className="st-word" onClick={keep}>{text}</button>}
      <button type="button" className="btn st-export" aria-haspopup="dialog" onClick={() => open("export")}><span>Export</span></button>
      <nav className="st-site" aria-label="Site"><BuyLink plan={SHOP.defaultPlan} className="link">Get Premium</BuyLink><Corner /></nav>
    </header>
  );
}

const KEYS = [true, false].flatMap((minor) => NAMES.map((n, i) => [`${i}${minor ? "m" : ""}`, `${n} ${minor ? "minor" : "major"}`] as const));
const SWINGS = [[50, "None"], [54, "Light"], [58, "Medium"], [62, "Strong"], [66, "Full"]] as const;

/** A number to type, or to nudge. */
export function Tempo() {
  const { bpm } = useStudio().piece, [text, setText] = useState<string | null>(null);
  const done = () => { const v = parseInt(text ?? "", 10); if (v) studio.setBpm(v); setText(null); };
  return (
    <div className="st-tempo" role="group" aria-label="Tempo">
      <Btn icon="less" label="Slower" disabled={bpm <= BPM[0]} onClick={() => studio.setBpm(bpm - 1)} />
      <label><input inputMode="numeric" aria-label="Beats per minute" value={text ?? bpm} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 3))} onBlur={done}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); const d = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); setText(null); studio.setBpm(bpm + d); } }} /><span>BPM</span></label>
      <Btn icon="add" label="Faster" disabled={bpm >= BPM[1]} onClick={() => studio.setBpm(bpm + 1)} />
    </div>
  );
}
export const KeyPick = () => { const { root, minor } = useStudio().piece; return <Pick label="Key" value={`${root}${minor ? "m" : ""}`} options={KEYS} onPick={(v) => studio.setKey(parseInt(v, 10), v.endsWith("m"))} />; };
export const SwingPick = () => { const v = Math.round(useStudio().piece.swing * 100), near = SWINGS.reduce((a, b) => (Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a))[0]; return <Pick label="Swing" value={near} options={SWINGS} onPick={(x) => studio.setSwing(x / 100)} />; };

function Clock() {
  const bar = useRef<HTMLElement>(null), time = useRef<HTMLSpanElement>(null), s = useStudio(), all = barsOf(s.piece) * BAR * tickSeconds(s.piece.bpm);
  useFrame((t) => {
    const count = studio.player.counting, beat = Math.floor(t / 96), a = count !== null && t < count ? `−${Math.min(4, Math.ceil((count - t) / 96))}` : `${Math.floor(beat / 4) + 1}.${(beat % 4) + 1}`, b = clock(Math.max(0, t) * tickSeconds(s.piece.bpm));
    if (bar.current && bar.current.textContent !== a) bar.current.textContent = a;
    if (time.current && time.current.textContent !== b) time.current.textContent = b;
  });
  return <p className="st-clock" aria-hidden="true"><b ref={bar}>1.1</b><small><span ref={time}>0:00</span> / {clock(all)}</small></p>;
}
function Level() {
  const ref = useRef<HTMLElement>(null), v = useRef(0);
  useFrame(() => { v.current = Math.max(studio.player.level(), v.current * 0.9); if (ref.current) ref.current.style.scale = `${Math.min(1, v.current ** 0.6).toFixed(3)} 1`; });
  return <span className="st-level" aria-hidden="true"><i ref={ref} /></span>;
}

export function Transport() {
  const s = useStudio(), phone = usePhone(), rec = s.rec !== "off";
  return (
    <div className="st-bar" role="group" aria-label="Player">
      <div className="st-run">
        <Btn icon="start" label="Back to the start" onClick={() => studio.toStart()} />
        <Btn icon={s.playing ? "stop" : "play"} label={s.playing ? "Stop" : "Play"} className="st-play" data-mark="play" disabled={s.status === "none"} onClick={() => studio.toggle()} />
        <Btn icon="rec" label={rec ? "Stop recording" : "Record what you play"} words={phone ? undefined : rec ? (s.rec === "count" ? "Get ready" : "Recording") : "Record"} className="st-rec" on={rec} disabled={s.status === "none"} onClick={() => studio.record()} />
        <Btn icon="loop" label="Loop" words={phone ? undefined : "Loop"} on={s.loop} onClick={() => studio.set({ loop: !s.loop, range: null })} />
        <Btn icon="click" label="Metronome" words={phone ? undefined : "Metronome"} on={s.click} onClick={() => studio.set({ click: !s.click })} />
      </div>
      <Clock />
      {!phone && <div className="st-facts"><Tempo /><KeyPick /><SwingPick /></div>}
      {!phone && <Level />}
    </div>
  );
}
