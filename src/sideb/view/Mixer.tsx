import { useRef, type CSSProperties } from "react";
import { REST, heard, type Layer } from "../model";
import { decibels } from "../sound/desk";
import { effectOf } from "../sound/fx";
import { nameOf, studio, useStudio, type Mix } from "../studio";
import { Tabs } from "./Editor";
import { Lines } from "./Lines";
import { Rack } from "./Rack";
import { sideText } from "./Sound";
import { Btn, Fader, Knob, hue, pct, useFrame, usePhone } from "./ui";
import { w } from "@/content/say";

/* Every level side by side, and what sits on the whole piece. */
const dB = (v: number) => { const d = decibels(v); return d === -Infinity ? "−∞" : `${d > 0.05 ? "+" : d < -0.05 ? "−" : ""}${Math.abs(d).toFixed(1)}`; };
export function Mixer() {
  const s = useStudio(), phone = usePhone(), mix = s.mix && s.mix !== "tape" ? s.mix : "levels", { piece } = s, on = heard(piece), m = piece.master ?? REST;
  return (
    <section className="ed mx" aria-label={w("Mixer")}>
      <div className="ed-top"><h2>{phone && <Btn icon="back" label={w("Back to all layers")} onClick={() => studio.close()} />}<span>{w("Mixer")}</span></h2>
        <Tabs<Exclude<Mix, "tape">> list={[["levels", w("Levels")], ["fx", w("Master effects")], ["lines", w("Master automation")]]} now={mix} pick={(t) => studio.set({ mix: t })} />
        {!phone && <Btn icon="close" label={w("Close the mixer")} className="ed-close" onClick={() => studio.mixer()} />}</div>
      <div className="ed-body" id="ed-body" role="tabpanel" aria-labelledby={`tab-${mix}`}>
        {mix === "fx" ? <Rack id={null} /> : mix === "lines" ? <Lines id={null} /> : <div className="mx-all" data-lenis-prevent="">
          {piece.layers.map((l) => <One key={l.id} l={l} off={!on(l)} />)}
          <div className="mx-one mx-master"><b>{w("Master")}</b><Slots id={null} open={() => studio.set({ mix: "fx" })} /><div className="mx-sends" /><div className="mx-pan" /><div className="mx-run"><Scale /><Fader label={w("Volume of the whole piece")} value={m.vol} rest={0.75} text={dB(m.vol)} onChange={(vol) => studio.setMaster({ vol })} /><Meter /></div><output>{dB(m.vol)}</output><div className="tl-ms" /></div>
        </div>}
      </div>
    </section>
  );
}
/** The first effects of a chain, by name. Press to open it. */
function Slots({ id, open }: { id: number | null; open: () => void }) {
  const { fx } = studio.stripOf(id);
  return <button type="button" className="mx-fx" aria-label={fx.length ? w("Effects, {n}", { n: fx.length }) : w("Effects")} data-tip={fx.length ? fx.map((e) => w(effectOf(e.kind)!.name)).join(", ") : w("Add an effect")} onClick={open}>{fx.slice(0, 2).map((e) => <span key={e.id} data-off={!e.on || undefined}>{w(effectOf(e.kind)!.name)}</span>)}{fx.length < 2 && <span data-empty="">+</span>}{fx.length > 2 && <em>+{fx.length - 2}</em>}</button>;
}
/** The numbers beside the fader, where the fader has them. */
const MARKS = [6, 0, -6, -12, -24, -48].map((d) => { let a = 0, b = 1; for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if (decibels(m) < d) a = m; else b = m; } return [d, a] as const; });
const Scale = () => <span className="mx-scale" aria-hidden="true">{MARKS.map(([d, v]) => <i key={d} style={{ "--p": v } as CSSProperties}>{Math.abs(d)}</i>)}</span>;
function One({ l, off }: { l: Layer; off: boolean }) {
  const name = nameOf(l), on = useStudio().layer === l.id;
  return (
    <div className="mx-one" style={hue(l)} data-off={off || undefined} data-on={on || undefined} role="group" aria-label={name}>
      <button type="button" className="mx-name" data-tip={w("Open {name}", { name })} onClick={() => studio.pick(l.id)}>{name}</button>
      <Slots id={l.id} open={() => studio.pick(l.id, undefined, "fx")} />
      <div className="mx-sends"><Knob mini label={w("Room")} value={l.room} rest={0} text={pct(l.room)} lined={studio.lined(l.id, "room")} onChange={(room) => studio.setLayer(l.id, { room }, "room")} /><Knob mini label={w("Echo")} value={l.echo} rest={0} text={pct(l.echo)} lined={studio.lined(l.id, "echo")} onChange={(echo) => studio.setLayer(l.id, { echo }, "echo")} /></div>
      <div className="mx-pan"><Knob mini label={w("Left and right")} mid value={(l.pan + 1) / 2} rest={0.5} text={l.pan ? sideText(l.pan) : w("Middle")} lined={studio.lined(l.id, "pan")} onChange={(v) => { const x = v * 2 - 1; studio.setLayer(l.id, { pan: Math.abs(x) < 0.03 ? 0 : x }, "pan"); }} /></div>
      <div className="mx-run"><Scale /><Fader label={w("Volume of {name}", { name })} value={l.vol} rest={0.75} text={dB(l.vol)} onChange={(vol, tag) => studio.setLayer(l.id, { vol }, tag || "vol")} /><Meter id={l.id} /></div>
      <output>{dB(l.vol)}</output>
      <div className="tl-ms"><button type="button" aria-pressed={l.mute} aria-label={w("Mute {name}", { name })} data-tip={w("Mute")} onClick={() => studio.setLayer(l.id, { mute: !l.mute })}>M</button><button type="button" aria-pressed={l.solo} data-solo="" aria-label={w("Play only {name}", { name })} data-tip={w("Solo: hear only this")} onClick={() => studio.setLayer(l.id, { solo: !l.solo })}>S</button></div>
    </div>
  );
}
/** Rises at once and falls slowly, as meters do. */
function Meter({ id }: { id?: number }) {
  const bar = useRef<HTMLElement>(null), top = useRef<HTMLElement>(null), v = useRef(0), peak = useRef(0);
  useFrame(() => { const now = studio.player.level(id); v.current = Math.max(now, v.current * 0.9); peak.current = Math.max(now, peak.current * 0.985); if (bar.current) bar.current.style.clipPath = `inset(${(100 - Math.min(1, v.current ** 0.6) * 100).toFixed(1)}% 0 0)`; if (top.current) top.current.style.bottom = `${Math.min(1, peak.current ** 0.6) * 100}%`; });
  return <span className="mx-meter" aria-hidden="true"><i ref={bar} /><b ref={top} /></span>;
}
