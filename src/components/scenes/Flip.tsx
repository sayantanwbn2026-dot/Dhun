import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Frame } from "@/components/ui/Frame";
import { useProgress } from "@/components/ui/useProgress";
import { useHeading, useSubheading } from "@/content/look";
import { useSay } from "@/content/say";
import type { Values } from "@/content/types";
import { tick } from "@/lib/sound";

/** The colours a sleeve can be printed on. */
const INK: Record<string, string> = { yellow: "var(--yellow)", peach: "var(--peach)", lilac: "var(--lilac)", amber: "var(--amber)", orange: "var(--orange)", white: "#fcfcfc" };
const TAU = Math.PI * 2, on = (r: number, turn: number, x = 50, y = 50) => `${(x + Math.sin(turn * TAU) * r).toFixed(2)} ${(y - Math.cos(turn * TAU) * r).toFixed(2)}`;

/** Covers in one ink, drawn from what they promise. */
function Art({ kind }: { kind: string }) {
  const c = "#0d0d0f";
  return (
    <svg className="flip-art" viewBox="0 0 100 100" aria-hidden="true">
      {/* One groove after another, and nothing in between. */}
      {kind === "grooves" && <g fill="none" stroke={c} strokeWidth="0.9">{Array.from({ length: 10 }, (_, i) => <circle key={i} cx="74" cy="45" r={4.4 + i * 3.1} />)}<circle cx="74" cy="45" r="2" fill={c} stroke="none" /></g>}
      {/* The signal is gone. The music isn't. */}
      {kind === "signal" && <g fill={c}>{[0, 1, 2, 3].map((i) => <rect key={i} x={36 + i * 9} y={56 - i * 7} width="6" height={10 + i * 7} fill="none" stroke={c} strokeWidth="0.9" />)}<circle cx="82" cy="55" r="11" /><circle cx="82" cy="55" r="1.6" fill="none" stroke="var(--ink-of)" strokeWidth="1.2" /></g>}
      {/* The same picture, finer and finer. */}
      {kind === "dots" && <g fill={c}>{Array.from({ length: 9 }, (_, col) => { const s = 10.5 - col, x = Array.from({ length: col }, (_, k) => 10.5 - k).reduce((a, b) => a + b, 7) + s / 2, rows = Math.floor(44 / s); return Array.from({ length: rows }, (_, r) => <circle key={`${col}${r}`} cx={x} cy={34 + (44 - rows * s) / 2 + r * s + s / 2} r={s * 0.36} />); })}</g>}
      {/* Paid once. */}
      {kind === "once" && <circle cx="64" cy="56" r="17" fill={c} />}
      {/* Twelve months, and the ones you didn't get come back. */}
      {kind === "back" && <g>{Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${on(11, i / 12 + 0.008, 69, 56)}L${on(21, i / 12 + 0.004, 69, 56)}A21 21 0 0 1 ${on(21, (i + 1) / 12 - 0.004, 69, 56)}L${on(11, (i + 1) / 12 - 0.008, 69, 56)}A11 11 0 0 0 ${on(11, i / 12 + 0.008, 69, 56)}Z`} fill={i < 5 ? c : "none"} stroke={c} strokeWidth="0.7" />)}</g>}
    </svg>
  );
}

type Sleeve = { title: string; text: string; colour: string; art: string };
/** A crate of sleeves, one promise on each. Scrolling flicks through it; on a phone, a swipe does. */
export function Flip({ v }: { v: Values }) {
  const H = useHeading(), S = useSubheading(), say = useSay(), box = useRef<HTMLDivElement>(null), list: Sleeve[] = v.items, turns = Math.max(1, list.length - 1);
  const [at, setAt] = useState(0), now = useRef(0), crate = useRef<HTMLOListElement>(null);
  const show = (i: number) => { if (i !== now.current) { now.current = i; tick(0.7); setAt(i); } };
  /** On a phone the sleeves lie in a row that a thumb swipes, so the page doesn't have to be scrolled for them. */
  const row = () => { const el = crate.current; return el && el.scrollWidth > el.clientWidth + 1 ? el : null; };
  useProgress(box, { draw: (p) => { if (!row()) show(Math.min(turns, Math.floor(p * turns * 1.12 + 0.45))); } });
  // Where it is a row, arrow keys can move it too.
  useEffect(() => { const el = crate.current!, o = new ResizeObserver(() => { if (row()) el.tabIndex = 0; else el.removeAttribute("tabindex"); }); o.observe(el); return () => o.disconnect(); }, []);
  const swiped = () => { const el = row(); if (el) show(Math.round((el.scrollLeft / (el.scrollWidth - el.clientWidth)) * turns)); };
  // A spine is a link to its own sleeve: the page scrolls to where that one is in front.
  const jump = (e: MouseEvent, i: number) => {
    const el = box.current;
    if (!el) return;
    e.preventDefault();
    const line = row();
    if (line) return line.scrollTo({ left: ((line.scrollWidth - line.clientWidth) * i) / turns, behavior: "smooth" });
    scrollTo({ top: scrollY + el.getBoundingClientRect().top + ((el.offsetHeight - innerHeight) * i) / (turns * 1.12) + 2, behavior: "smooth" });
  };
  if (!list.length) return null;
  return (
    <Frame label={say(v.title)} rules="" className="flip">
      <div ref={box} className="scene flip-in" style={{ "--n": list.length, "--turns": turns } as React.CSSProperties}>
        <div className="scene-stage flip-stage">
          <div className="flip-say">
            <div><H className="head">{say(v.title)}</H>{v.text && <p className="lead">{say(v.text)}</p>}</div>
            <ol className="flip-spines">{list.map((s, i) => <li key={i} style={{ "--ink-of": INK[s.colour] } as React.CSSProperties}><a href={`#sleeve-${i + 1}`} aria-label={say(s.title)} data-on={i <= at || undefined} onClick={(e) => jump(e, i)}><i /></a></li>)}</ol>
          </div>
          <ol ref={crate} className="flip-crate" onScroll={swiped}>
            {list.map((s, i) => (
              <li key={i} id={`sleeve-${i + 1}`} className="flip-card" style={{ "--i": i, "--ink-of": INK[s.colour] } as React.CSSProperties}>
                <Art kind={s.art} /><S className="head">{say(s.title)}</S><p>{say(s.text)}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Frame>
  );
}
