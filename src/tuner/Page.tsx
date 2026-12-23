import { useEffect, useRef } from "react";
import { w } from "@/content/say";
import { End, Mark, Switch } from "@/side/Top";
import { Btn, Pick, Tips, typing } from "@/sideb/view/parts";
import { ear, letter, useEar } from "./ear";
import { TOOLS } from "./tunings";

/** One string at a time: what it should be, how far off it is, and which way to turn. */
export default function Tuner() {
  const s = useEar(), tool = TOOLS[s.tool], notes = tool.tunings[s.set][1], { now } = s, all = notes.length > 0 && notes.every((_, i) => s.done[i]);
  useEffect(() => ear.arrive(), []);
  useEffect(() => { const down = (e: KeyboardEvent) => { const n = /^Digit([1-9])$/.exec(e.code); if (!n || typing() || e.ctrlKey || e.metaKey || e.altKey || e.repeat || document.querySelector("dialog[open], .pop")) return; const at = ear.notes[+n[1] - 1]; if (at !== undefined) void ear.play(at); }; addEventListener("keydown", down); return () => removeEventListener("keydown", down); }, []);
  const say = s.plays !== null ? w("Tune to this sound") : s.on !== "on" ? "" : !now ? (all ? w("Every string is in tune") : notes.length ? w("Play one string") : w("Play or sing one note")) : now.good ? w("In tune") : now.cents < 0 ? (notes.length ? w("{n} too low, tighten the string", { n: Math.min(999, -now.cents) }) : w("{n} too low", { n: -now.cents })) : notes.length ? w("{n} too high, loosen the string", { n: Math.min(999, now.cents) }) : w("{n} too high", { n: now.cents });
  // The string to play next waits in grey.
  const next = notes.find((_, i) => !s.done[i]) ?? notes[0] ?? 69;
  const shown = s.plays ?? now?.note ?? null;
  return (
    <div className="st tn">
      <header className="st-head sb-head"><div className="st-left"><Mark /><Switch here="tuner" /></div><div className="st-right"><End here="tuner" /></div></header>
      <main className="tn-main">
        <div className="tn-set">
          <Pick label={w("Instrument")} value={s.tool} options={TOOLS.map((t, i) => [i, w(t.name)] as const)} onPick={(i) => ear.pick(i)} />
          {tool.tunings.length > 1 && <Pick label={w("Tuning")} value={s.set} options={tool.tunings.map((t, i) => [i, w(t[0])] as const)} onPick={(i) => ear.pick(s.tool, i)} />}
          <div className="tn-a" role="group" aria-label={w("What A is tuned to")} data-tip={w("440 Hz is usual. Change it to match another instrument.")}><Btn icon="less" label={w("Lower")} disabled={s.a4 <= 415} onClick={() => ear.pitch(s.a4 - 1)} /><span>{w("A = {n} Hz", { n: s.a4 })}</span><Btn icon="add" label={w("Higher")} disabled={s.a4 >= 466} onClick={() => ear.pitch(s.a4 + 1)} /></div>
          {s.on === "on" && s.list.length > 1 && <Pick className="tn-in" label={w("Input")} value={s.id} options={s.list.map((d) => [d.id, d.name] as const)} onPick={(id) => void ear.open(id)} />}
        </div>
        <section className="tn-face" data-good={now?.good || undefined} data-play={s.plays !== null || undefined} aria-label={w("Tuner")}>
          <p className="rg-note" aria-live="polite">{shown !== null ? <>{letter(shown)[0]}<sup>{letter(shown)[1]}</sup><sub>{Math.floor(shown / 12) - 1}</sub></> : <span aria-hidden="true">{letter(next)}</span>}</p>
          <Scale lost={!now} />
          {s.on === "on" || s.plays !== null ? <p className="tn-say" role="status">{say}</p>
            : <div className="tn-ask">{s.wrong && <p role="alert">{s.wrong}</p>}<button type="button" className="btn" disabled={s.on === "asking"} onClick={() => void ear.open()}><span>{s.on === "asking" ? w("Allow it in the browser") : s.wrong ? w("Try again") : w("Turn on the microphone")}</span></button><p>{w("A sound card works too. Your sound is never recorded or sent.")}</p></div>}
        </section>
        {notes.length > 0 && <div className="tn-strings" role="group" aria-label={w("Press a string to hear it")}>{notes.map((n, i) => <button key={`${i}${n}`} type="button" data-now={now?.string === i || undefined} data-done={s.done[i] || undefined} data-plays={s.plays === n || undefined} data-tip={w("Hear it")} data-keys={String(i + 1)} aria-label={s.done[i] ? w("{note}, in tune. Hear it.", { note: letter(n) }) : w("Hear {note}", { note: letter(n) })} onClick={() => void ear.play(n)}><b>{letter(n)}</b><i style={{ height: `${Math.max(1, 6 - (6 * (n - 26)) / 50).toFixed(1)}px` }} /></button>)}</div>}
      </main>
      <Tips />
    </div>
  );
}
function Scale({ lost }: { lost: boolean }) {
  const hand = useRef<HTMLElement>(null);
  useEffect(() => { let raf = 0, at = 0; const f = () => { raf = requestAnimationFrame(f); at = ear.jump ? ear.needle : at + (ear.needle - at) * 0.22; ear.jump = false; hand.current?.style.setProperty("--c", at.toFixed(2)); }; f(); return () => cancelAnimationFrame(raf); }, []);
  return <div className="rg-scale" data-lost={lost || undefined} aria-hidden="true">{Array.from({ length: 21 }, (_, i) => <span key={i} data-mid={i === 10 || undefined} />)}<i ref={hand} /></div>;
}
