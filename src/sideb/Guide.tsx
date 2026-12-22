import { useEffect, useRef } from "react";
import type { StationId } from "./data";
import { sb, useSideB } from "./engine/engine";
import { store } from "./kit";

type State = ReturnType<typeof useSideB>;
type Step = { at: StationId; title: string; text: string; done?: (s: State) => boolean; ready?: () => void; next: string };
/** Four steps, and each one is done on the real instrument, not read about. */
const STEPS: Step[] = [
  { at: "vinyl", title: "Make a beat with your hands", text: "Side B is a small music studio in your browser. Play its records, or bring a song of your own.", next: "Turn the sound on" },
  { at: "drums", title: "Write a beat", text: "Each row is a drum. Tap a few squares and listen as the white line passes them.", done: (s) => s.edited, next: "Next" },
  { at: "lines", title: "Play over it", text: "Sweep across the strings. Every note fits, and whatever you play comes back around.", done: (s) => s.lines.length > 0, ready: () => sb.set({ lineLoop: true }), next: "Next" },
  { at: "tape", title: "Take it with you", text: "Press Record and play. Then download it as studio quality WAV, or get every part and the MIDI for your own music software.", next: "Start playing" },
];
export const guideSeen = () => store.get("guide") === "seen";

export function Guide({ at, set, asked }: { at: number; set: (n: number | null) => void; /** Opened by a press, so it takes focus. */ asked: boolean }) {
  const s = useSideB(), step = STEPS[at], title = useRef<HTMLHeadingElement>(null), moved = useRef(asked);
  const done = step.done?.(s) ?? false;
  const close = () => { store.set("guide", "seen"); set(null); };
  useEffect(() => { sb.go(step.at); step.ready?.(); if (moved.current) title.current?.focus({ preventScroll: true }); moved.current = true; }, [step]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && sb.s.rec.phase === "idle") close(); };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });
  const next = () => { if (!at && !sb.on) sb.power(); if (at < STEPS.length - 1) set(at + 1); else { close(); sb.go("drums"); } };
  return (
    <section className="sb-guide" aria-label="How Side B works">
      <p className="sb-guide-at"><span className="seg" style={{ "--n": STEPS.length } as React.CSSProperties} aria-hidden="true"><i style={{ "--v": (at + 1) / STEPS.length } as React.CSSProperties} /></span><span className="sr-only">Step {at + 1} of {STEPS.length}</span></p>
      <h2 ref={title} tabIndex={-1}>{step.title}</h2>
      <p>{step.text}</p>
      <div>
        <button type="button" className="btn" data-ready={!step.done || done || undefined} onClick={next}>{!at && s.status === "playing" ? "Next" : step.next}</button>
        {at < STEPS.length - 1 && <button type="button" className="link" onClick={close}>Skip</button>}
      </div>
      <p className="sr-only" role="status">{done ? "That's it. Go on when you're ready." : ""}</p>
    </section>
  );
}
