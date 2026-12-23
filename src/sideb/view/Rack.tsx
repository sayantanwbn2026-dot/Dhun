import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { MOST_FX, type Effect } from "../model";
import { CHAINS, EFFECTS, EQ_BANDS, chosen, effect, effectOf, eqCut, eqFreq, eqGain, eqQ } from "../sound/fx";
import { studio, useStudio, type Strip } from "../studio";
import { Btn, Knob, Pick, Sheet, follow, gesture, useFrame } from "./ui";
import { k, w } from "@/content/say";

/*
  EFFECTS
  A chain, first to last, on one layer or on the whole piece. The list says what
  is in it and in which order. Beside it are the dials of the one that is picked.
*/
const name = (e: Pick<Effect, "kind">) => w(effectOf(e.kind)!.name);
export function Rack({ id }: { id: Strip }) {
  useStudio();
  const { fx } = studio.stripOf(id), [picked, setPicked] = useState<number | null>(null), [adding, setAdding] = useState(false), was = useRef({ id, n: fx.length });
  // A new effect opens on its own, because the next thing anyone does is turn it.
  useEffect(() => { if (was.current.id === id && fx.length > was.current.n) setPicked(fx[was.current.n].id); was.current = { id, n: fx.length }; }, [id, fx]);
  const e = fx.find((x) => x.id === picked) ?? fx[0];
  const add = (list: Effect[], title: string) => { setAdding(false); studio.addFx(id, list, title); };
  const sheet = adding && <Sheet title={w("Add an effect")} close={() => setAdding(false)} wide><h3>{w("Ready to use")}</h3><Chains add={add} />
    {[...new Set(EFFECTS.map((x) => x.group))].map((g) => <div key={g}><h3>{w(g)}</h3><ul className="fx-cards">{EFFECTS.filter((x) => x.group === g).map((x) => <li key={x.id}><button type="button" onClick={() => add([effect(x.id)], w(x.name))}><b>{w(x.name)}</b><small>{w(x.about)}</small></button></li>)}</ul></div>)}</Sheet>;
  if (!e) return <div className="fx-none" data-lenis-prevent=""><div className="ideas-top"><p>{id === null ? w("Nothing on the whole piece yet. Start with a ready one, or add a single effect.") : w("Nothing on this layer yet. Start with a ready one, or add a single effect.")}</p><button type="button" className="btn-line" aria-haspopup="dialog" onClick={() => setAdding(true)}>{w("Add one effect")}</button></div><Chains add={add} whole={id === null} />{sheet}</div>;
  return (
    <div className="fx">
      <div className="fx-list" data-lenis-prevent="">
        <ol>{fx.map((x, i) => <li key={x.id} data-on={x === e || undefined} data-off={!x.on || undefined}>
          <button type="button" className="fx-pow" role="switch" aria-checked={x.on} aria-label={w("{name} on", { name: name(x) })} data-tip={x.on ? w("Turn it off") : w("Turn it on")} onClick={() => studio.setFx(id, x.id, { on: !x.on })} />
          <button type="button" className="fx-name" aria-pressed={x === e} onClick={() => setPicked(x.id)}>{name(x)}</button>
          <Btn icon="up" label={w("Earlier in the chain")} disabled={!i} onClick={() => studio.moveFx(id, x.id, -1)} /><Btn icon="down" label={w("Later in the chain")} disabled={i === fx.length - 1} onClick={() => studio.moveFx(id, x.id, 1)} /></li>)}</ol>
        <Btn icon="add" label={w("Add an effect")} words={w("Add an effect")} disabled={fx.length >= MOST_FX} aria-haspopup="dialog" onClick={() => setAdding(true)} />
      </div>
      <One key={e.id} id={id} e={e} />
      {sheet}
    </div>
  );
}
const Chains = ({ add, whole }: { add: (list: Effect[], name: string) => void; whole?: boolean }) => <ul className="fx-cards">{[...CHAINS].sort((a, b) => (whole ? +(b.id === "finish") - +(a.id === "finish") : 0)).map((c) => <li key={c.id}><button type="button" onClick={() => add(c.make(), w(c.name))}><b>{w(c.name)}</b><small>{w(c.about)}</small></button></li>)}</ul>;

function One({ id, e }: { id: Strip; e: Effect }) {
  const def = effectOf(e.kind)!, put = (i: number, v: number, tag: string) => studio.setFx(id, e.id, { v: def.params.map((p, j) => (j === i ? v : e.v[j] ?? p.def)) }, tag || `turn${i}`);
  return (
    <div className="fx-one" data-off={!e.on || undefined} data-lenis-prevent="">
      <div className="snd-head"><h3>{name(e)}<small>{w(def.about)}</small></h3>{(e.kind === "comp" || e.kind === "limiter") && <Held id={e.id} layer={id} />}<Btn icon="plain" label={w("Every dial back as it came")} words={w("Reset")} onClick={() => studio.plainFx(id, e)} /><Btn icon="bin" label={w("Delete this effect")} words={w("Delete")} onClick={() => studio.dropFx(id, e.id)} /></div>
      {e.kind === "eq" && <Curve id={id} e={e} />}
      {e.kind === "eq" ? <div className="eq-bands">{BANDS.map(([title, list]) => <fieldset key={title}><legend>{w(title)}</legend><div>{list.map(([i, what]) => { const p = def.params[i], v = e.v[i] ?? p.def; return <Knob key={i} label={w(what)} value={v} rest={p.def} mid={what === "Level"} text={p.show(v)} lined={studio.lined(id, `fx:${e.id}:${i}`)} onChange={(x, tag) => put(i, x, tag)} />; })}</div></fieldset>)}</div>
      : <div className="dl-row">{def.params.map((p, i) => { const v = e.v[i] ?? p.def, n = p.pick?.length ?? 0; return p.pick ? <Pick key={i} className="dl-pick" label={w(p.name)} value={chosen(v, n)} options={p.pick.map((t, j) => [j, w(t)] as const)} onPick={(j) => put(i, j / (n - 1), "")} /> : <Knob key={i} label={w(p.name)} value={v} rest={p.def} mid={p.def === 0.5 && /level|width/i.test(p.name) && e.kind !== "comp"} text={p.show(v)} lined={studio.lined(id, `fx:${e.id}:${i}`)} onChange={(x, tag) => put(i, x, tag)} />; })}</div>}
    </div>
  );
}
/** The dials of the equaliser, band by band, with the numbers the handles have. */
const BANDS = [[k("Low cut"), [[0, k("Frequency")]]], [k("1, low"), [[1, k("Frequency")], [2, k("Level")]]], [k("2, low middle"), [[3, k("Frequency")], [4, k("Level")], [5, k("Width")]]], [k("3, high middle"), [[6, k("Frequency")], [7, k("Level")], [8, k("Width")]]], [k("4, high"), [[9, k("Frequency")], [10, k("Level")]]], [k("High cut"), [[11, k("Frequency")]]]] as const;
/** How far down a compressor is holding the sound right now. */
function Held({ id, layer }: { id: number; layer: Strip }) {
  const bar = useRef<HTMLElement>(null), text = useRef<HTMLSpanElement>(null);
  useFrame(() => { const d = Math.min(0, studio.player.held(id, layer)); if (bar.current) bar.current.style.scale = `${Math.min(1, -d / 24).toFixed(3)} 1`; if (text.current) { const t = `${d < -0.05 ? "−" : ""}${Math.abs(d).toFixed(1)} dB`; if (text.current.textContent !== t) text.current.textContent = t; } });
  return <p className="fx-held"><span>{w("Holding back")}</span><i><b ref={bar} /></i><span ref={text}>0.0 dB</span></p>;
}

/* ---------- the equaliser, drawn ---------- */
const LOW = 20, HIGH = 20000, xOf = (f: number) => Math.log(f / LOW) / Math.log(HIGH / LOW), TOP = 21;
let probe: OfflineAudioContext | null = null;
/** What the whole equaliser does at each pitch, asked of the filters themselves. */
function answer(v: readonly number[], n: number) {
  probe ??= new OfflineAudioContext(1, 1, 48000);
  const hz = Float32Array.from({ length: n }, (_, i) => LOW * (HIGH / LOW) ** (i / (n - 1))), mag = new Float32Array(n), ph = new Float32Array(n), sum = new Float64Array(n);
  const ask = (type: BiquadFilterType, f: number, gain = 0, q = 0.707) => { const b = probe!.createBiquadFilter(); b.type = type; b.frequency.value = f; b.gain.value = gain; b.Q.value = q; b.getFrequencyResponse(hz, mag, ph); for (let i = 0; i < n; i++) sum[i] += 20 * Math.log10(Math.max(1e-5, mag[i])); };
  if (v[0] > 0.001) ask("highpass", eqCut(v[0], 23000)); if (v[11] < 0.999) ask("lowpass", Math.min(23000, eqCut(v[11], 23000)));
  for (const b of EQ_BANDS) ask(b.type, eqFreq(v[b.f]), eqGain(v[b.g]), b.q > 0 ? eqQ(v[b.q]) : 1);
  return sum;
}
function Curve({ id, e }: { id: Strip; e: Effect }) {
  const box = useRef<HTMLDivElement>(null), [size, setSize] = useState<[number, number]>([600, 150]), v = effectOf("eq")!.params.map((p, i) => e.v[i] ?? p.def), now = useRef(v); now.current = v;
  useLayoutEffect(() => { const el = box.current!, f = () => setSize([el.clientWidth, el.clientHeight]); f(); const o = new ResizeObserver(f); o.observe(el); return () => o.disconnect(); }, []);
  const [W, H] = size, yOf = (db: number) => H / 2 - (Math.max(-TOP, Math.min(TOP, db)) / TOP) * (H / 2);
  const line = useMemo(() => { const n = 160, a = answer(v, n); return Array.from(a, (d, i) => `${i ? "L" : "M"}${((i / (n - 1)) * W).toFixed(1)} ${yOf(d).toFixed(1)}`).join(""); }, [v.join(), W, H]);
  // The setting that gives a pitch: the scale of the dial is the scale of the picture.
  const vOf = (x: number) => { const f = LOW * (HIGH / LOW) ** Math.max(0, Math.min(1, x / W)); let a = 0, b = 1; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (eqFreq(m) < f) a = m; else b = m; } return Math.round(a * 1000) / 1000; };
  const NAMES = [w("Low"), w("Low middle"), w("High middle"), w("High")];
  return (
    <div className="eq" ref={box}>
      <svg width={W} height={H} aria-hidden="true">{[50, 100, 200, 500, 1000, 2000, 5000, 10000].map((f) => <path key={f} className="eq-grid" d={`M${(xOf(f) * W).toFixed(1)} 0V${H}`} />)}{[-12, 0, 12].map((d) => <path key={d} className="eq-grid" data-mid={!d || undefined} d={`M0 ${yOf(d)}H${W}`} />)}<path className="eq-fill" d={`${line}L${W} ${H / 2}L0 ${H / 2}z`} /><path className="eq-line" d={line} /></svg>
      {[100, 1000, 10000].map((f) => <small key={f} style={{ left: `${xOf(f) * 100}%` }}>{f < 1000 ? f : `${f / 1000}k`}</small>)}
      {EQ_BANDS.map((b, i) => <button key={i} type="button" aria-label={w("{name} band. Arrow keys move it.", { name: NAMES[i] })} data-tip={NAMES[i]} style={{ left: xOf(eqFreq(v[b.f])) * W, top: yOf(eqGain(v[b.g])) } as CSSProperties}
        onPointerDown={(ev) => { if (ev.button) return; const tag = gesture(); follow(ev, box.current!, (x, y) => { const next = [...now.current]; next[b.f] = vOf(x); next[b.g] = Math.round(Math.max(0, Math.min(1, 0.5 + ((H / 2 - y) / (H / 2)) * (TOP / 36))) * 1000) / 1000; studio.setFx(id, e.id, { v: next }, tag); }); }}
        onDoubleClick={() => { const next = [...now.current]; next[b.g] = 0.5; studio.setFx(id, e.id, { v: next }); }}
        onKeyDown={(ev) => { const d = ({ ArrowUp: [b.g, 0.02], ArrowDown: [b.g, -0.02], ArrowRight: [b.f, 0.02], ArrowLeft: [b.f, -0.02] } as Record<string, [number, number]>)[ev.key]; if (!d) return; ev.preventDefault(); ev.stopPropagation(); const next = [...now.current]; next[d[0]] = Math.max(0, Math.min(1, next[d[0]] + d[1])); studio.setFx(id, e.id, { v: next }, "eq"); }}>{i + 1}</button>)}
    </div>
  );
}
