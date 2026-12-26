import { Fragment, useEffect, useRef, type CSSProperties } from "react";
import { Frame } from "@/components/ui/Frame";
import { useProgress } from "@/components/ui/useProgress";
import { useHeading } from "@/content/look";
import { useSay } from "@/content/say";
import type { Values } from "@/content/types";
import { tick } from "@/lib/sound";

/** How long an ad takes to go, when singing one part of the song takes 1. */
const AD = 0.8;
/** The air a letter carries on its left and right, in ems, so the ink itself stands on both margins. */
const AIR = 0.05;

/** A song with ads in it. Scrolling plays it: each ad is squeezed out as it is reached, and at the end the song fits the page. */
export function Cut({ v }: { v: Values }) {
  const H = useHeading(), say = useSay(), box = useRef<HTMLDivElement>(null), line = useRef<HTMLParagraphElement>(null), gone = useRef(0);
  const parts = say(v.song).split("\n").map((s) => s.trim()).filter(Boolean), all = parts.length + (parts.length - 1) * AD, song = parts.join("|");
  useProgress(box, { draw: (p) => {
    const cut = Math.max(0, Math.min(parts.length - 1, Math.floor((p * 1.06 * all) / (1 + AD))));
    if (cut !== gone.current) { gone.current = cut; tick(0.8); }
  } });
  // The type is as large as the page allows once the ads are gone: the song alone, from margin to margin.
  useEffect(() => {
    const el = line.current;
    if (!el) return;
    const fit = () => {
      const size = parseFloat(getComputedStyle(el).fontSize), room = el.parentElement!.clientWidth, words = [...el.querySelectorAll<HTMLElement>(".cut-part")].map((s) => s.getBoundingClientRect().width);
      const tall = getComputedStyle(el).flexDirection === "column", wide = tall ? Math.max(...words) : words.reduce((a, b) => a + b, 0);
      if (wide > 0 && room > 0) el.style.setProperty("--size", `${((size * room) / (wide - AIR * size)).toFixed(2)}px`);
    };
    // Twice, because the letters are spaced by their size.
    const twice = () => { fit(); fit(); }, seen = new ResizeObserver(twice);
    seen.observe(el.parentElement!);
    void document.fonts.ready.then(twice);
    return () => seen.disconnect();
  }, [song]);
  if (!parts.length) return null;
  return (
    <Frame label={say(v.title)} rules="" className="cut">
      <div ref={box} className="scene cut-in" style={{ "--all": all, "--parts": parts.length, "--chars": parts.join(" ").length } as CSSProperties}>
        <div className="scene-stage cut-stage">
          <div className="cols cut-top"><H className="head ab">{say(v.title)}</H>{v.text && <p className="lead cd">{say(v.text)}</p>}</div>
          <div className="cut-room" aria-hidden="true">
            <p ref={line} className="cut-line">
              {parts.map((s, i) => (
                <Fragment key={i}>
                  {i > 0 && <span className="cut-ad" style={{ "--at": (i - 1) * (1 + AD) + 1 } as CSSProperties}><i>{say(v.ad)}</i></span>}
                  <span className="cut-part" style={{ "--at": i * (1 + AD) } as CSSProperties}>{s}{i < parts.length - 1 && " "}</span>
                </Fragment>
              ))}
            </p>
          </div>
        </div>
      </div>
    </Frame>
  );
}
