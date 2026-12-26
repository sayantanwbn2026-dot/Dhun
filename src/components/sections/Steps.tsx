import { useReducedMotion } from "framer-motion";
import { Frame } from "@/components/ui/Frame";
import { useActiveStep } from "@/components/ui/useActiveStep";
import { useHeading, useSubheading } from "@/content/look";
import { useSay, w } from "@/content/say";
import type { Values } from "@/content/types";
import { useShop } from "@/lib/shop";
import { DotScreen } from "./DotScreen";

type Step = { title: string; text: string; art: string };
export function Steps({ v }: { v: Values }) {
  const H = useHeading(), S = useSubheading();
  const { quote } = useShop(), say = useSay(), STEPS: Step[] = v.steps;
  const reduced = !!useReducedMotion();
  const [ref, active] = useActiveStep<HTMLOListElement>(56);
  return (
    <Frame label={w("How it works")} rules="2" className="steps">
      <div className="steps-in">
        <div className="steps-stage">
          <DotScreen art={STEPS[Math.min(active, STEPS.length - 1)]?.art} months={quote.plan.months} reduced={reduced} />
          <div className="steps-count" aria-hidden="true" style={{ "--n": STEPS.length } as React.CSSProperties}>
            {STEPS.map((_, i) => <i key={i} data-on={i <= active || undefined} />)}
          </div>
        </div>
        <div className="steps-text">
          <H className="head">{say(v.title)}</H>
          <ol ref={ref}>
            {STEPS.map((s, i) => (
              <li key={i} data-step data-on={i === active || undefined}>
                <span className="step-n sunrise" aria-hidden="true">{i + 1}</span>
                <div><S className="title">{say(s.title)}</S><p className="lead">{say(s.text)}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Frame>
  );
}
