import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { BAR, BEAT, MOST_BARS, barsOf, clamp, free, heard, type Layer, type Part } from "../model";
import { nameOf, studio, useStudio } from "../studio";
import { Btn, Shape, drawWave, follow, gesture, hue, secondsOf, sideOf, useFrame, usePhone } from "./ui";
import { w } from "@/content/say";

/*
  THE LAYERS
  One row each, laid along the bars. A tap on empty ground makes a block, a drag
  moves it, and dragging its end makes it go on for longer.
*/
export function Layers({ add }: { add: () => void }) {
  const s = useStudio(), phone = usePhone(), { piece } = s, on = heard(piece), all = barsOf(piece);
  const box = useRef<HTMLDivElement>(null), line = useRef<HTMLElement>(null), take = useRef<HTMLElement>(null), meters = useRef(new Map<number, HTMLElement>()), levels = useRef(new Map<number, number>()), hands = useRef(0);
  const [view, setView] = useState(0), [zoom, setZoom] = useState(0), [fit, setFit] = useState(16);
  useLayoutEffect(() => {
    const el = box.current!, size = () => setView(Math.max(0, el.clientWidth - sideOf(el)));
    size(); const o = new ResizeObserver(size); o.observe(el); return () => o.disconnect();
  }, [phone]);
  // A piece opens with all of it in view. After that the size only changes when asked.
  useLayoutEffect(() => { setFit(Math.max(8, barsOf(studio.s.piece) + 2)); setZoom(0); if (box.current) box.current.scrollLeft = 0; }, [s.opened]);
  const bw = clamp(Math.floor((view / fit) * 1.4 ** zoom), phone ? 34 : 16, 220), bars = clamp(Math.max(all + 4, Math.ceil(view / bw), 8), 1, MOST_BARS), every = bw >= 40 ? 1 : bw >= 22 ? 2 : 4;

  useFrame((t) => {
    const el = box.current!, x = (Math.max(0, t) / BAR) * bw;
    line.current!.style.translate = `${x.toFixed(1)}px 0`;
    if (take.current) { const from = (studio.player.spot / BAR) * bw; take.current.style.left = `${from}px`; take.current.style.width = `${Math.max(0, x - from)}px`; }
    if (s.playing && performance.now() - hands.current > 2500 && (x < el.scrollLeft || x > el.scrollLeft + view - 16)) el.scrollLeft = Math.max(0, x - view * 0.08);
    for (const [id, m] of meters.current) { const v = Math.max(studio.player.level(id), (levels.current.get(id) ?? 0) * 0.9); levels.current.set(id, v); m.style.scale = `${Math.min(1, v ** 0.6).toFixed(3)} 1`; }
  });
  const loop = s.loop ? s.range ?? [0, Math.max(1, all) * BAR] as [number, number] : null;
  const edge = (e: React.PointerEvent, side: 0 | 1) => {
    e.stopPropagation(); if (!loop) return;
    follow(e, box.current!, (x) => { const bar = clamp(Math.round((x - sideOf(box.current!)) / bw), 0, bars) * BAR, r = [...loop] as [number, number]; r[side] = side ? Math.max(r[0] + BAR, bar) : Math.min(r[1] - BAR, bar); studio.set({ range: r }); });
  };
  const seek = (e: React.PointerEvent) => {
    if (e.button) return;
    const to = (x: number) => { const t = clamp(Math.round(((x - sideOf(box.current!)) / bw) * 4), 0, bars * 4) * BEAT; if (t !== last) { last = t; studio.seek(t); } };
    let last = -1; const r = box.current!.getBoundingClientRect(); to(e.clientX - r.left + box.current!.scrollLeft); follow(e, box.current!, to);
  };

  return (
    <section className="tl" aria-label={w("Layers")} ref={box} data-lenis-prevent="" style={{ "--w": `${bw}px`, "--bars": bars } as CSSProperties} onWheel={() => { hands.current = performance.now(); }} onPointerDown={() => { hands.current = performance.now(); }}>
      <div className="tl-row tl-top">
        <div className="tl-head" data-side="">
          <Btn icon="add" label={w("Add a layer")} words={phone ? w("Layer") : w("Add a layer")} className="tl-add" aria-haspopup="dialog" onClick={add} />
          {!phone && <><Btn icon="less" label={w("Show more bars")} disabled={bw <= 16} onClick={() => setZoom(zoom - 1)} /><Btn icon="add" label={w("Show fewer bars")} disabled={bw >= 220} onClick={() => setZoom(zoom + 1)} /></>}
        </div>
        <div className="tl-ruler" role="slider" tabIndex={0} aria-label={w("Place in the piece, in bars")} aria-valuemin={1} aria-valuemax={bars} aria-valuenow={Math.floor(studio.player.spot / BAR) + 1} onPointerDown={seek}
          onKeyDown={(e) => { const d = { ArrowRight: BAR, ArrowLeft: -BAR, Home: -1e9 }[e.key]; if (d) { e.preventDefault(); studio.seek(clamp(Math.floor(studio.player.tick() / BAR) * BAR + d, 0, bars * BAR)); } }}>
          {Array.from({ length: Math.ceil(bars / every) }, (_, i) => <span key={i} style={{ left: i * every * bw }}>{i * every + 1}</span>)}
          {loop && <div className="tl-loop" style={{ left: (loop[0] / BAR) * bw, width: ((loop[1] - loop[0]) / BAR) * bw }}><i onPointerDown={(e) => edge(e, 0)} /><i onPointerDown={(e) => edge(e, 1)} /></div>}
        </div>
      </div>
      {piece.layers.map((l) => (
        <div className="tl-row" key={l.id} style={hue(l)} data-off={!on(l) || undefined} data-on={(l.id === s.layer && s.open) || undefined}>
          <div className="tl-head">
            <button type="button" className="tl-name" title={nameOf(l)} aria-label={w("{name}, open", { name: nameOf(l) })} onClick={() => studio.pick(l.id)}><span>{nameOf(l)}</span></button>
            <div className="tl-ms">
              <button type="button" aria-pressed={l.mute} aria-label={w("Mute {name}", { name: nameOf(l) })} title={w("Mute")} onClick={() => studio.setLayer(l.id, { mute: !l.mute })}>M</button>
              <button type="button" aria-pressed={l.solo} data-solo="" aria-label={w("Play only {name}", { name: nameOf(l) })} title={w("Solo: hear only this")} onClick={() => studio.setLayer(l.id, { solo: !l.solo })}>S</button>
            </div>
            {!phone && <label className="tl-vol" title={w("Volume")}><i ref={(el) => { if (el) meters.current.set(l.id, el); else meters.current.delete(l.id); }} />
              <input type="range" min={0} max={1} step={0.01} value={l.vol} aria-label={w("Volume of {name}", { name: nameOf(l) })} style={{ "--p": l.vol } as CSSProperties} onChange={(e) => studio.setLayer(l.id, { vol: +e.target.value }, "vol")} onDoubleClick={() => studio.setLayer(l.id, { vol: 0.75 })} /></label>}
          </div>
          <Lane l={l} bw={bw} bars={bars} box={box} phone={phone} rec={s.rec === "on" && l.id === s.layer ? take : null} />
        </div>
      ))}
      <i className="tl-line" ref={line} data-rec={s.rec === "on" || undefined} />
    </section>
  );
}

function Lane({ l, bw, bars, box, phone, rec }: { l: Layer; bw: number; bars: number; box: React.RefObject<HTMLDivElement | null>; phone: boolean; rec: React.RefObject<HTMLElement | null> | null }) {
  const s = useStudio(), ghost = useRef<HTMLElement>(null), song = l.kind === "song";
  const barOf = (e: React.PointerEvent | React.MouseEvent) => Math.floor((e.clientX - (e.currentTarget as HTMLElement).getBoundingClientRect().left) / bw);
  const hover = (e: React.PointerEvent) => {
    const g = ghost.current; if (!g || e.pointerType !== "mouse") return;
    const bar = barOf(e), show = !e.buttons && e.target === e.currentTarget && bar < bars && free(l, bar * BAR, (bar + 1) * BAR);
    g.style.opacity = show ? "1" : "0"; if (show) g.style.left = `${bar * bw}px`;
  };
  return (
    <div className="tl-lane" data-song={song || undefined} onPointerMove={song ? undefined : hover} onPointerLeave={() => { if (ghost.current) ghost.current.style.opacity = "0"; }}
      onClick={(e) => { if (!song && e.target === e.currentTarget) studio.addPart(l.id, barOf(e)); }}>
      {!song && <i className="tl-ghost" ref={ghost}>+</i>}
      {!l.parts.length && !song && <p>{phone ? w("Tap here for a block") : w("Press anywhere here to add a block")}</p>}
      {l.parts.map((x) => <Block key={x.id} l={l} x={x} bw={bw} box={box} phone={phone} on={x.id === s.part} missing={!!l.song && s.gone.includes(l.song.file)} />)}
      {rec && <i className="tl-take" ref={rec} />}
    </div>
  );
}

function Block({ l, x, bw, box, phone, on, missing }: { l: Layer; x: Part; bw: number; box: React.RefObject<HTMLDivElement | null>; phone: boolean; on: boolean; missing: boolean }) {
  const moved = useRef(false), wave = useRef<HTMLCanvasElement>(null), k = bw / BAR, song = l.kind === "song", grid = song ? BEAT : BAR, { changed, piece: { bpm } } = useStudio();
  useEffect(() => { if (song && wave.current) drawWave(wave.current, l, x.from, secondsOf(l, x.len), "#0d0d0f"); }, [song, l, x.from, x.len, bw, changed, bpm]);
  const down = (e: React.PointerEvent) => {
    moved.current = false;
    // A finger scrolls the bars. Only the block that is picked follows it.
    if (e.button || (e.pointerType !== "mouse" && !on)) return;
    const end = !!(e.target as Element).closest("[data-end]"), r = box.current!.getBoundingClientRect(), x0 = e.clientX - r.left + box.current!.scrollLeft, tag = gesture(), { at, len } = x;
    follow(e, box.current!, (px) => {
      const d = Math.round((px - x0) / k / grid) * grid;
      if (!moved.current) { moved.current = true; studio.set({ layer: l.id, part: x.id }); }
      if (end) studio.setPart(x.id, { len: clamp(len + d, grid, Math.min(MOST_BARS * BAR - at, song ? songRoom(l, x) : Infinity)) }, tag); else studio.setPart(x.id, { at: clamp(at + d, 0, MOST_BARS * BAR - len) }, tag);
    });
  };
  const bar = Math.floor(x.at / BAR) + 1, last = Math.ceil((x.at + x.len) / BAR);
  return (
    <button type="button" className="blk" data-on={on || undefined} data-missing={missing || undefined} style={{ left: x.at * k, width: x.len * k - 1 }} aria-label={w(last > bar ? "Block, bar {from} to {to}" : "Block, bar {from}", { from: bar, to: last })} onPointerDown={down}
      onClick={() => { if (moved.current) return; if (phone) studio.set({ layer: l.id, part: x.id, open: false }); else studio.pick(l.id, x.id); }}
      onKeyDown={(e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); if (e.shiftKey) studio.setPart(x.id, { len: Math.max(grid, x.len + d * grid) }); else studio.setPart(x.id, { at: x.at + d * grid }); }}>
      {song ? <><canvas ref={wave} /><span>{missing ? w("Add the file again") : l.song!.name}</span></> : <Shape notes={x.notes} loop={x.loop} len={x.len} drums={l.kind === "drums"} />}
      {!song && Array.from({ length: Math.max(0, Math.ceil(x.len / x.loop) - 1) }, (_, i) => <i key={i} style={{ left: (i + 1) * x.loop * k }} />)}
      <b data-end="" />
    </button>
  );
}
/** A song can't go on for longer than it is. */
export const songRoom = (l: Layer, x: Part) => Math.max(BEAT, Math.floor((l.song!.seconds - x.from) / secondsOf(l, BEAT)) * BEAT);
