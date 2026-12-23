import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { BEAT, END, barOf, barsOf, clamp, free, heard, type Layer, type Part } from "../model";
import { nameOf, studio, useStudio } from "../studio";
import { blockActs, cycling, layerActs } from "./acts";
import { Btn, CMD, Icon, Menu, Shape, iconOf, drawWave, follow, gesture, hue, point, secondsOf, sideOf, under, useFrame, usePhone } from "./ui";
import { w } from "@/content/say";

/*
  THE LAYERS
  One row each, laid along the bars. A tap on empty ground makes a block, a drag
  moves it, and dragging its end makes it go on for longer.
*/
type Rect = [x0: number, y0: number, x1: number, y1: number];
type Opens = { add: () => void; marks: () => void; plan: () => void };
/** The song: what can be done to it on top, and the layers themselves under that. */
export function Song(opens: Opens) {
  const phone = usePhone();
  return <section className="song" aria-label={w("The song")}>{!phone && <SongBar {...opens} />}<Layers /></section>;
}
/** Everything here works on the block that is picked, or on all of them if several are. */
function SongBar({ add, marks, plan }: Opens) {
  const s = useStudio(), x = studio.part, B = barOf(s.piece), n = s.many.length, off = !studio.chosen.length, [menu, setMenu] = useState<ReturnType<typeof under> | null>(null), ids = new Set(studio.chosen), quiet = !off && s.piece.layers.every((l) => l.parts.every((q) => !ids.has(q.id) || q.mute));
  const from = x ? Math.floor(x.at / B) + 1 : 0, to = x ? Math.ceil((x.at + x.len) / B) : 0;
  return (
    <div className="song-bar">
      <Btn icon="add" label={w("Add a layer")} words={w("Add a layer")} className="tl-add" aria-haspopup="dialog" onClick={add} />
      <div className="song-acts" role="group" aria-label={n > 1 ? w("Picked blocks") : w("This block")}>
        <p>{n > 1 ? w("{n} blocks", { n }) : !x ? w("No block picked") : to > from ? w("Bars {a} to {b}", { a: from, b: to }) : w("Bar {n}", { n: from })}</p>
        <Btn icon="copy" label={w("Put a copy straight after")} words={w("Duplicate")} keys={`${CMD}D`} disabled={off} onClick={() => studio.copyPart()} />
        <Btn icon="cut" label={w("Cut it in two at the line")} words={w("Split")} keys="S" disabled={off || n > 1} onClick={() => studio.split()} />
        <Btn icon="hush" label={quiet ? w("Let it sound again") : w("Silence it")} words={w("Mute")} keys="M" on={quiet} disabled={off} onClick={() => studio.mutePart()} />
        <Btn icon="cycle" className="ed-cycle" label={cycling(s) ? w("Stop repeating this block") : w("Play only this block, again and again")} words={w("Loop")} on={cycling(s)} disabled={off || n > 1} onClick={() => studio.cycle()} />
        <Btn icon="bin" label={w("Delete it")} words={w("Delete")} keys="Del" disabled={off} onClick={() => studio.dropPart()} />
        <Btn icon="more" className="song-more" label={w("More for this block")} aria-haspopup="menu" disabled={off} onClick={(e) => setMenu(under(e.currentTarget))} />
      </div>
      <div className="song-plan">
        <Btn icon="flag" label={w("Names over the bars, such as verse and chorus")} words={w("Sections")} aria-haspopup="dialog" onClick={marks} />
        <Btn icon="song_plan" className="tl-plan" label={w("Lay it out as a song: intro, verses and choruses")} words={w("Song layout")} aria-haspopup="dialog" onClick={plan} />
      </div>
      {menu && <Menu at={menu} label={w("Block")} acts={blockActs(s)} close={() => setMenu(null)} />}
    </div>
  );
}
function Layers() {
  const s = useStudio(), phone = usePhone(), { piece } = s, on = heard(piece), all = barsOf(piece), B = barOf(piece), most = Math.floor(END / B);
  const box = useRef<HTMLDivElement>(null), line = useRef<HTMLElement>(null), take = useRef<HTMLElement>(null), meters = useRef(new Map<number, HTMLElement>()), levels = useRef(new Map<number, number>()), hands = useRef(0);
  const [view, setView] = useState(0), [zoom, setZoom] = useState(0), [fit, setFit] = useState(16), [rect, setRect] = useState<Rect | null>(null), [menu, setMenu] = useState<ReturnType<typeof point> | null>(null), [head, setHead] = useState<{ id: number; at: ReturnType<typeof point> } | null>(null), [high, setHigh] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!, size = () => { setView(Math.max(0, el.clientWidth - sideOf(el))); setHigh(el.clientHeight); };
    size(); const o = new ResizeObserver(size); o.observe(el); return () => o.disconnect();
  }, [phone]);
  // A piece opens with all of it in view. After that the size only changes when asked.
  useLayoutEffect(() => { setFit(Math.max(8, barsOf(studio.s.piece) + 2)); setZoom(0); if (box.current) box.current.scrollLeft = 0; }, [s.opened]);
  const bw = clamp(Math.floor((view / fit) * 1.4 ** zoom), phone ? 34 : 16, 220), bars = clamp(Math.max(all + 4, Math.ceil(view / bw), 8), 1, most), every = bw >= 40 ? 1 : bw >= 22 ? 2 : 4;

  useFrame((t) => {
    const el = box.current!, x = (Math.max(0, t) / B) * bw;
    line.current!.style.translate = `${x.toFixed(1)}px 0`;
    if (take.current) { const from = (studio.player.spot / B) * bw; take.current.style.left = `${from}px`; take.current.style.width = `${Math.max(0, x - from)}px`; }
    if (s.playing && performance.now() - hands.current > 2500 && (x < el.scrollLeft || x > el.scrollLeft + view - 16)) el.scrollLeft = Math.max(0, x - view * 0.08);
    for (const [id, m] of meters.current) { const v = Math.max(studio.player.level(id), (levels.current.get(id) ?? 0) * 0.9); levels.current.set(id, v); m.style.scale = `${Math.min(1, v ** 0.6).toFixed(3)} 1`; }
  });
  const loop = s.loop ? s.range ?? [0, Math.max(1, all) * B] as [number, number] : null;
  const edge = (e: React.PointerEvent, side: 0 | 1) => {
    e.stopPropagation(); if (!loop) return;
    follow(e, box.current!, (x) => { const bar = clamp(Math.round((x - sideOf(box.current!)) / bw), 0, bars) * B, r = [...loop] as [number, number]; r[side] = side ? Math.max(r[0] + B, bar) : Math.min(r[1] - B, bar); studio.set({ range: r }); });
  };
  const seek = (e: React.PointerEvent) => {
    if (e.button) return;
    const to = (x: number) => { const t = clamp(Math.round((((x - sideOf(box.current!)) / bw) * B) / BEAT) * BEAT, 0, bars * B); if (t !== last) { last = t; studio.seek(t); } };
    let last = -1; const r = box.current!.getBoundingClientRect(); to(e.clientX - r.left + box.current!.scrollLeft); follow(e, box.current!, to);
  };
  // Shift and a drag over the bars picks every block it touches.
  const frame = (e: React.PointerEvent) => {
    hands.current = performance.now();
    if (!e.shiftKey || e.button || e.pointerType !== "mouse" || !(e.target as Element).matches(".tl-lane")) return;
    e.preventDefault(); const el = box.current!, b = el.getBoundingClientRect(), side = sideOf(el), x0 = e.clientX - b.left + el.scrollLeft, y0 = e.clientY - b.top + el.scrollTop, rows = [...el.querySelectorAll<HTMLElement>("[data-layer]")]; let got: number[] = [];
    follow({ ...e, currentTarget: el } as unknown as React.PointerEvent, el, (x, y) => {
      const r: Rect = [Math.max(side, Math.min(x0, x)), Math.min(y0, y), Math.max(x0, x), Math.max(y0, y)]; setRect(r); const a = ((r[0] - side) / bw) * B, z = ((r[2] - side) / bw) * B;
      got = rows.filter((q) => q.offsetTop < r[3] && q.offsetTop + q.offsetHeight > r[1]).flatMap((q) => piece.layers.find((l) => l.id === +q.dataset.layer!)?.parts.filter((o) => o.at < z && o.at + o.len > a).map((o) => o.id) ?? []); if (got.join() !== studio.s.many.join()) studio.set({ many: got });
    }, (moved) => { setRect(null); swallow.current = moved; if (moved) { studio.choose(got); setTimeout(() => { swallow.current = false; }); } });
  };
  const swallow = useRef(false), secs = piece.marks ?? [], end = Math.max(all, 1) * B;
  // The rows share the height there is, so a short piece is easy to hit and a long one still fits.
  const rows = Math.max(4, piece.layers.length + (s.tape ? 1 : 0)), row = phone && innerHeight <= 540 ? undefined : clamp(Math.floor((high - (secs.length ? 52 : 30) - (phone ? 12 : 0)) / rows), phone ? 64 : 44, 80), led = head && piece.layers.find((l) => l.id === head.id);

  return (
    <div className="tl" role="group" aria-label={w("Layers")} ref={box} data-lenis-prevent="" data-marks={secs.length > 0 || undefined} style={{ "--w": `${bw}px`, "--bars": bars, "--four": B === BEAT * 4 ? 4 : 2, ...(row && { "--row": `${row}px` }) } as CSSProperties} onWheel={() => { hands.current = performance.now(); }} onPointerDown={frame} onClickCapture={(e) => { if (swallow.current) { swallow.current = false; e.stopPropagation(); } }}>
      <div className="tl-row tl-top">
        <div className="tl-head" data-side="">
          {!phone && <span>{w(piece.layers.length === 1 ? "{n} layer" : "{n} layers", { n: piece.layers.length })}</span>}
          <Btn icon="less" label={w("Show more bars")} disabled={bw <= (phone ? 34 : 16)} onClick={() => setZoom(zoom - 1)} /><Btn icon="add" label={w("Show fewer bars")} disabled={bw >= 220} onClick={() => setZoom(zoom + 1)} />
        </div>
        <div className="tl-ruler" role="slider" tabIndex={0} aria-label={w("Place in the piece, in bars")} aria-valuemin={1} aria-valuemax={bars} aria-valuenow={Math.floor(studio.player.spot / B) + 1} onPointerDown={seek}
          onKeyDown={(e) => { const d = { ArrowRight: B, ArrowLeft: -B, Home: -1e9 }[e.key]; if (d) { e.preventDefault(); studio.seek(clamp(Math.floor(studio.player.tick() / B) * B + d, 0, bars * B)); } }}>
          {Array.from({ length: Math.ceil(bars / every) }, (_, i) => <span key={i} style={{ left: i * every * bw }}>{i * every + 1}</span>)}
          {loop && <div className="tl-loop" style={{ left: (loop[0] / B) * bw, width: ((loop[1] - loop[0]) / B) * bw }}><i onPointerDown={(e) => edge(e, 0)} /><i onPointerDown={(e) => edge(e, 1)} /></div>}
          {secs.map((m, i) => { const to = secs[i + 1]?.t ?? Math.max(end, m.t + B); return <button key={m.t} type="button" className="tl-mark" style={{ left: (m.t / B) * bw, width: ((to - m.t) / B) * bw - 1 }} data-tip={w("Go to {name}. Press twice to play only this.", { name: m.name })} onPointerDown={(e) => e.stopPropagation()} onClick={() => studio.seek(m.t)} onDoubleClick={() => { studio.set({ loop: true, range: [m.t, to] }); if (!studio.s.playing) studio.player.play(m.t); }}><span>{m.name}</span></button>; })}
        </div>
      </div>
      {piece.layers.map((l) => (
        <div className="tl-row" key={l.id} data-layer={l.id} style={hue(l)} data-off={!on(l) || undefined} data-on={(l.id === s.layer && s.open && !s.mix) || undefined}>
          <div className="tl-head" onClick={(e) => { if (e.target === e.currentTarget) studio.pick(l.id); }} onContextMenu={(e) => { if (phone) return; e.preventDefault(); setHead({ id: l.id, at: point(e) }); }}>
            <button type="button" className="tl-name" aria-label={w("{name}, open", { name: nameOf(l) })} onClick={() => studio.pick(l.id)}><Icon name={iconOf(l)} /><span>{nameOf(l)}</span></button>
            <div className="tl-ms">
              <button type="button" aria-pressed={l.mute} aria-label={w("Mute {name}", { name: nameOf(l) })} data-tip={w("Mute")} onClick={() => studio.setLayer(l.id, { mute: !l.mute })}>M</button>
              <button type="button" aria-pressed={l.solo} data-solo="" aria-label={w("Play only {name}", { name: nameOf(l) })} data-tip={w("Solo: hear only this")} onClick={() => studio.setLayer(l.id, { solo: !l.solo })}>S</button>
            </div>
            {!phone && <label className="tl-vol" data-tip={w("Volume")}><i ref={(el) => { if (el) meters.current.set(l.id, el); else meters.current.delete(l.id); }} />
              <input type="range" min={0} max={1} step={0.01} value={l.vol} aria-label={w("Volume of {name}", { name: nameOf(l) })} style={{ "--p": l.vol } as CSSProperties} onChange={(e) => studio.setLayer(l.id, { vol: +e.target.value }, "vol")} onDoubleClick={() => studio.setLayer(l.id, { vol: 0.75 })} /></label>}
            {!phone && <Btn icon="more" className="tl-more" label={w("More for {name}", { name: nameOf(l) })} aria-haspopup="menu" onClick={(e) => setHead({ id: l.id, at: under(e.currentTarget) })} />}
          </div>
          <Lane l={l} bw={bw} B={B} bars={bars} box={box} phone={phone} rec={s.rec === "on" && !s.tape && l.id === s.layer ? take : null} menu={(e) => setMenu(point(e))} />
        </div>
      ))}
      {s.tape && <Taking take={take} />}
      {rect && <i className="tl-rect" style={{ left: rect[0], top: rect[1], width: rect[2] - rect[0], height: rect[3] - rect[1] }} />}
      <i className="tl-line" ref={line} data-rec={s.rec === "on" || undefined} />
      {menu && <Menu at={menu} label={w("Block")} acts={blockActs(s)} close={() => setMenu(null)} />}
      {head && led && <Menu at={head.at} label={nameOf(led)} acts={layerActs(s, led)} close={() => setHead(null)} />}
    </div>
  );
}

/** The layer a recording is about to become. */
function Taking({ take }: { take: React.RefObject<HTMLElement | null> }) {
  const row = useRef<HTMLDivElement>(null); useEffect(() => { row.current?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, []);
  return <div className="tl-row" data-taking="" ref={row}><div className="tl-head"><span className="tl-name"><Icon name="mic" /><span>{w("New recording")}</span></span></div><div className="tl-lane" data-song=""><i className="tl-take" ref={take} /></div></div>;
}
function Lane({ l, bw, B, bars, box, phone, rec, menu }: { l: Layer; bw: number; B: number; bars: number; box: React.RefObject<HTMLDivElement | null>; phone: boolean; rec: React.RefObject<HTMLElement | null> | null; menu: (e: React.MouseEvent) => void }) {
  const s = useStudio(), ghost = useRef<HTMLElement>(null), song = l.kind === "song";
  const barAt = (e: React.PointerEvent | React.MouseEvent) => Math.floor((e.clientX - (e.currentTarget as HTMLElement).getBoundingClientRect().left) / bw);
  const hover = (e: React.PointerEvent) => {
    const g = ghost.current; if (!g || e.pointerType !== "mouse") return;
    const bar = barAt(e), show = !e.buttons && !e.shiftKey && e.target === e.currentTarget && bar < bars && free(l, bar * B, (bar + 1) * B);
    g.style.opacity = show ? "1" : "0"; if (show) g.style.left = `${bar * bw}px`;
  };
  return (
    <div className="tl-lane" data-song={song || undefined} onPointerMove={song ? undefined : hover} onPointerLeave={() => { if (ghost.current) ghost.current.style.opacity = "0"; }}
      onClick={(e) => { if (e.target !== e.currentTarget || e.shiftKey) return; if (s.many.length) studio.set({ many: [] }); else if (!song) studio.addPart(l.id, barAt(e)); }}>
      {!song && <i className="tl-ghost" ref={ghost}>+</i>}
      {!l.parts.length && !song && <p>{phone ? w("Tap here for a block") : w("Press anywhere here to add a block")}</p>}
      {l.parts.map((x) => <Block key={x.id} l={l} x={x} bw={bw} B={B} box={box} phone={phone} on={s.many.length ? s.many.includes(x.id) : x.id === s.part} missing={!!l.song && s.gone.includes(l.song.file)} menu={menu} />)}
      {rec && <i className="tl-take" ref={rec} />}
    </div>
  );
}

function Block({ l, x, bw, B, box, phone, on, missing, menu }: { l: Layer; x: Part; bw: number; B: number; box: React.RefObject<HTMLDivElement | null>; phone: boolean; on: boolean; missing: boolean; menu: (e: React.MouseEvent) => void }) {
  const moved = useRef(false), wave = useRef<HTMLCanvasElement>(null), k = bw / B, song = l.kind === "song", grid = song ? BEAT : B, { changed, piece: { bpm }, many } = useStudio();
  useEffect(() => { if (song && wave.current) drawWave(wave.current, l, x.from, secondsOf(l, x.len), "#0d0d0f"); }, [song, l, x.from, x.len, bw, changed, bpm]);
  const down = (e: React.PointerEvent) => {
    moved.current = false;
    // A finger scrolls the bars. Only the block that is picked follows it.
    if (e.button || e.shiftKey || (e.pointerType !== "mouse" && !on)) return;
    const end = !!(e.target as Element).closest("[data-end]"), r = box.current!.getBoundingClientRect(), x0 = e.clientX - r.left + box.current!.scrollLeft, tag = gesture(), { at, len } = x, group = many.includes(x.id) && !end;
    const was = new Map(group ? studio.s.piece.layers.flatMap((q) => q.parts.filter((o) => many.includes(o.id)).map((o) => [o.id, o.at] as const)) : []), lowest = Math.min(...was.values()), step = group && studio.s.piece.layers.some((q) => q.kind !== "song" && q.parts.some((o) => was.has(o.id))) ? B : grid;
    follow(e, box.current!, (px) => {
      const d = Math.round((px - x0) / k / step) * step;
      if (!moved.current) { moved.current = true; if (!group) studio.set({ layer: l.id, part: x.id, many: [] }); }
      if (group) studio.shiftParts(Math.max(d, -lowest), was, tag);
      else if (end) studio.setPart(x.id, { len: clamp(len + d, grid, Math.min(END - at, song ? songRoom(l, x) : Infinity)) }, tag); else studio.setPart(x.id, { at: clamp(at + d, 0, END - len) }, tag);
    });
  };
  const click = (e: React.MouseEvent) => {
    if (moved.current) return;
    if (e.shiftKey && !phone) { const now = studio.chosen; studio.choose(now.includes(x.id) ? now.filter((id) => id !== x.id) : [...now, x.id]); return; }
    if (phone) studio.set({ layer: l.id, part: x.id, many: [], open: false }); else studio.pick(l.id, x.id);
  };
  const bar = Math.floor(x.at / B) + 1, last = Math.ceil((x.at + x.len) / B);
  return (
    <button type="button" className="blk" data-on={on || undefined} data-missing={missing || undefined} data-mute={x.mute || undefined} style={{ left: x.at * k, width: x.len * k - 1 }} aria-label={w(last > bar ? "Block, bar {from} to {to}" : "Block, bar {from}", { from: bar, to: last })} onPointerDown={down} onClick={click}
      onContextMenu={(e) => { if (phone) return; e.preventDefault(); if (!many.includes(x.id)) studio.pick(l.id, x.id); menu(e); }}
      onKeyDown={(e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); if (e.shiftKey) studio.setPart(x.id, { len: Math.max(grid, x.len + d * grid) }); else studio.setPart(x.id, { at: x.at + d * grid }); }}>
      <span>{missing ? w("Add the file again") : nameOf(l)}</span>
      {song ? <canvas ref={wave} /> : <Shape notes={x.notes} loop={x.loop} len={x.len} drums={l.kind === "drums"} />}
      {!song && Array.from({ length: Math.max(0, Math.ceil(x.len / x.loop) - 1) }, (_, i) => <i key={i} style={{ left: (i + 1) * x.loop * k }} />)}
      {(x.in || x.out) && <svg className="blk-fade" viewBox={`0 0 ${x.len} 1`} preserveAspectRatio="none" aria-hidden="true"><path d={`M0 0H${x.in ?? 0}L0 1zM${x.len} 0V1L${x.len - (x.out ?? 0)} 0z`} /></svg>}
      {(x.link || x.mute) && x.len * k > 26 && <em>{x.link && <Icon name="link" />}{x.mute && <Icon name="hush" />}</em>}
      <b data-end="" />
    </button>
  );
}
/** A song can't go on for longer than it is. */
export const songRoom = (l: Layer, x: Part) => Math.max(BEAT, Math.floor((l.song!.seconds - x.from) / secondsOf(l, BEAT)) * BEAT);
