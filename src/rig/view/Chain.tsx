import { useEffect, useRef, useState, type CSSProperties } from "react";
import { w } from "@/content/say";
import { Btn, Icon, Knob, Menu, Pick, Seg, usePhone, under, type Act } from "@/sideb/view/parts";
import { board, inGain, outText, REST, useBoard } from "../board";
import { KINDS, dialsOf, echoOf, pedalOf, type Kind } from "../kit";
import { slides, tieName, type Job } from "../midi";
import { Meter, Pic, useSort } from "./bits";

const what = (kind: Kind, v: readonly number[]) => { const d = pedalOf(kind).dials; return d[0].pick ? w(d[0].pick[v[0]]) : kind === "pitch" ? w("{n} steps", { n: d[0].show(v[0]) }) : ""; };
/** The pedals in the order the sound goes through them, from the guitar on the left to the speakers on the right. */
export function Chain() {
  const s = useBoard(), p = s.edit, row = useRef<HTMLDivElement>(null), [menu, setMenu] = useState<ReturnType<typeof under> | null>(null), sort = useSort("x", (a, b) => board.move(p.order[a], b)), left = KINDS.filter((k) => !p.order.includes(k));
  useEffect(() => { row.current?.querySelector("[data-sel]")?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [s.sel, p.id]);
  return (
    <section className="rg-chain" aria-label={w("Pedals")}>
      <div className="rg-end"><Meter of="in" /><Knob label={w("Input")} value={s.gain} rest={REST} mid={false} text={`${inGain(s.gain) > 0 ? "+" : ""}${inGain(s.gain).toFixed(0)} dB`.replace("-", "−")} onChange={(gain) => board.option({ gain })} /></div>
      <div className="rg-row" ref={row} data-lenis-prevent="">
        {p.order.map((kind, i) => { const q = pedalOf(kind), on = p.on.includes(kind), v = dialsOf(p, kind); return (
          <div key={kind} className="rg-pedal" data-sort="" data-on={on || undefined} data-sel={s.sel === kind || undefined} data-drag={sort.dragging === i || undefined} style={{ "--h": q.hue, ...sort.style(i) } as CSSProperties} onPointerDown={sort.start(i)} onClickCapture={sort.click}>
            <button type="button" className="rg-face" aria-pressed={s.sel === kind} onClick={() => board.set({ sel: kind })}><Pic name={kind} /><b>{w(q.name)}</b><small>{what(kind, v)}</small></button>
            <button type="button" className="rg-stomp" role="switch" aria-checked={on} aria-label={w("{pedal} on", { pedal: w(q.name) })} onClick={() => board.press(kind)}><i /></button>
          </div>); })}
        {!!left.length && <button type="button" className="rg-more" aria-haspopup="menu" onClick={(e) => setMenu(under(e.currentTarget))}><Icon name="add" /><span>{w("Add a pedal")}</span></button>}
      </div>
      <div className="rg-end"><Meter of="out" /><Knob label={w("Output")} value={s.master} rest={0.8} text={outText(s.master)} onChange={(master) => board.option({ master })} /></div>
      {menu && <Menu at={menu} label={w("Add a pedal")} acts={left.map((kind) => ({ name: w(pedalOf(kind).name), note: w(pedalOf(kind).about), run: () => board.add(kind) }))} close={() => setMenu(null)} />}
    </section>
  );
}

/** Everything one pedal can do. */
export function Pedal() {
  const s = useBoard(), p = s.edit, phone = usePhone(), kind = s.sel, [menu, setMenu] = useState<{ at: ReturnType<typeof under>; acts: Act[] } | null>(null), file = useRef<HTMLInputElement>(null);
  if (!kind || !p.order.includes(kind)) return <section className="rg-panel rg-none"><p>{p.order.length ? w("Pick a pedal above to change it.") : w("This patch has no pedals yet. Add one above.")}</p></section>;
  const q = pedalOf(kind), v = dialsOf(p, kind), on = p.on.includes(kind), i = p.order.indexOf(kind), tie = (j: Job) => s.ties.find((t) => t.job === j), timed = kind === "delay" && v[1] > 0;
  const teach = (): Act[] => [`on:${kind}` as Job, ...q.dials.flatMap((d, n) => (d.pick ? [] : [`${kind}:${n}` as Job]))].map((job, n) => { const t = tie(job); return { name: n ? w(q.dials[+job.split(":")[1]].name) : w("Switch on and off"), note: t ? tieName(t) : slides(job) ? w("Moves with an expression pedal") : w("A press of a switch"), apart: n === 1, run: () => board.learn(job) }; });
  const more = (): Act[] => [{ name: w("Move left"), off: !i, run: () => board.move(kind, i - 1) }, { name: w("Move right"), off: i === p.order.length - 1, run: () => board.move(kind, i + 1) }, { name: w("Take it out"), apart: true, run: () => board.take(kind) }];
  return (
    <section className="rg-panel" style={{ "--h": q.hue } as CSSProperties} data-off={!on || undefined} aria-label={w(q.name)}>
      <header><Pic name={kind} /><h2>{w(q.name)}</h2>{!phone && <p>{w(q.about)}</p>}
        <div><button type="button" className="rg-switch" role="switch" aria-checked={on} onClick={() => board.press(kind)}><i /><span>{on ? w("On") : w("Off")}</span></button>
          <button type="button" className="tb" data-tip={w("Control it with a foot pedal")} aria-label={w("Foot control")} aria-haspopup="menu" onClick={(e) => setMenu({ at: under(e.currentTarget), acts: teach() })}><Pic name="foot" />{!phone && <span>{w("Foot control")}</span>}</button>
          <Btn icon="more" label={w("More")} aria-haspopup="menu" onClick={(e) => setMenu({ at: under(e.currentTarget), acts: more() })} /></div></header>
      <div className="rg-set">
        {q.dials[0].pick && (phone && q.dials[0].pick.length > 3 ? <Pick className="rg-pick" label={w(q.dials[0].name)} value={v[0]} options={q.dials[0].pick.map((n, x) => [x, w(n)] as const)} onPick={(x) => board.turn(kind, 0, x)} /> : <Seg className="rg-types" label={w(q.dials[0].name)} value={v[0]} options={q.dials[0].pick.map((n, x) => [x, w(n)] as const)} onPick={(x) => board.turn(kind, 0, x)} />)}
        {kind === "delay" && <Pick className="rg-pick" label={w("Follows")} value={v[1]} options={q.dials[1].pick!.map((n, x) => [x, w(n)] as const)} onPick={(x) => board.turn(kind, 1, x)} />}
        {kind === "cab" && v[0] === 5 && <button type="button" className="btn-line rg-own" onClick={() => file.current?.click()}>{s.cab ? w("Loaded: {name}", { name: s.cab }) : w("Load a speaker file")}</button>}
      </div>
      {kind === "cab" && v[0] === 5 && !s.cab ? <p className="rg-say">{w("Speaker files, or IRs, are short WAV files that hold the sound of a real cabinet. Until you load one, the open 1x12 is heard.")}</p> : null}
      <div className="rg-dials">{q.dials.map((d, n) => { if (d.pick) return null; const moved = s.moved[`${kind}:${n}`], x = moved ?? v[n], late = timed && n === 2; return late
        ? <div key={n} className="kn rg-fixed"><span>{w(d.name)}</span><b>{Math.round(echoOf(v, board.bpm))}</b><output>{w("ms, by the tempo")}</output></div>
        : <Knob key={n} label={w(d.name)} value={x} rest={d.def} mid={d.mid} text={d.show(x)} lined={!!tie(`${kind}:${n}`)} onChange={(y) => board.turn(kind, n, y)} />; })}</div>
      <input ref={file} type="file" hidden accept="audio/wav,audio/x-wav,.wav,.aif,.aiff,.flac" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void board.speaker(f); }} />
      {menu && <Menu at={menu.at} label={w("Pedal")} acts={menu.acts} close={() => setMenu(null)} />}
    </section>
  );
}
