import { useState } from "react";
import { k, w } from "@/content/say";
import { Check, Pick, Seg, Sheet, Slider } from "@/sideb/view/parts";
import { board, inGain, outText, REST, useBoard } from "../board";
import { pedalOf, type Kind } from "../kit";
import { JOBS, tieName, type Job } from "../midi";
import { AUTO, BOTH } from "../sound";
import { Meter } from "./bits";

export type Side = "sound" | "foot";
const KEYS = [["1  2  3  4", k("Patches A to D of the bank")], ["← →", k("Previous and next patch, also Page Up and Page Down")], ["[  ]", k("Previous and next bank")], [k("Space"), k("Tap the tempo")], ["T", k("Tuner")], ["M", k("Mute")], ["S", k("Stage view")]] as const;
export function Setup({ side, close }: { side: Side; close: () => void }) {
  const [on, setOn] = useState<Side>(side);
  return <Sheet title={w("Setup")} close={close} wide><Seg className="rg-tabs" label={w("Setup")} value={on} options={[["sound", w("Sound card")], ["foot", w("Foot control")]]} onPick={setOn} />{on === "sound" ? <Card /> : <Foot />}</Sheet>;
}

function Card() {
  const s = useBoard(), live = s.audio === "on" && !s.riff;
  return (
    <div className="rg-two">
      <section><h3>{w("Guitar in")}</h3>
        {live ? <>
          <Pick className="rg-line" label={w("Plugged into")} value={s.id} options={s.list.map((d) => [d.id, d.name] as const)} onPick={(id) => board.option({ id, pick: AUTO })} />
          {s.many > 1 && <Pick className="rg-line" label={w("Socket")} value={s.pick} options={[[AUTO, w("The one that is played")], ...Array.from({ length: s.many }, (_, i) => [i, w("Input {n}", { n: i + 1 })] as const), [BOTH, w("Inputs 1 and 2 together")]]} onPick={(pick) => board.option({ pick })} />}
        </> : <div className="rg-ask"><button type="button" className="btn" disabled={s.audio === "asking"} onClick={() => void board.start(false)}><span>{w("Connect guitar")}</span></button><p>{w("Plug the guitar into a sound card, and the sound card into this computer. The browser asks for the microphone, which means any input.")}</p></div>}
        <Slider label={w("Input level")} value={s.gain} text={`${inGain(s.gain) > 0 ? "+" : ""}${inGain(s.gain).toFixed(0)} dB`.replace("-", "−")} rest={REST} onChange={(gain) => board.option({ gain })} /><div className="rg-bar"><Meter of="in" /></div>
        <p className="rg-say">{w("Play as hard as you ever will. The bar should come near the end and never turn red.")}</p>
      </section>
      <section><h3>{w("Sound out")}</h3>
        {live && board.sound.canRoute && s.outs.length > 1 && <Pick className="rg-line" label={w("Comes out of")} value={s.out || s.outs[0].id} options={s.outs.map((d) => [d.id, d.name] as const)} onPick={(out) => board.option({ out })} />}
        <Slider label={w("Output level")} value={s.master} text={outText(s.master)} rest={0.8} onChange={(master) => board.option({ master })} /><div className="rg-bar"><Meter of="out" /></div>
        <h3>{w("Delay from string to ear")}</h3><Seg className="rg-wide" label={w("Delay from string to ear")} value={s.quick} options={[[0, w("Shortest")], [1, w("Balanced")], [2, w("Safest")]]} onPick={(quick) => board.option({ quick })} />
        <p className="rg-say">{live ? w("About {n} ms now, as the browser reports it. Under 12 ms feels immediate. If you hear crackles, pick a safer one.", { n: s.late }) : w("Shortest feels best. If you hear crackles, pick a safer one.")} {w("Bluetooth headphones are always late, so use a cable.")}</p>
      </section>
    </div>
  );
}

function Foot() {
  const s = useBoard(), extra = s.ties.filter((t) => !JOBS.some(([j]) => j === t.job)), row = (job: Job, name: string) => { const t = s.ties.find((q) => q.job === job), on = s.learn === job; return <li key={job}><span>{name}</span>{t && !on && <><small>{tieName(t)}</small><button type="button" className="rg-x" aria-label={w("Forget {name}", { name })} onClick={() => board.forget(job)}>×</button></>}<button type="button" className="btn-line" data-on={on || undefined} onClick={() => board.learn(on ? null : job)}>{on ? w("Step on it now") : t ? w("Change") : w("Learn")}</button></li>; };
  return (
    <div className="rg-two">
      <section><h3>{w("MIDI pedals")}</h3>
        {s.midi === "on" ? <><p className="rg-state" data-on={!!s.ports.length || undefined}>{s.ports.length ? s.ports.join(", ") : w("No pedal found. Plug it in by USB, or through a MIDI cable, and it shows here.")}</p>{!!s.ports.length && <p className="rg-say">{s.foot ? w("Last heard: {what}", { what: s.foot }) : w("Step on any pedal to test it.")}</p>}</>
          : s.midi === "none" ? <p className="rg-say">{w("This browser has no MIDI. Use Chrome or Edge on a computer. The keys on the right work everywhere.")}</p>
          : <div className="rg-ask"><button type="button" className="btn" disabled={s.midi === "asking"} onClick={() => void board.plug()}><span>{w("Connect MIDI pedals")}</span></button><p>{w("Any MIDI foot controller works, by USB or through a MIDI cable.")}</p></div>}
        <Pick className="rg-line" label={w("Channel")} value={s.ch} options={[[0, w("Any")], ...Array.from({ length: 16 }, (_, i) => [i + 1, String(i + 1)] as const)]} onPick={(ch) => board.option({ ch })} />
        <Check on={s.numbers} set={(numbers) => board.option({ numbers })} label={w("Patch numbers change the patch")} note={w("Number 1 on the pedal is 1A here, number 2 is 1B, and so on.")} />
        <Check on={s.follow} set={(follow) => board.option({ follow })} label={w("Follow the band's tempo")} note={s.clock ? w("Following {n} BPM now.", { n: s.clock }) : w("When MIDI clock comes in, echoes keep to it.")} />
        <h3>{w("Keys of this computer")}</h3><dl className="rg-keys">{KEYS.map(([a, b]) => <div key={a}><dt>{w(a)}</dt><dd>{w(b)}</dd></div>)}</dl><p className="rg-say">{w("Pedals that turn pages of sheet music send the same keys, so they work too.")}</p>
      </section>
      <section><h3>{w("What each pedal does")}</h3><ul className="rg-jobs">{JOBS.map(([j, n]) => row(j, w(n)))}{extra.map((t) => row(t.job, board.jobName(t.job)))}</ul><p className="rg-say">{w("Press Learn, then step on the pedal once and let go. To move a dial or switch one pedal of a patch, use Foot control on that pedal.")}</p></section>
    </div>
  );
}
export const learning = (job: Job) => { const own = JOBS.find(([j]) => j === job); return own ? w(own[1]) : board.jobName(job) || w(pedalOf(job.split(":")[1] as Kind)?.name ?? ""); };
