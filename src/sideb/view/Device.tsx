import { useEffect, useRef, useState } from "react";
import { MOST_FX, REST } from "../model";
import { nameOf, studio, useStudio, type Strip } from "../studio";
import { One, Shelf, fxName } from "./Rack";
import { Maker, Place } from "./Sound";
import { Icon, Slider, iconOf, pct } from "./ui";
import { w } from "@/content/say";

/*
  THE PATH OF THE SOUND
  What makes it, then every effect in the order they work, then how it sits in
  the piece. Press a stop on the path and its dials open under it. The whole
  piece has the same path, without an instrument at the start.
*/
export function Device({ id }: { id: Strip }) {
  const s = useStudio(), l = id === null ? null : s.piece.layers.find((x) => x.id === id) ?? null, { fx } = studio.stripOf(id), [adding, setAdding] = useState(false), row = useRef<HTMLDivElement>(null);
  const deep = !l || s.tab === "fx", e = deep ? fx.find((x) => x.id === s.fx) ?? fx[0] : undefined, shelf = deep && (adding || !e), show = (fx: number) => { setAdding(false); studio.set({ fx, ...(l && { tab: "fx" }) }); };
  // Once something is added its dials open, because the next thing anyone does is turn them.
  useEffect(() => setAdding(false), [id, s.fx, fx.length]);
  useEffect(() => { const b = row.current!, el = b.querySelector<HTMLElement>("[data-on]"); if (el && b.scrollWidth > b.clientWidth) b.scrollLeft = el.offsetLeft - (b.clientWidth - el.offsetWidth) / 2; }, [e?.id, shelf, deep]);
  // Another stop on the path starts at its top, also when the list it came from was scrolled.
  useEffect(() => { for (let el: HTMLElement | null = row.current!.nextElementSibling as HTMLElement; el && !el.matches(".st"); el = el.parentElement) if (el.scrollTop) el.scrollTop = 0; }, [e?.id, shelf, deep]);
  return (
    <div className="snd" data-kind={l?.kind ?? "master"}>
      <div className="path" ref={row} role="group" aria-label={w("The path of the sound")} data-lenis-prevent="">
        {l ? <button type="button" className="path-in" data-on={!deep || undefined} aria-pressed={!deep} onClick={() => { setAdding(false); studio.set({ tab: "sound" }); }}><Icon name={iconOf(l)} /><span>{l.kind === "drums" ? w("Drums") : l.kind === "song" ? w("Recording") : nameOf({ ...l, name: undefined })}</span></button>
          : <span className="path-in">{w("All tracks")}</span>}
        {fx.map((x) => <span key={x.id} className="path-fx" data-on={(x === e && !shelf) || undefined} data-off={!x.on || undefined}>
          <button type="button" className="fx-pow" role="switch" aria-checked={x.on} aria-label={w("{name} on", { name: fxName(x) })} data-tip={x.on ? w("Turn it off") : w("Turn it on")} onClick={() => studio.setFx(id, x.id, { on: !x.on })} />
          <button type="button" className="fx-name" aria-pressed={x === e && !shelf} onClick={() => show(x.id)}>{fxName(x)}</button></span>)}
        {fx.length < MOST_FX && <button type="button" className="path-add" data-on={shelf || undefined} aria-pressed={shelf} onClick={() => { setAdding(true); if (l) studio.set({ tab: "fx" }); }}><Icon name="add" /><span>{w("Effect")}</span></button>}
      </div>
      <div className="snd-main">{shelf ? <Shelf id={id} empty={!fx.length} /> : e ? <One key={e.id} id={id} e={e} /> : l && <Maker key={l.id} l={l} />}</div>
      <aside className="snd-mix" aria-label={w("In the mix")} data-lenis-prevent="">{l ? <Place l={l} /> : <Slider label={w("Volume of the whole piece")} value={(s.piece.master ?? REST).vol} text={pct((s.piece.master ?? REST).vol)} rest={0.75} onChange={(vol) => studio.setMaster({ vol })} />}</aside>
    </div>
  );
}
