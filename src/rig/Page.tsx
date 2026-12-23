import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CONFIG, SHOP } from "@/config";
import { BuyLink } from "@/components/ui/BuyButton";
import { Name } from "@/components/ui/Name";
import { Corner } from "@/components/ui/SiteBar";
import { w } from "@/content/say";
import { Switch } from "@/sideb/view/Switch";
import { Btn, Icon, Knob, Sheet, Tips, typing, usePhone } from "@/sideb/view/parts";
import { board, useBoard } from "./board";
import { LEVEL, slotOf } from "./kit";
import { slides } from "./midi";
import { Tool } from "./view/bits";
import { Chain, Pedal } from "./view/Chain";
import { Patches } from "./view/Patches";
import { Setup, learning, type Side } from "./view/Setup";
import { Stage } from "./view/Stage";
import { Tuner } from "./view/Tuner";

/** The guitar processor: patches on the left, the pedals of one patch on the right, and a stage view for playing. */
export default function Guitar() {
  const s = useBoard(), phone = usePhone(), [setup, setSetup] = useState<Side | null>(null), [list, setList] = useState(false);
  useEffect(() => board.arrive(), []);
  useKeys();
  useEffect(() => { if (!s.undo) return; const t = setTimeout(() => board.set({ undo: null }), 9000); return () => clearTimeout(t); }, [s.undo]);
  return (
    <div className="st rig" data-stage={s.stage || undefined}>
      <header className="st-head rg-head">
        <div className="st-left"><Link className="bar-logo" to="/" search={(prev) => prev} aria-label={w("{brand}, front page", { brand: CONFIG.brand })}><Name /></Link><Switch here="guitar" /></div>
        <div className="st-right">{!phone && <Tempo />}{!phone && <><Tool pic="tuner" label={w("Tuner")} words={w("Tuner")} keys="T" on={s.tuner} onClick={() => board.tune()} /><Btn icon="hush" label={w("Mute")} words={w("Mute")} keys="M" on={s.quiet} onClick={() => board.hush()} /><Tool pic="foot" label={w("Setup")} words={w("Setup")} aria-haspopup="dialog" onClick={() => setSetup("sound")} /><button type="button" className="btn-line rg-stagego" data-tip={w("Big and simple, for playing live")} data-keys="S" onClick={() => board.set({ stage: true })}>{w("Stage view")}</button></>}
          <nav className="st-site" aria-label={w("Site")}><Corner /></nav></div>
      </header>
      {!phone && <Patches />}
      <main className="rg-main">
        <Top open={() => setList(true)} />
        <Chain />
        <Pedal />
      </main>
      {phone ? <nav className="rl rg-rail" aria-label={w("Parts of the processor")}><Power short /><Tool pic="tuner" label={w("Tuner")} words={w("Tuner")} on={s.tuner} onClick={() => board.tune()} /><Tool pic="foot" label={w("Setup")} words={w("Setup")} aria-haspopup="dialog" onClick={() => setSetup("sound")} /><Tool pic="stage" label={w("Stage view")} words={w("Stage")} onClick={() => board.set({ stage: true })} /></nav>
        : <footer className="st-foot rg-foot"><button type="button" onClick={() => setSetup("sound")}>{s.audio === "on" ? s.riff ? w("Playing the test riff") : w("Guitar on, about {n} ms", { n: s.late }) : w("No guitar connected")}</button><button type="button" onClick={() => setSetup("foot")}>{s.ports.length ? w("Foot control: {name}", { name: s.ports[0] }) + (s.foot ? `, ${s.foot}` : "") : w("No foot pedal")}</button><BuyLink plan={SHOP.defaultPlan} className="link">{w("Get Premium")}</BuyLink></footer>}
      {s.stage && <Stage />}
      {s.tuner && <Tuner />}
      <div className="st-note">
        {s.learn ? <p role="status"><span>{slides(s.learn) ? w("Move the expression pedal for: {job}", { job: learning(s.learn) }) : w("Step on the pedal for: {job}", { job: learning(s.learn) })}</span><button type="button" className="btn-line" onClick={() => board.learn(null)}>{w("Cancel")}</button></p>
          : s.wrong ? <p role="alert"><span>{s.wrong}</span><Btn icon="close" label={w("Close this message")} onClick={() => board.set({ wrong: "" })} /></p>
          : s.undo && <p role="status"><span>{w("{name} was deleted", { name: s.undo.patch.name })}</span><button type="button" className="btn-line" onClick={() => board.restore()}>{w("Undo")}</button></p>}
      </div>
      {setup && <Setup side={setup} close={() => setSetup(null)} />}
      {list && <Sheet title={w("This patch")} close={() => setList(false)}><Patches done={() => setList(false)} /></Sheet>}
      <Tips /><p className="sr-only" role="status">{s.say}</p>
    </div>
  );
}

/** Turns the guitar on and off. Without one, a riff plays through the patch instead. */
function Power({ short }: { short?: boolean }) {
  const s = useBoard(), live = s.audio === "on" && !s.riff;
  if (short) return <Tool pic="power" className="rg-power" label={live ? w("Turn the guitar off") : w("Connect guitar")} words={live ? w("On") : w("Connect")} on={live} disabled={s.audio === "asking"} onClick={() => (live ? board.stop() : void board.start(false))} />;
  return <>
    {!live && <Btn icon={s.riff ? "stop" : "play"} label={w("Hear this patch without a guitar")} words={w("Test riff")} on={s.riff && s.audio === "on"} disabled={s.audio === "asking" && !s.riff} onClick={() => (s.riff ? board.stop() : void board.start(true))} />}
    {live ? <Tool pic="power" label={w("Turn the guitar off")} words={w("Guitar on")} on onClick={() => board.stop()} /> : <button type="button" className="btn rg-connect" disabled={s.audio === "asking"} onClick={() => void board.start(false)}><span>{s.audio === "asking" && !s.riff ? w("Connecting") : w("Connect guitar")}</span></button>}
  </>;
}
/** Which patch this is, and what to do with its changes. */
function Top({ open }: { open: () => void }) {
  const s = useBoard(), phone = usePhone(), p = s.edit, dirty = board.changed, riff = s.riff && s.audio === "on";
  return (
    <div className="rg-top" data-dirty={dirty || undefined}>
      {phone ? <button type="button" className="rg-slotname" aria-haspopup="dialog" onClick={open}><b>{slotOf(board.at)}</b><span>{p.name || w("No name")}</span><Icon name="down" /></button>
        : <><b className="rg-big">{slotOf(board.at)}</b><Btn icon="back" className="rg-prev" label={w("Previous patch")} keys="←" onClick={() => board.step(-1)} /><Btn icon="back" className="rg-next" label={w("Next patch")} keys="→" onClick={() => board.step(1)} />
          <label className="rg-name"><input aria-label={w("Name of the patch")} data-tip={w("Press to rename")} value={p.name} maxLength={24} spellCheck={false} onChange={(e) => board.name(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} /></label>
          <Knob mini label={w("Patch level")} value={(p.level - LEVEL[0]) / (LEVEL[1] - LEVEL[0])} rest={-LEVEL[0] / (LEVEL[1] - LEVEL[0])} text={`${p.level > 0 ? "+" : ""}${p.level.toFixed(1)} dB`.replace("-", "−")} onChange={(v) => board.level(v)} /><span className="rg-lvl">{w("Level")}</span></>}
      <div className="rg-acts">
        {dirty && <Btn icon="undo" label={w("Back to how it was saved")} onClick={() => board.revert()} />}
        <Btn icon="copy" label={w("Save as a new patch")} words={phone ? undefined : w("Save as new")} onClick={() => board.copy()} />
        <Btn icon="save" label={w("Save this patch")} words={dirty ? w("Save") : w("Saved")} className="rg-save" disabled={!dirty} onClick={() => board.save()} />
        {phone ? <Btn icon={riff ? "stop" : "play"} label={w("Hear this patch without a guitar")} on={riff} onClick={() => (riff ? board.stop() : void board.start(true))} /> : <><i className="rg-gap" /><Power /></>}
      </div>
    </div>
  );
}
function Tempo() {
  const s = useBoard(), [text, setText] = useState<string | null>(null), done = () => { const v = parseInt(text ?? "", 10); if (v) board.tempo(v); setText(null); }, led = !!(s.follow && s.clock);
  return <div className="st-tempo" role="group" aria-label={w("Tempo")} data-tip={led ? w("The tempo comes from MIDI clock") : undefined}><label><input inputMode="numeric" aria-label={w("Beats per minute")} disabled={led} value={text ?? board.bpm} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 3))} onBlur={done} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} /><span>{w("BPM")}</span></label><button type="button" className="tb" data-tip={w("Tap the tempo")} data-keys={w("Space")} disabled={led} onPointerDown={() => board.tap()} onClick={(e) => { if (!e.detail) board.tap(); }}><span>{w("Tap")}</span></button></div>;
}

function useKeys() {
  useEffect(() => {
    let walks = false; const root = document.documentElement;
    const tab = (e: KeyboardEvent) => { if (e.key === "Tab") { walks = true; delete root.dataset.mouse; } }, point = () => { walks = false; root.dataset.mouse = ""; }, busy = () => typing() || !!document.querySelector("dialog[open], .pop");
    const down = (e: KeyboardEvent) => {
      if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || busy()) return; const at = document.activeElement?.getAttribute("role"), held = (at === "slider" || at === "radio") && !board.s.stage && walks, { key } = e;
      if (key === "Escape") { if (board.s.learn) board.learn(null); else if (board.s.tuner) board.tune(false); else if (board.s.stage) board.set({ stage: false }); return; }
      if (key === " ") { if (walks) return; e.preventDefault(); if (!e.repeat) board.tap(e.timeStamp); return; } if (e.repeat) return; let did = true;
      if (/^[1-4]$/.test(key)) board.letter(+key - 1); else if (key === "PageDown" || (!held && (key === "ArrowRight" || key === "ArrowDown"))) board.step(1); else if (key === "PageUp" || (!held && (key === "ArrowLeft" || key === "ArrowUp"))) board.step(-1); else if (key === "[") board.bank(-1); else if (key === "]") board.bank(1);
      else if (key.toLowerCase() === "t") board.tune(); else if (key.toLowerCase() === "m") board.hush(); else if (key.toLowerCase() === "s") board.set({ stage: !board.s.stage }); else did = false; if (did) e.preventDefault();
    };
    // Some browsers press a button when the space bar comes up again.
    const up = (e: KeyboardEvent) => { if (e.code === "Space" && !walks && !busy() && (e.target as Element).matches?.("button, a")) e.preventDefault(); };
    addEventListener("keydown", tab, true); addEventListener("pointerdown", point, true); addEventListener("keydown", down); addEventListener("keyup", up); return () => { removeEventListener("keydown", tab, true); removeEventListener("pointerdown", point, true); removeEventListener("keydown", down); removeEventListener("keyup", up); };
  }, []);
}
