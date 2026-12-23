import { useEffect, useRef, useState } from "react";
import { stems } from "../bounce";
import { measure, review, type Finding } from "../check";
import { nameOf, studio, useStudio } from "../studio";
import { Btn, Icon, hue } from "./ui";
import { w } from "@/content/say";

const about = (f: Finding, name: string, other: string): [string, string, string] => ({
  hot: [w("Everything together is too loud"), w("The master is holding it down, and that makes it sound flat."), w("Turn every track down {n} dB", { n: f.by?.toFixed(0) ?? "" })],
  quiet: [w("The whole piece is quiet"), w("Next to other songs it will sound far away."), w("Turn every track up {n} dB", { n: f.by?.toFixed(0) ?? "" })],
  loud: [w("{name} covers the others", { name }), w("It is much louder than the rest."), w("Turn it down {n} dB", { n: f.by?.toFixed(0) ?? "" })],
  buried: [w("{name} is hard to hear", { name }), w("It is much quieter than the rest."), w("Turn it up {n} dB", { n: f.by?.toFixed(0) ?? "" })],
  low: [w("{name} gets in the way of {other}", { name, other }), w("Both have low notes at the same time, and that sounds muddy."), w("Take the lows out of {name}", { name })],
  wet: [w("{name} has a lot of reverb", { name }), w("Low notes blur together in a big room."), w("Make it nearly dry")],
  middle: [w("Everything sits in the middle"), w("Tracks are easier to tell apart when some are to the left and some to the right."), w("Spread them out")],
})[f.id] as [string, string, string];

/** Plays every track where nobody hears it, says what stands out, and fixes it in one press. */
export function Check() {
  const s = useStudio(), [list, setList] = useState<{ f: Finding; done: boolean }[] | null>(null), [part, setPart] = useState(0), [wrong, setWrong] = useState(false), turn = useRef(0);
  const go = async () => {
    const me = ++turn.current, p = studio.s.piece, sr = 22050; setList(null); setWrong(false); setPart(0);
    try {
      const all = await stems(p, sr, (v) => { if (me === turn.current) setPart(v); }); if (me !== turn.current) return; let peak = 0; const n = Math.max(0, ...all.map((x) => x.sheet.l.length)), l = new Float32Array(n), r = new Float32Array(n);
      for (const { sheet } of all) for (let i = 0; i < sheet.l.length; i++) { l[i] += sheet.l[i]; r[i] += sheet.r[i]; } for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
      setList(review(p, all.map((x) => measure(x.layer.id, x.sheet.l, x.sheet.r, sr)), peak).map((f) => ({ f, done: false })));
    } catch { if (me === turn.current) { setWrong(true); setList([]); } }
  };
  useEffect(() => { void go(); return () => { turn.current++; }; }, []);
  const fix = (all: Finding[]) => { studio.edit((p) => all.reduce((q, f) => f.fix(q), p), "", { say: w(all.length > 1 ? "All of them fixed. Undo brings it back." : "Fixed. Undo brings it back.") }); setList((x) => x!.map((q) => (all.includes(q.f) ? { ...q, done: true } : q))); };
  const name = (id?: number) => { const l = s.piece.layers.find((x) => x.id === id); return l ? nameOf(l) : ""; }, open = list?.filter((x) => !x.done && (!x.f.track || name(x.f.track))) ?? [];
  return (
    <aside className="ck" aria-label={w("Mix check")} data-lenis-prevent="">
      <div className="ck-top"><b>{w("Mix check")}</b>{list && <Btn icon="loop" label={w("Check again")} onClick={() => void go()} />}<Btn icon="close" label={w("Close the mix check")} onClick={() => studio.set({ checking: false })} /></div>
      <div role="status">{!list ? <p className="ck-wait">{w("Listening to every track")}<i><i style={{ scale: `${part} 1` }} /></i></p> : wrong ? <p>{w("The check could not finish on this device. Close other tabs and try again.")}</p> : !list.length ? <p className="ck-fine"><Icon name="tick" />{s.piece.layers.some((l) => l.parts.length) ? w("Nothing to fix. The tracks sit well together.") : w("There is nothing to listen to yet.")}</p> : !open.length ? <p className="ck-fine"><Icon name="tick" />{w("All done. Check again to hear how it sits now.")}</p> : null}</div>
      {open.length > 1 && <button type="button" className="btn ck-all" onClick={() => fix(open.map((x) => x.f))}>{w("Fix all {n}", { n: open.length })}</button>}
      <ul>{list?.map(({ f, done }, i) => { const l = s.piece.layers.find((x) => x.id === f.track); if (f.track && !l) return null; const [what, why, how] = about(f, name(f.track), name(f.other)); return <li key={i} data-done={done || undefined} style={l ? hue(l) : undefined}><b>{what}</b>{!done && <><p>{why}</p><button type="button" onClick={() => fix([f])}>{how}</button></>}{done && <Icon name="tick" />}</li>; })}</ul>
    </aside>
  );
}
