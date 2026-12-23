import { useEffect, useRef, useState, type CSSProperties } from "react";
import { clamp } from "../model";
import { dockOf, nameOf, store, studio, useStudio, type Box, type Pane } from "../studio";
import { keyFor, paneName } from "./acts";
import { Editor } from "./Editor";
import { Lib } from "./Lib";
import { Mixer } from "./Mixer";
import { Tape } from "./Tape";
import { Btn, Icon, hue, iconOf, type IconName } from "./ui";
import type { Cmd } from "../keys";
import { w } from "@/content/say";

/*
  THE DESK
  Every panel has a place, and every panel can leave it. The tabs along the
  bottom are always there, in three small groups: what is on this track, what is
  for the whole song, and what helps. A tab that is pulled out becomes a window
  that can go anywhere and be any size, and dropping it at the edge it came from
  puts it back.
*/
const ICONS: Record<Pane, IconName> = { lib: "lib", notes: "keyed", sound: "keys", lines: "dial", ideas: "magic", play: "waves", mixer: "mixer", tape: "mic" };
const KEYS: Partial<Record<Pane, Cmd>> = { sound: "sound", lines: "lines", play: "typing", mixer: "mixer", tape: "tape" };
const GROUPS: readonly (readonly Pane[])[] = [["notes", "sound", "lines"], ["ideas", "play"], ["mixer", "tape"]];
const Body = ({ x }: { x: Pane }) => (x === "lib" ? <Lib window /> : x === "mixer" ? <Mixer /> : x === "tape" ? <Tape /> : <Editor pane={x} />);

/** Follows the mouse until it lets go. */
function drag(e: React.PointerEvent, go: (x: number, y: number) => void, end?: (x: number, y: number) => void) {
  const id = e.pointerId, move = (m: PointerEvent) => { if (m.pointerId === id) go(m.clientX, m.clientY); }, stop = (m: PointerEvent) => { if (m.pointerId !== id) return; removeEventListener("pointermove", move); removeEventListener("pointerup", stop); removeEventListener("pointercancel", stop); document.documentElement.removeAttribute("data-drag"); end?.(m.clientX, m.clientY); };
  addEventListener("pointermove", move); addEventListener("pointerup", stop); addEventListener("pointercancel", stop); document.documentElement.setAttribute("data-drag", "");
}
/** The place a window would go back to if it was let go of here. */
const home = (x: Pane, px: number, py: number): "left" | "right" | "bottom" | null => (x === "lib" ? (px < 20 ? "left" : px > innerWidth - 20 ? "right" : null) : py > innerHeight - 44 ? "bottom" : null);
const light = (where: string | null) => { const el = document.querySelector<HTMLElement>(".st"); if (!el) return; if (where) el.dataset.home = where; else delete el.dataset.home; };
function carry(e: React.PointerEvent, x: Pane, from: Box) {
  const x0 = e.clientX, y0 = e.clientY;
  drag(e, (px, py) => { studio.place(x, { ...from, x: from.x + px - x0, y: from.y + py - y0 }); light(home(x, px, py)); }, (px, py) => { light(null); const to = home(x, px, py); if (!to) return; if (x === "lib") studio.setRight(to === "right"); studio.dock(x); });
}
/** Pulls a panel out of its place, already in the hand. */
export function pullOut(e: React.PointerEvent, x: Pane, far = 10) {
  if (e.button || e.pointerType !== "mouse") return; const x0 = e.clientX, y0 = e.clientY; let from: Box | null = null, dx = 0, dy = 0;
  drag(e, (px, py) => {
    if (!from) { if (Math.abs(py - y0) < far && (x !== "lib" || Math.abs(px - x0) < far)) return; studio.float(x); const b = studio.s.out[x]!; dx = Math.min(b.w / 2, 140); dy = 16; from = b; }
    studio.place(x, { ...from, x: px - dx, y: py - dy }); light(home(x, px, py));
  }, (px, py) => { light(null); if (!from) return; const to = home(x, px, py); if (to) { if (x === "lib") studio.setRight(to === "right"); studio.dock(x); return; }
    // The first time it lands, all of it can be seen.
    const b = studio.s.out[x]!; studio.place(x, { ...b, x: clamp(b.x, 0, Math.max(0, innerWidth - b.w)), y: clamp(b.y, 0, Math.max(0, innerHeight - b.h)) });
  });
}

/** The tabs along the bottom, and the panel that is open under them. */
export function Dock() {
  const s = useStudio(), l = studio.layer, now = dockOf(s), song = l?.kind === "song", box = useRef<HTMLDivElement>(null);
  const move = (e: React.KeyboardEvent) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const all = [...box.current!.querySelectorAll<HTMLElement>("[role=tab]:not(:disabled)")]; all[(all.indexOf(document.activeElement as HTMLElement) + d + all.length) % all.length]?.focus(); };
  return (
    <section className="dock" style={l ? hue(l) : undefined} aria-label={w("Panels")}>
      <div className="dk-top">
        <p className="dk-who">{l ? <><Icon name={iconOf(l)} /><span>{nameOf(l)}</span></> : <span>{w("No track picked")}</span>}</p>
        <div className="dk-tabs" role="tablist" aria-label={w("Panels")} ref={box} onKeyDown={move}>
          {GROUPS.map((g, i) => <div key={i} role="presentation">{g.map((x) => { const off = (song && (x === "ideas" || x === "play")) || (!l && i < 2), key = x === "notes" ? (l?.kind === "drums" ? "steps" : "roll") : KEYS[x]; return (
            <button key={x} type="button" role="tab" id={`tab-${x}`} data-tab={x} data-out={!!s.out[x] || undefined} aria-selected={now === x} tabIndex={now === x || (!now && x === "notes") ? 0 : -1} disabled={off} data-tip={s.out[x] ? w("Bring this window to the front") : now === x ? w("Press to hide it. Drag it out to make it a window.") : undefined} data-keys={key && keyFor(key)}
              onPointerDown={(e) => { if (!s.out[x] && !off) pullOut(e, x); }} onClick={() => { if (studio.s.out[x]) { studio.set({ front: x }); return; } studio.show(x); }}><Icon name={ICONS[x]} /><span>{paneName(x)}</span></button>); })}</div>)}
        </div>
        <div className="dk-acts">{now && <><Btn icon="window" label={w("Open this panel as a window")} onClick={() => studio.float(now)} /><Btn icon="down" label={w("Hide the panel")} keys={keyFor("dock")} onClick={() => studio.close()} /></>}</div>
      </div>
      {now && <Body key={now === "mixer" || now === "tape" ? now : "track"} x={now} />}
    </section>
  );
}

const EDGES = ["n", "s", "w", "e", "nw", "ne", "sw", "se"] as const, SMALL: Record<Pane, readonly [number, number]> = { lib: [210, 260], notes: [420, 240], sound: [420, 240], lines: [420, 220], ideas: [340, 220], play: [420, 220], mixer: [320, 300], tape: [440, 260] };
/** Never bigger than the screen, and its top always in reach. */
const inside = (b: Box, x: Pane): Box => { const W = innerWidth, H = innerHeight, wide = clamp(b.w, Math.min(SMALL[x][0], W), W), high = clamp(b.h, Math.min(SMALL[x][1], H - 60), H - 60); return { w: wide, h: high, x: clamp(b.x, 90 - wide, W - 90), y: clamp(b.y, 38, Math.max(38, H - 62)) }; };
function Win({ x, box, front }: { x: Pane; box: Box; front: boolean }) {
  const s = useStudio(), l = studio.layer, b = inside(box, x), whole = x === "mixer" || x === "tape" || x === "lib";
  const size = (e: React.PointerEvent, edge: string) => {
    if (e.button) return; e.preventDefault(); e.stopPropagation(); const x0 = e.clientX, y0 = e.clientY, [mw, mh] = SMALL[x];
    drag(e, (px, py) => { const dx = px - x0, dy = py - y0, n = { ...b }; if (edge.includes("e")) n.w = Math.max(mw, b.w + dx); if (edge.includes("s")) n.h = Math.max(mh, b.h + dy); if (edge.includes("w")) { n.w = Math.max(mw, b.w - dx); n.x = b.x + b.w - n.w; } if (edge.includes("n")) { const y = Math.max(38, b.y + dy); n.h = Math.max(mh, b.y + b.h - y); n.y = b.y + b.h - n.h; } studio.place(x, n); });
  };
  const nudge = (e: React.KeyboardEvent) => { if (e.target !== e.currentTarget) return; const d = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); studio.place(x, e.shiftKey ? inside({ ...b, w: b.w + d[0], h: b.h + d[1] }, x) : { ...b, x: b.x + d[0], y: b.y + d[1] }); };
  return (
    <section className="win" data-front={front || undefined} data-pane={x} aria-label={paneName(x)} style={{ left: b.x, top: b.y, width: b.w, height: b.h, ...(l && !whole ? hue(l) : {}) } as CSSProperties} onPointerDownCapture={() => { if (s.front !== x) studio.set({ front: x }); }}>
      <div className="win-top" tabIndex={0} role="group" aria-label={w("Move this window with the arrow keys. Hold Shift to resize it.")} onKeyDown={nudge} onDoubleClick={(e) => { if (!(e.target as Element).closest("button")) studio.dock(x); }} onPointerDown={(e) => { if (e.button || (e.target as Element).closest("button")) return; e.preventDefault(); carry(e, x, b); }}>
        <Icon name={ICONS[x]} /><b>{paneName(x)}</b>{!whole && l && <small>{nameOf(l)}</small>}
        <Btn icon="dock" label={w("Put it back in its place")} onClick={() => studio.dock(x)} /><Btn icon="close" label={w("Close the window")} onClick={() => studio.dock(x, false)} />
      </div>
      <Body x={x} />
      {EDGES.map((edge) => <i key={edge} className="win-edge" data-edge={edge} onPointerDown={(e) => size(e, edge)} />)}
    </section>
  );
}
export function Windows() {
  const s = useStudio(), [, again] = useState(0); useEffect(() => { const f = () => again((n) => n + 1); addEventListener("resize", f); return () => removeEventListener("resize", f); }, []);
  return <>{(Object.entries(s.out) as [Pane, Box][]).map(([x, box]) => <Win key={x} x={x} box={box} front={s.front === x} />)}</>;
}

/** The browser in its place, as wide as someone wants it. */
export function Drawer() {
  const s = useStudio(), box = useRef<HTMLDivElement>(null), [wide, setWide] = useState<number | null>(null);
  useEffect(() => { const read = () => setWide(+store.get("wide")! || null); read(); addEventListener("sideb-desk", read); return () => removeEventListener("sideb-desk", read); }, []);
  const to = (v: number) => { const n = Math.round(clamp(v, 190, Math.min(460, innerWidth * 0.4))); setWide(n); store.set("wide", String(n)); }, turn = s.right ? -1 : 1;
  return (
    <div className="drawer" ref={box} style={wide ? { width: wide } : undefined}><Lib />
      <i className="drawer-edge" role="separator" tabIndex={0} aria-orientation="vertical" aria-label={w("Width of the browser")} onDoubleClick={() => { setWide(null); store.set("wide", ""); }} onKeyDown={(e) => { const d = { ArrowRight: 16, ArrowLeft: -16 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); to(box.current!.offsetWidth + d * turn); } }}
        onPointerDown={(e) => { if (e.button) return; e.preventDefault(); const x0 = e.clientX, from = box.current!.offsetWidth; drag(e, (px) => to(from + (px - x0) * turn)); }} /></div>
  );
}
/** The line above the panel. Pull it up for more room, or press it twice to put it back. */
export function Grip({ set }: { set: (v: number | null) => void }) {
  const box = () => document.querySelector(".dock")!.getBoundingClientRect(), to = (v: number) => { const h = Math.round(clamp(v, 210, Math.max(210, innerHeight - 260))); set(h); store.set("tall", String(h)); };
  useEffect(() => { const read = () => set(+store.get("tall")! || null); read(); addEventListener("sideb-desk", read); return () => removeEventListener("sideb-desk", read); }, []);
  return <div className="st-grip" role="separator" tabIndex={0} aria-orientation="horizontal" aria-label={w("Height of the panel")} onDoubleClick={() => { set(null); store.set("tall", ""); }}
    onKeyDown={(e) => { const d = { ArrowUp: 24, ArrowDown: -24 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); to(box().height + d); } }}
    onPointerDown={(e) => { if (e.button) return; e.preventDefault(); const y = e.clientY, h = box().height; drag(e, (_, py) => to(h + y - py)); }} />;
}
