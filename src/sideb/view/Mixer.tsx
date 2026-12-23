import { useRef } from "react";
import { REST, heard, type Layer } from "../model";
import { decibels } from "../sound/desk";
import { nameOf, studio, useStudio, type Mix } from "../studio";
import { Tabs } from "./Editor";
import { Lines } from "./Lines";
import { Rack } from "./Rack";
import { sideText } from "./Sound";
import { Btn, Fader, Knob, hue, useFrame, usePhone } from "./ui";
import { w } from "@/content/say";

/* Every level side by side, and what sits on the whole piece. */
const dB = (v: number) => { const d = decibels(v); return d === -Infinity ? "−∞ dB" : `${d > 0.05 ? "+" : d < -0.05 ? "−" : ""}${Math.abs(d).toFixed(1)} dB`; };
export function Mixer() {
  const s = useStudio(), phone = usePhone(), mix = s.mix ?? "levels", { piece } = s, on = heard(piece), m = piece.master ?? REST;
  return (
    <section className="ed mx" aria-label={w("Mixer")}>
      <div className="ed-top"><h2>{phone && <Btn icon="back" label={w("Back to all layers")} onClick={() => studio.close()} />}<span>{w("Mixer")}</span></h2>
        <Tabs<Mix> list={[["levels", w("Levels")], ["fx", w("Master effects")], ["lines", w("Master automation")]]} now={mix} pick={(t) => studio.set({ mix: t })} />
        {!phone && <Btn icon="close" label={w("Close the mixer")} className="ed-close" onClick={() => studio.mixer()} />}</div>
      <div className="ed-body" id="ed-body" role="tabpanel" aria-labelledby={`tab-${mix}`}>
        {mix === "fx" ? <Rack id={null} /> : mix === "lines" ? <Lines id={null} /> : <div className="mx-all" data-lenis-prevent="">
          {piece.layers.map((l) => <One key={l.id} l={l} off={!on(l)} />)}
          <div className="mx-one mx-master"><b>{w("Master")}</b><div className="mx-pan" /><div className="mx-run"><Fader label={w("Volume of the whole piece")} value={m.vol} rest={0.75} text={dB(m.vol)} onChange={(vol) => studio.setMaster({ vol })} /><Meter /></div><output>{dB(m.vol)}</output><div className="tl-ms" /><button type="button" className="mx-fx" onClick={() => studio.set({ mix: "fx" })}>{m.fx.length ? w("Effects, {n}", { n: m.fx.length }) : w("Effects")}</button></div>
        </div>}
      </div>
    </section>
  );
}
function One({ l, off }: { l: Layer; off: boolean }) {
  const name = nameOf(l), n = l.fx?.length ?? 0;
  return (
    <div className="mx-one" style={hue(l)} data-off={off || undefined} role="group" aria-label={name}>
      <button type="button" className="mx-name" title={w("Open {name}", { name })} onClick={() => studio.pick(l.id)}>{name}</button>
      <div className="mx-pan"><Knob label={w("Left and right")} mid value={(l.pan + 1) / 2} rest={0.5} text={l.pan ? sideText(l.pan) : w("Middle")} lined={studio.lined(l.id, "pan")} onChange={(v) => { const x = v * 2 - 1; studio.setLayer(l.id, { pan: Math.abs(x) < 0.03 ? 0 : x }, "pan"); }} /></div>
      <div className="mx-run"><Fader label={w("Volume of {name}", { name })} value={l.vol} rest={0.75} text={dB(l.vol)} onChange={(vol, tag) => studio.setLayer(l.id, { vol }, tag || "vol")} /><Meter id={l.id} /></div>
      <output>{dB(l.vol)}</output>
      <div className="tl-ms"><button type="button" aria-pressed={l.mute} aria-label={w("Mute {name}", { name })} title={w("Mute")} onClick={() => studio.setLayer(l.id, { mute: !l.mute })}>M</button><button type="button" aria-pressed={l.solo} data-solo="" aria-label={w("Play only {name}", { name })} title={w("Solo: hear only this")} onClick={() => studio.setLayer(l.id, { solo: !l.solo })}>S</button></div>
      <button type="button" className="mx-fx" onClick={() => studio.pick(l.id, undefined, "fx")}>{n ? w("Effects, {n}", { n }) : w("Effects")}</button>
    </div>
  );
}
/** Rises at once and falls slowly, as meters do. */
function Meter({ id }: { id?: number }) {
  const bar = useRef<HTMLElement>(null), top = useRef<HTMLElement>(null), v = useRef(0), peak = useRef(0);
  useFrame(() => { const now = studio.player.level(id); v.current = Math.max(now, v.current * 0.9); peak.current = Math.max(now, peak.current * 0.985); if (bar.current) bar.current.style.clipPath = `inset(${(100 - Math.min(1, v.current ** 0.6) * 100).toFixed(1)}% 0 0)`; if (top.current) top.current.style.bottom = `${Math.min(1, peak.current ** 0.6) * 100}%`; });
  return <span className="mx-meter" aria-hidden="true"><i ref={bar} /><b ref={top} /></span>;
}
