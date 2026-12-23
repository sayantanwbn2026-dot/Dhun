import { useEffect, useRef, useState } from "react";
import { w } from "@/content/say";
import { Btn } from "@/sideb/view/parts";
import { board, useBoard } from "../board";
import { letter, listen } from "../tuner";

/** One string at a time, readable from across a stage. Nothing is heard while it is open. */
export function Tuner() {
  const s = useBoard(), hand = useRef<HTMLElement>(null), [now, setNow] = useState<{ note: number; cents: number } | null>(null), ready = s.audio === "on" && !s.riff;
  useEffect(() => {
    if (!ready) return; let last = 0, raf = 0, slow = 0, note = 0, gone = 0; const f = (t: number) => { raf = requestAnimationFrame(f); if (t - last < 80) return; last = t; const x = board.sound.heard(), h = x && listen(x, board.sound.ctx!.sampleRate);
      if (!h) { if (++gone > 8) { note = 0; setNow(null); } return; } gone = 0; slow = h.note === note ? slow + (h.cents - slow) * 0.4 : h.cents; note = h.note; hand.current?.style.setProperty("--c", String(Math.max(-50, Math.min(50, slow)))); setNow({ note, cents: Math.round(slow) }); };
    raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf);
  }, [ready]);
  const good = now && Math.abs(now.cents) <= 3;
  return (
    <section className="rg-tuner" aria-label={w("Tuner")} data-good={good || undefined}>
      <div className="rg-tuner-top"><h2>{w("Tuner")}</h2><Btn icon="close" label={w("Close the tuner")} keys="T" onClick={() => board.tune(false)} /></div>
      {ready ? <><p className="rg-note" aria-live="polite">{now ? <>{letter(now.note)[0]}<sup>{letter(now.note)[1]}</sup><sub>{Math.floor(now.note / 12) - 1}</sub></> : <span>–</span>}</p>
        <div className="rg-scale" data-lost={!now || undefined} aria-hidden="true">{Array.from({ length: 21 }, (_, i) => <span key={i} data-mid={i === 10 || undefined} />)}<i ref={hand} /></div>
        <p className="rg-cents">{!now ? w("Play one string") : good ? w("In tune") : now.cents < 0 ? w("{n} too low", { n: -now.cents }) : w("{n} too high", { n: now.cents })}</p><p className="rg-hushed">{w("Your sound is muted while you tune.")}</p></>
        : <div className="rg-ask"><p>{w("Connect your guitar to tune it.")}</p><button type="button" className="btn" onClick={() => void board.start(false)}><span>{w("Connect guitar")}</span></button></div>}
    </section>
  );
}
