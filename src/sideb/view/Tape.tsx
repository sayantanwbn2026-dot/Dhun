import { useEffect, useRef, useState } from "react";
import { barOf, clock, keyName } from "../model";
import { useInput, type Socket } from "../input";
import { nameOf, studio, useStudio } from "../studio";
import { Btn, Check, Icon, Pick, Seg, useFrame, usePhone } from "./ui";
import { w } from "@/content/say";

/*
  RECORDING SOUND
  One picture of what comes in, one button, and the few things that decide how
  it sounds. Whatever is recorded lands in the layers above, on its own bar.
*/
export function Tape() {
  const s = useStudio(), phone = usePhone(), { input } = studio, i = useInput(input);
  useEffect(() => {
    let here = true; if (input.s.on === "off") void input.ready().then((ok) => { if (ok && here && input.s.on === "off") void input.open(); });
    return () => { here = false; if (!studio.taping) input.leave(); };
  }, [input]);
  const off = i.on === "off" || (i.on === "asking" && !i.list.length);
  return (
    <section className="ed tp" aria-label={w("Record")}>
      {phone && <div className="ed-top"><h2><Btn icon="back" label={w("Back to all tracks")} onClick={() => studio.close()} /><Icon name="mic" /><span>{w("Record")}</span></h2></div>}
      <div className="ed-body" id="ed-body">
        {off ? <div className="ed-empty tp-off"><p role={i.wrong ? "alert" : undefined}>{i.wrong || w("Sing, or play a guitar or anything else that plugs into a sound card or a microphone. Your browser will ask to use the microphone, and that includes sound cards. Nothing leaves your device.")}</p><button type="button" className="btn" disabled={i.on === "asking" || s.status === "none"} onClick={() => void input.open()}>{i.on === "asking" ? w("Waiting for your answer") : i.wrong ? w("Try again") : w("Turn on the input")}</button></div>
          : <div className="tp-in" data-lenis-prevent=""><Run /><Setup /></div>}
      </div>
    </section>
  );
}

function Run() {
  const s = useStudio(), { input } = studio, i = useInput(input), rec = s.rec !== "off", B = barOf(s.piece), loop = studio.loopRange(), took = s.took && s.piece.layers.find((l) => l.id === s.took!.id), [level, setLevel] = useState(input.level), time = useRef<HTMLSpanElement>(null);
  useFrame(() => { if (input.level !== level) setLevel(input.level); if (time.current && studio.player.ctx) { const t = clock(Math.max(0, studio.player.ctx.currentTime - studio.player.behind - studio.player.began)); if (time.current.textContent !== t) time.current.textContent = t; } });
  const make = s.make, say = i.measuring ? w("Listening for the clicks") : s.rec === "count" ? w("Get ready") : level === "none" ? make === "tune" ? w("Nothing yet. Hum something.") : make === "beat" ? w("Nothing yet. Say boom, ka, ts.") : w("Nothing yet. Sing or play something.") : level === "low" ? w("Quiet. Turn the input up.") : level === "high" ? w("Too loud. Turn the input down.") : w("Good level");
  const from = Math.floor(studio.player.spot / B) + 1, bars = loop && [Math.floor(loop[0] / B) + 1, Math.ceil(loop[1] / B)];
  return (
    <div className="tp-run">
      <div className="tp-make"><span>{w("It becomes")}</span><Seg label={w("What the recording becomes")} value={make} options={[["sound", w("Sound"), "mic"], ["tune", w("A tune"), "keyed"], ["beat", w("A beat"), "drums"]] as const} onPick={(v) => studio.set({ make: v, took: null })} /><p>{make === "tune" ? w("Hum or whistle. Every note lands in {key}, and any instrument can play it.", { key: keyName(s.piece) }) : make === "beat" ? w("Say boom for the kick, ka for the snare and ts for the hi-hat.") : ""}</p></div>
      <div className="tp-see" data-rec={s.rec === "on" || undefined}>
        <Trace on={s.rec === "on"} />
        <p><span role="status" data-level={rec ? undefined : level}>{say}</span>{s.rec === "on" && <span className="tp-time" ref={time} />}</p>
      </div>
      <Sides n={i.socket[0] === "m" || i.many < 2 ? 1 : 2} first={i.socket === "auto" ? 1 : +i.socket.slice(1) + 1} />
      {i.wrong && <p className="tp-wrong" role="alert">{i.wrong}</p>}
      <div className="tp-go">
        <button type="button" className="btn tp-rec" data-on={rec || undefined} disabled={i.on !== "on" || i.measuring || !!s.busy} onClick={() => studio.record()}><Icon name={rec ? "stop" : "rec"} /><span>{rec ? w("Stop") : w("Record")}</span></button>
        <Btn icon="click" label={w("Clicks while you record")} words={w("Metronome")} on={s.click} onClick={() => studio.set({ click: !s.click })} />
        {took && !rec ? <div className="tp-took"><b>{s.took!.notes ? w(s.took!.notes === 1 ? "{n} note on {name}" : "{n} notes on {name}", { n: s.took!.notes, name: nameOf(took) }) : nameOf(took)}</b>
          <Btn icon={s.playing ? "stop" : "play"} label={s.playing ? w("Stop") : w("Hear it")} words={s.playing ? w("Stop") : w("Hear it")} onClick={() => { if (s.playing) studio.toggle(); else studio.player.play(took.parts[0]?.at ?? 0); }} />
          <Btn icon="undo" label={w("Delete it and record again")} words={w("Try again")} disabled={!!s.busy} onClick={() => studio.again()} />
          <Btn icon="cut" label={s.took!.notes ? w("Open the notes") : w("Trim it, or pick another take")} words={w("Edit")} onClick={() => studio.pick(took.id, undefined, "notes")} />
          {s.took!.burst && <small>{w("It was too loud in places and broke up there. Turn the input down and try again.")}</small>}</div>
          : !rec && <p className="tp-where">{bars ? w("Bars {a} to {b}, again and again. Every round is a take.", { a: bars[0], b: bars[1] }) : w("Starts at bar {n}, after one bar of clicks.", { n: from })}</p>}
      </div>
    </div>
  );
}
/** The last few seconds of what came in, newest on the right. */
function Trace({ on }: { on: boolean }) {
  const pic = useRef<HTMLCanvasElement>(null), was = useRef("");
  useFrame(() => {
    const c = pic.current, { trace, spot } = studio.input; if (!c) return; const r = Math.min(2, devicePixelRatio || 1), W = Math.round(c.clientWidth * r), H = Math.round(c.clientHeight * r), key = `${spot} ${W} ${H} ${on}`; if (key === was.current || !W) return; was.current = key;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const g = c.getContext("2d")!, step = 3 * r, n = Math.min(trace.length, Math.floor(W / step)); g.clearRect(0, 0, W, H);
    for (let k = 0; k < n; k++) { const v = trace[(spot - 1 - k + trace.length * 2) % trace.length], h = Math.max(r, v ** 0.7 * (H - 4 * r)); g.fillStyle = v > 0.97 ? "#ff6b4a" : on ? "#eafa42" : "#fcfcfc"; g.globalAlpha = v > 0.004 ? 1 : 0.35; g.fillRect(W - (k + 1) * step, (H - h) / 2, 2 * r, h); }
  });
  return <canvas ref={pic} aria-hidden="true" />;
}
/** Which socket the sound is in. */
function Sides({ n, first }: { n: number; first: number }) {
  const bars = useRef<(HTMLElement | null)[]>([]), v = useRef([0, 0]);
  useFrame(() => { for (let k = 0; k < n; k++) { v.current[k] = Math.max(studio.input.top[k] ?? 0, v.current[k] * 0.9); const el = bars.current[k]; if (el) { el.style.scale = `${Math.min(1, v.current[k] ** 0.6).toFixed(3)} 1`; el.toggleAttribute("data-top", v.current[k] > 0.97); } } });
  return <div className="tp-sides" aria-hidden="true">{Array.from({ length: n }, (_, k) => <span key={k}><small>{w("Input {n}", { n: first + k })}</small><span><i ref={(el) => { bars.current[k] = el; }} /></span></span>)}</div>;
}

function Setup() {
  const s = useStudio(), { input } = studio, i = useInput(input), rec = s.rec !== "off";
  const sockets: (readonly [Socket, string])[] = [["auto", w("Automatic")], ...Array.from({ length: i.many }, (_, n) => [`m${n}` as const, w("Only input {n}", { n: n + 1 })] as const), ...Array.from({ length: Math.floor(i.many / 2) }, (_, n) => [`s${n * 2}` as const, w("Inputs {a} and {b}, in stereo", { a: n * 2 + 1, b: n * 2 + 2 })] as const)];
  return (
    <div className="tp-set" inert={rec || i.measuring || i.on !== "on"}>
      <Pick label={w("Record from")} value={i.id} options={i.list.map((d) => [d.id, d.name] as const)} onPick={(id) => input.pick(id)} />
      {i.many > 1 && <Pick label={w("Sockets")} value={i.socket} options={sockets} onPick={(v) => input.setSocket(v)} />}
      {input.canRoute && <Pick label={w("Hear it through")} value={i.outs.some((d) => d.id === i.out) ? i.out : ""} options={[["", w("Automatic")] as const, ...i.outs.map((d) => [d.id, d.name] as const)]} onPick={(id) => void input.route(id)} />}
      <Check on={i.hear} set={(v) => input.setHear(v)} label={w("Hear yourself")} note={w("Headphones only. If your sound card has a monitor knob, use that instead.")} />
      <Check on={i.clean} set={(v) => input.setClean(v)} label={w("Remove room noise")} note={w("For a laptop or phone microphone. Leave it off for a sound card.")} />
      <div className="snd-row"><span>{w("Timing")}<small>{i.late === null ? w("Set by itself. If a recording sounds late, measure it once.") : w("Measured: {n} ms", { n: Math.round(i.late) })}</small></span><span className="snd-half">{i.late !== null && <button type="button" onClick={() => input.forget()}>{w("Reset")}</button>}<button type="button" onClick={() => { if (s.playing) studio.toggle(); void input.measure(); }}>{i.measuring ? w("Listening") : w("Measure")}</button></span></div>
    </div>
  );
}
