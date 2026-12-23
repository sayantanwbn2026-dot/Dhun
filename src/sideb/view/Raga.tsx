import { useEffect, useRef, useState } from "react";
import { layer } from "../model";
import { RAGAS, TAALS, climb, drone, ragaOf, theka, type Raga as R, type Taal } from "../raga";
import { studio, useStudio } from "../studio";
import { RootPick } from "./Bar";
import { Check, Icon, Seg, Sheet } from "./ui";
import { w } from "@/content/say";

/** The scales, the beat cycles and the drone of Indian music, each heard before it is chosen. */
export function Raga({ close }: { close: () => void }) {
  const s = useStudio(), { piece } = s, now = ragaOf(piece), [quick, setQuick] = useState(true), [heard, setHeard] = useState(""), [at, setAt] = useState(-1), timer = useRef(0);
  const stop = () => { studio.player.quiet(); clearTimeout(timer.current); setHeard(""); setAt(-1); };
  useEffect(() => () => { studio.player.quiet(); clearTimeout(timer.current); }, []);
  const hear = (id: string, long: number) => { setHeard(id); clearTimeout(timer.current); timer.current = window.setTimeout(() => { setHeard(""); setAt(-1); }, long * 1000 + 100); };
  const raga = (r: R) => { if (heard === r.id) return stop(); stop(); const x = climb(r, piece.root); hear(r.id, studio.player.hear(layer("tone", "harmonium", 0, [], { room: 0.25, vol: 0.7 }), x.notes, x.loop, 8)); };
  const taal = (t: Taal) => { if (heard === t.id) return stop(); stop(); const x = theka(t, quick); hear(t.id, studio.player.hear(layer("drums", "tabla", 0, [], { room: 0.12 }), x.notes, x.loop, 8)); };
  useEffect(() => { const t = TAALS.find((x) => x.id === heard); if (!t || s.playing) return; let i = 0; setAt(0); const beat = (60000 / piece.bpm) * (quick ? 0.5 : 1), id = window.setInterval(() => { i++; if (i >= t.beats) clearInterval(id); else setAt(i); }, beat); return () => clearInterval(id); }, [heard]);
  return (
    <Sheet title={w("Raga and taal")} close={close} wide>
      <div className="rg">
        <section>
          <div className="rg-top"><h3>{w("Raga")}</h3><RootPick /></div>
          <p>{w("Pick one and every tune, chord and key keeps to its notes. Sa is the home note.")}</p>
          <ul>{RAGAS.map((r) => { const on = now?.id === r.id; return <li key={r.id} data-on={on || undefined}><button type="button" className="rg-hear" aria-label={w("Hear {name}", { name: r.name })} data-on={heard === r.id || undefined} onClick={() => raga(r)}><Icon name={heard === r.id ? "stop" : "play"} /></button><button type="button" aria-pressed={on} onClick={() => studio.setKey({ root: piece.root, minor: r.minor, scale: r.scale })}><b>{r.name}</b><small>{w(r.time)}</small><span>{r.up.replace(/\./g, "")}</span></button></li>; })}</ul>
        </section>
        <section>
          <div className="rg-top"><h3>{w("Taal")}</h3><Seg label={w("How fast it goes")} value={quick ? "quick" : "slow"} options={[["slow", w("Slow")], ["quick", w("Quick")]] as const} onPick={(v) => { stop(); setQuick(v === "quick"); }} /></div>
          <p>{w("A cycle for the tabla. The bars of the piece change to fit it.")}</p>
          <ul>{TAALS.map((t) => { const words = t.words.split(" "); let i = 0; return <li key={t.id}><button type="button" className="rg-hear" aria-label={w("Hear {name}", { name: t.name })} data-on={heard === t.id || undefined} onClick={() => taal(t)}><Icon name={heard === t.id ? "stop" : "play"} /></button><button type="button" onClick={() => { stop(); studio.addTaal(t, quick); close(); }}><b>{t.name}</b><small>{w("{n} beats", { n: t.beats })}</small><span>{t.groups.map((n, g) => { const from = i; i += n; return <i key={g} data-wave={t.khali.includes(g) || undefined}>{words.slice(from, i).map((x, j) => <em key={j} data-on={(heard === t.id && from + j === at) || undefined}>{x}</em>)}</i>; })}</span></button></li>; })}</ul>
          <button type="button" className="btn-line rg-drone" onClick={() => { stop(); studio.addDrone(drone(piece)); close(); }}><Icon name="add" />{w("Add a tanpura under it")}</button>
          <Check on={s.sargam} set={(v) => studio.setSargam(v)} label={w("Show notes as Sa Re Ga")} note={w("On the piano roll and on the keys.")} />
        </section>
      </div>
    </Sheet>
  );
}
