import { useMemo, useRef, useState } from "react";
import { barOf, clamp } from "../model";
import { SHAPES, cast, drawShape, energyOf, playing, setEnergy } from "../energy";
import { studio, useStudio } from "../studio";
import { Btn, Menu, follow, gesture, sideOf, under } from "./ui";
import { w } from "@/content/say";

/** One line over the song. Pull it up and tracks come in, pull it down and they go quiet. */
export function Energy({ bw, bars, box }: { bw: number; bars: number; box: React.RefObject<HTMLDivElement | null> }) {
  const { piece } = useStudio(), lane = useRef<HTMLDivElement>(null), all = useMemo(() => energyOf(piece), [piece]), many = cast(piece).length, [at, setAt] = useState<number | null>(null), [menu, setMenu] = useState<ReturnType<typeof under> | null>(null);
  const down = (e: React.PointerEvent) => {
    if (e.button || !many) return; e.preventDefault(); const base = studio.s.piece, tag = gesture(), line = new Map<number, number>(), el = box.current!, top = lane.current!.offsetTop + (lane.current!.offsetParent === el ? 0 : (lane.current!.parentElement as HTMLElement).offsetTop), high = lane.current!.clientHeight; let last: [number, number] | null = null;
    const put = (x: number, y: number) => {
      const bar = clamp(Math.floor((x - sideOf(el)) / bw), 0, bars - 1), v = clamp(1 - (y - top - 5) / (high - 10), 0, 1), [b0, v0] = last ?? [bar, v], n = Math.abs(bar - b0); setAt(bar);
      // A quick hand skips bars. The ones in between lie on a straight line.
      for (let i = 0; i <= n; i++) { const t = n ? i / n : 1; line.set(b0 + Math.sign(bar - b0) * i, v0 + (v - v0) * t); } last = [bar, v]; studio.edit(() => setEnergy(base, line), tag);
    };
    const r = el.getBoundingClientRect(); put(e.clientX - r.left + el.scrollLeft, e.clientY - r.top + el.scrollTop); follow(e, el, put, () => setAt(null));
  };
  const key = (e: React.KeyboardEvent) => {
    const now = at ?? Math.floor(studio.player.tick() / barOf(piece)), d = { ArrowRight: 1, ArrowLeft: -1 }[e.key], v = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (!d && !v) return; e.preventDefault(); e.stopPropagation();
    if (d) setAt(clamp(now + d, 0, bars - 1)); else { setAt(now); studio.edit((p) => setEnergy(p, new Map([[now, clamp((playing(p, energyOf(p)[now] ?? 0) + v!) / Math.max(1, many), 0, 1)]])), "energy"); }
  };
  return (
    <div className="tl-row tl-energy">
      <div className="tl-head"><b>{w("Energy")}</b><Btn icon="magic" label={w("Draw the whole song in one stroke")} words={w("Shape")} aria-haspopup="menu" onClick={(e) => setMenu(under(e.currentTarget))} /><Btn icon="close" label={w("Hide the energy line")} onClick={() => studio.setEnergyLine(false)} /></div>
      <div className="en" ref={lane} role="slider" tabIndex={0} aria-label={w("Energy, bar by bar")} aria-valuemin={0} aria-valuemax={many} aria-valuenow={at === null ? undefined : playing(piece, all[at] ?? 0)} onPointerDown={down} onKeyDown={key} onBlur={() => setAt(null)} data-tip={at === null ? w("Pull up to bring tracks in, down to take them out") : undefined}>
        {Array.from({ length: bars }, (_, i) => <i key={i} data-on={i === at || undefined} data-past={i >= all.length || undefined} style={{ left: i * bw, width: bw - 1, height: `calc(${(all[i] ?? 0) * 100}% * 0.86 + 2px)` }} />)}
        {at !== null && <span style={{ left: at * bw + bw / 2 }}>{w("{n} of {all} tracks", { n: playing(piece, all[at] ?? 0), all: many })}</span>}
      </div>
      {menu && <Menu at={menu} label={w("Shape")} acts={SHAPES.map((x) => ({ name: w(x.name), run: () => studio.edit((p) => drawShape(p, x.id), "", { say: w("Undo brings back how it was"), whole: studio.s.whole + 1 }) }))} close={() => setMenu(null)} />}
    </div>
  );
}
