import { Fragment, useEffect, useRef } from "react";
import { Frame } from "@/components/ui/Frame";
import { between, useProgress } from "@/components/ui/useProgress";
import { useHeading } from "@/content/look";
import { useSay } from "@/content/say";
import type { Values } from "@/content/types";

/** A few sentences, set large, that light up word by word as they are read. What the site fills in itself lights up yellow. */
export function Lit({ v }: { v: Values }) {
  const H = useHeading(), say = useSay(), box = useRef<HTMLDivElement>(null);
  // Five words are on their way at any moment. Only those are touched.
  const again = useProgress(box, { mode: "enter", from: 0.8, to: 0.62, own: true, draw: (p) => {
    const all = box.current!.querySelectorAll<HTMLElement>("span");
    all.forEach((el, i) => { const on = between(p * (all.length + 5), i, i + 5).toFixed(2); if (el.style.getPropertyValue("--on") !== on) el.style.setProperty("--on", on); });
  } });
  useEffect(again);
  const words = (s: string, hot: boolean) => s.split(/(\s+)/).map((t, i) => (t.trim() ? <span key={i} data-hot={hot || undefined}>{t}</span> : t));
  const text = String(v.text).split(/\n{2,}/).map((para, i) => <p key={i}>{para.split(/(\{\w+\})/).map((bit, k) => <Fragment key={k}>{words(say(bit), /^\{\w+\}$/.test(bit))}</Fragment>)}</p>);
  return (
    <Frame label={say(v.title)} rules="" className="lit">
      <div className="cols"><H className="head ab">{say(v.title).split("\n").map((l, i) => <Fragment key={i}>{i > 0 && <br />}{l}</Fragment>)}</H>
        <div ref={box} className="scene lit-text cd">{text}</div>
      </div>
    </Frame>
  );
}
