import { useReducedMotion } from "framer-motion";
import { Frame } from "@/components/ui/Frame";
import { useActiveStep } from "@/components/ui/useActiveStep";
import { useShop } from "@/lib/shop";
import { DotScreen } from "./DotScreen";

const STEPS = [
  { title: "Choose how long", text: "1, 3 or 12 months. The longer the term, the less each month costs." },
  { title: "Pay once", text: "The full price is on screen before you pay. When your term ends it simply ends. It doesn't renew by itself." },
  { title: "Check your email", text: "We send you the steps to switch Premium on." },
  { title: "Press play", text: "Music without ads, downloads for offline, and audio up to about 320 kbps." },
];

export function Steps() {
  const { quote } = useShop();
  const reduced = !!useReducedMotion();
  const [ref, active] = useActiveStep<HTMLOListElement>(56);
  return (
    <Frame id="how" label="How it works" rules="2" className="steps">
      <div className="steps-in">
        <div className="steps-stage">
          <DotScreen step={active} months={quote.plan.months} reduced={reduced} />
          <div className="steps-count" aria-hidden="true">
            {STEPS.map((s, i) => <i key={s.title} data-on={i <= active || undefined} />)}
          </div>
        </div>
        <div className="steps-text">
          <h2 className="head">From here to your headphones</h2>
          <ol ref={ref}>
            {STEPS.map((s, i) => (
              <li key={s.title} data-step data-on={i === active || undefined}>
                <span className="step-n sunrise" aria-hidden="true">{i + 1}</span>
                <div><h3 className="title">{s.title}</h3><p className="lead">{s.text}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Frame>
  );
}
