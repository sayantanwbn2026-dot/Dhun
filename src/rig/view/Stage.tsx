import { useEffect, useState, type CSSProperties } from "react";
import { w } from "@/content/say";
import { Btn } from "@/sideb/view/parts";
import { board, useBoard } from "../board";
import { BANK, pedalOf, slotOf } from "../kit";
import { Meter, Pic, Tool } from "./bits";

/** For playing: the patch from two metres away, the bank under your hand, and nothing that can be changed by accident. */
export function Stage() {
  const s = useBoard(), p = s.edit, at = board.at, from = Math.floor(at / BANK) * BANK, next = (at + 1) % s.patches.length, [full, setFull] = useState(false);
  // The screen stays on, and says how long a song has to wait.
  useEffect(() => { let lock: WakeLockSentinel | null = null, off = false; const ask = () => { if (document.visibilityState === "visible") void navigator.wakeLock?.request("screen").then((l) => { if (off) void l.release(); else lock = l; }).catch(() => {}); }; ask(); document.addEventListener("visibilitychange", ask); const f = () => setFull(!!document.fullscreenElement); document.addEventListener("fullscreenchange", f); return () => { off = true; void lock?.release(); document.removeEventListener("visibilitychange", ask); document.removeEventListener("fullscreenchange", f); if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); }; }, []);
  return (
    <section className="rg-stage" aria-label={w("Stage view")}>
      <div className="rg-stage-top">
        <Btn icon="back" label={w("Back to editing")} words={w("Edit")} onClick={() => { board.set({ stage: false }); }} />
        <span className="rg-stage-in"><Meter of="in" /><Meter of="out" /></span>
        <button type="button" className="tb rg-tap" data-tip={w("Tap the tempo")} data-keys={w("Space")} onPointerDown={() => board.tap()} onClick={(e) => { if (!e.detail) board.tap(); }}><b>{board.bpm}</b><span>{w("Tap")}</span></button>
        <Tool pic="tuner" label={w("Tuner")} words={w("Tuner")} keys="T" on={s.tuner} onClick={() => board.tune()} />
        <Btn icon="hush" label={w("Mute")} words={w("Mute")} keys="M" on={s.quiet} onClick={() => board.hush()} />
        {document.fullscreenEnabled && <Tool pic="full" label={full ? w("Leave full screen") : w("Full screen")} on={full} onClick={() => void (full ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})} />}
      </div>
      <div className="rg-now"><b>{slotOf(at)}</b><h2>{p.name || w("No name")}</h2><p>{s.patches.length > 1 && w("Next: {slot} {name}", { slot: slotOf(next), name: s.patches[next].name })}</p></div>
      <div className="rg-floor" role="group" aria-label={w("Pedals")}>{p.order.map((kind) => { const on = p.on.includes(kind); return <button key={kind} type="button" role="switch" aria-checked={on} style={{ "--h": pedalOf(kind).hue } as CSSProperties} onClick={() => board.press(kind)}><Pic name={kind} /><span>{w(pedalOf(kind).name)}</span></button>; })}</div>
      <div className="rg-bank" role="group" aria-label={w("Bank {n}", { n: from / BANK + 1 })}>
        <button type="button" className="rg-turn" aria-label={w("Previous bank")} onClick={() => board.bank(-1)}><span>−</span></button>
        {Array.from({ length: BANK }, (_, i) => { const q = s.patches[from + i]; return <button key={i} type="button" className="rg-slot" disabled={!q} aria-pressed={from + i === at} onClick={() => board.letter(i)}><b>{slotOf(from + i)}</b><span>{q?.name ?? w("Empty")}</span></button>; })}
        <button type="button" className="rg-turn" aria-label={w("Next bank")} onClick={() => board.bank(1)}><span>+</span></button>
      </div>
    </section>
  );
}
