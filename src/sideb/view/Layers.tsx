import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { BEAT, END, STEP, barOf, barsOf, clamp, free, heard, type Layer, type Part } from "../model";
import { moveClips, sizeClips } from "../clips";
import { nameOf, store, studio, useStudio } from "../studio";
import { clipActs, keyFor, layerActs } from "./acts";
import { Energy } from "./Energy";
import { Btn, Icon, Menu, Shape, iconOf, drawWave, follow, gesture, hue, point, secondsOf, sideOf, under, useFrame, usePhone } from "./ui";
import { w } from "@/content/say";

/*
  THE TRACKS
  One row each, laid along the bars, and everything on them follows the hand the
  way it does in other studios. A clip moves along the bars and from track to
  track, both of its ends can be pulled, and what it is put on makes room. The
  tool in the top bar decides what a press does.
*/
type Rect = [x0: number, y0: number, x1: number, y1: number];
/** The narrowest and widest a bar, a row and the names can be. */
const ROW = [34, 140] as const, SIDE = [150, 380] as const;

export function Song({ add }: { add: () => void }) { return <section className="song" aria-label={w("The song")}><Tracks add={add} /></section>; }

function Tracks({ add }: { add: () => void }) {
  const s = useStudio(), phone = usePhone(), { piece, zoom } = s, on = heard(piece), all = barsOf(piece), B = barOf(piece), most = Math.floor(END / B);
  const box = useRef<HTMLDivElement>(null), line = useRef<HTMLElement>(null), take = useRef<HTMLElement>(null), meters = useRef(new Map<number, HTMLElement>()), levels = useRef(new Map<number, number>()), hands = useRef(0), dragged = useRef(false);
  const [view, setView] = useState(0), [fit, setFit] = useState(16), [rect, setRect] = useState<Rect | null>(null), [menu, setMenu] = useState<ReturnType<typeof point> | null>(null), [head, setHead] = useState<{ id: number; at: ReturnType<typeof point> } | null>(null), [high, setHigh] = useState(0), [naming, setNaming] = useState<number | null>(null), [lift, setLift] = useState<number | null>(null);
  const [side, setSide] = useState<number | null>(null), [tall, setTall] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = box.current!, size = () => { setView(Math.max(0, el.clientWidth - sideOf(el))); setHigh(el.clientHeight); };
    size(); const o = new ResizeObserver(size); o.observe(el); return () => o.disconnect();
  }, [phone, side]);
  useEffect(() => { const read = () => { setSide(+store.get("side")! || null); setTall(+store.get("rows")! || null); }; read(); addEventListener("sideb-desk", read); return () => removeEventListener("sideb-desk", read); }, []);
  // A piece opens with all of it in view. After that the size only changes when asked.
  useLayoutEffect(() => { setFit(Math.max(8, barsOf(studio.s.piece) + 2)); studio.set({ zoom: 0 }); if (box.current) box.current.scrollLeft = 0; }, [s.opened, s.whole]);
  const wide = (z: number) => clamp(Math.floor((view / fit) * 1.25 ** z), phone ? 34 : 12, 480), bw = wide(zoom), bars = clamp(Math.max(all + 4, Math.ceil(view / bw), 8), 1, most), every = bw >= 40 ? 1 : bw >= 22 ? 2 : bw >= 14 ? 4 : 8;
  const ends = useRef({ bw, view, fit, wide }); ends.current = { bw, view, fit, wide };
  // The wheel with Ctrl held looks closer, at the place under the pointer.
  useEffect(() => {
    const el = box.current!, wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const was = ends.current.bw, at = e.clientX - el.getBoundingClientRect().left - sideOf(el), place = (el.scrollLeft + at) / was, z = studio.s.zoom + (e.deltaY < 0 ? 1 : -1), now = ends.current.wide(z);
      if (now === was) return; studio.set({ zoom: z }); requestAnimationFrame(() => { el.scrollLeft = place * now - at; });
    };
    el.addEventListener("wheel", wheel, { passive: false }); return () => el.removeEventListener("wheel", wheel);
  }, []);

  useFrame((t) => {
    const el = box.current!, x = (Math.max(0, t) / B) * bw;
    line.current!.style.translate = `${x.toFixed(1)}px 0`;
    if (take.current) { const from = (studio.player.spot / B) * bw; take.current.style.left = `${from}px`; take.current.style.width = `${Math.max(0, x - from)}px`; }
    if (s.playing && performance.now() - hands.current > 2500 && (x < el.scrollLeft || x > el.scrollLeft + view - 16)) el.scrollLeft = Math.max(0, x - view * 0.08);
    for (const [id, m] of meters.current) { const v = Math.max(studio.player.level(id), (levels.current.get(id) ?? 0) * 0.9); levels.current.set(id, v); m.style.scale = `${Math.min(1, v ** 0.6).toFixed(3)} 1`; }
  });
  const tickAt = (x: number, snap: number) => clamp(Math.round((((x - sideOf(box.current!)) / bw) * B) / snap) * snap, 0, bars * B);
  const loop = s.loop ? s.range ?? [0, Math.max(1, all) * B] as [number, number] : null;
  /** Pulls an end of the loop, moves all of it, or draws a new one where there was none. */
  const cycle = (e: React.PointerEvent, what: 0 | 1 | "all" | "new") => {
    e.stopPropagation(); if (e.button) return; const r0 = box.current!.getBoundingClientRect(), x0 = tickAt(e.clientX - r0.left + box.current!.scrollLeft, B), was = loop ?? [x0, x0 + B] as [number, number], snap = bw > 160 ? BEAT : B;
    follow(e, box.current!, (x) => {
      const t = tickAt(x, snap); if (what === "new") { if (t !== x0) studio.set({ loop: true, range: [Math.min(t, x0), Math.max(t, x0)] }); return; }
      if (what === "all") { const d = clamp(t - x0, -was[0], END - was[1]); studio.set({ range: [was[0] + d, was[1] + d] }); return; }
      const r = [...(studio.s.range ?? was)] as [number, number]; r[what] = what ? Math.max(r[0] + snap, t) : Math.min(r[1] - snap, t); studio.set({ range: r });
    }, (moved) => { if (!moved && (what === "all" || what === "new")) studio.set({ loop: !studio.s.loop }); });
  };
  const seek = (e: React.PointerEvent) => {
    if (e.button) return; let last = -1;
    const to = (x: number) => { const t = tickAt(x, bw > 160 ? STEP : BEAT); if (t !== last) { last = t; studio.seek(t); } };
    const r = box.current!.getBoundingClientRect(); to(e.clientX - r.left + box.current!.scrollLeft); follow(e, box.current!, to);
  };
  const rowsOf = () => [...box.current!.querySelectorAll<HTMLElement>(".tl-row[data-layer]")];
  /** A drag over empty ground picks every clip it touches. */
  const frame = (e: React.PointerEvent, l: Layer) => {
    const el = box.current!, b = el.getBoundingClientRect(), start = sideOf(el), x0 = e.clientX - b.left + el.scrollLeft, y0 = e.clientY - b.top + el.scrollTop, rows = rowsOf(), had = e.shiftKey ? studio.chosen : []; let got: number[] = had;
    follow(e, el, (x, y) => {
      const r: Rect = [Math.max(start, Math.min(x0, x)), Math.min(y0, y), Math.max(x0, x), Math.max(y0, y)]; setRect(r); const a = ((r[0] - start) / bw) * B, z = ((r[2] - start) / bw) * B;
      got = [...new Set([...had, ...rows.filter((q) => q.offsetTop < r[3] && q.offsetTop + q.offsetHeight > r[1]).flatMap((q) => studio.s.piece.layers.find((o) => o.id === +q.dataset.layer!)?.parts.filter((o) => o.at < z && o.at + o.len > a).map((o) => o.id) ?? [])])]; if (got.join() !== studio.s.many.join()) studio.set({ many: got });
    }, (moved) => { setRect(null); if (moved) studio.choose(got); else if (!e.shiftKey) studio.select(l.id); });
  };
  /** A track is carried up or down by its name. */
  const carry = (e: React.PointerEvent, id: number) => {
    if (e.button || phone || e.pointerType !== "mouse" || (e.target as Element).closest("button:not(.tl-name), input, i")) return; dragged.current = false; const tag = gesture();
    follow(e, box.current!, (_, y) => { dragged.current = true; setLift(id); const rows = rowsOf(), to = rows.findIndex((r) => y < r.offsetTop + r.offsetHeight); studio.placeLayer(id, to < 0 ? rows.length - 1 : to, tag); }, () => { setLift(null); setTimeout(() => { dragged.current = false; }); });
  };
  /** The names get wider, or the rows taller. */
  const pull = (e: React.PointerEvent, what: "side" | "rows") => {
    if (e.button) return; e.stopPropagation(); e.preventDefault(); const from = what === "side" ? e.clientX - sideOf(box.current!) : e.clientY - (row ?? 44), [a, z] = what === "side" ? SIDE : ROW, el = e.currentTarget; el.setPointerCapture(e.pointerId);
    const go = (m: PointerEvent) => { const v = Math.round(clamp((what === "side" ? m.clientX : m.clientY) - from, a, z)); (what === "side" ? setSide : setTall)(v); store.set(what, String(v)); }, stop = () => { el.removeEventListener("pointermove", go as EventListener); el.removeEventListener("pointerup", stop); el.removeEventListener("pointercancel", stop); };
    el.addEventListener("pointermove", go as EventListener); el.addEventListener("pointerup", stop); el.addEventListener("pointercancel", stop);
  };
  const plain = (what: "side" | "rows") => { store.set(what, ""); (what === "side" ? setSide : setTall)(null); };
  const secs = piece.marks ?? [], end = Math.max(all, 1) * B;
  // The rows share the height there is, so a short piece is easy to hit and a long one still fits.
  const rows = Math.max(4, piece.layers.length + (s.tape ? 1 : 0)), row = phone && innerHeight <= 540 ? undefined : !phone && tall ? tall : clamp(Math.floor((high - (secs.length ? 58 : 36) - (phone ? 12 : 0) - (s.energy && !phone ? 56 : 0)) / rows), phone ? 64 : 44, 72), led = head && piece.layers.find((l) => l.id === head.id);

  return (
    <div className="tl" role="group" aria-label={w("Tracks")} ref={box} data-lenis-prevent="" data-hand={phone ? undefined : s.hand} data-marks={secs.length > 0 || undefined} data-low={(row !== undefined && row < 42) || undefined} style={{ "--w": `${bw}px`, "--bars": bars, "--four": B === BEAT * 4 ? 4 : 2, ...(row && { "--row": `${row}px` }), ...(side && !phone && { "--side": `${side}px` }) } as CSSProperties} onWheel={() => { hands.current = performance.now(); }} onPointerDown={() => { hands.current = performance.now(); }}>
      <div className="tl-row tl-top">
        <div className="tl-head" data-side="">
          {phone ? <><Btn icon="less" label={w("Show more bars")} disabled={bw <= 34} onClick={() => studio.set({ zoom: zoom - 1 })} /><Btn icon="add" label={w("Show fewer bars")} disabled={bw >= 480} onClick={() => studio.set({ zoom: zoom + 1 })} /></>
            : <><Btn icon="add" className="tl-add" label={w("Add a track")} words={w("Track")} keys={keyFor("track")} aria-haspopup="dialog" onClick={add} /><i className="tl-side" role="separator" aria-orientation="vertical" aria-label={w("Width of the track names")} onPointerDown={(e) => pull(e, "side")} onDoubleClick={() => plain("side")} /></>}
        </div>
        <div className="tl-ruler" role="slider" tabIndex={0} aria-label={w("Place in the piece, in bars")} aria-valuemin={1} aria-valuemax={bars} aria-valuenow={Math.floor(studio.player.spot / B) + 1} onPointerDown={seek}
          onKeyDown={(e) => { const d = { ArrowRight: B, ArrowLeft: -B, Home: -1e9 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); studio.seek(clamp(Math.floor(studio.player.tick() / B) * B + d, 0, bars * B)); } }}>
          {!phone && <i className="tl-cycle" data-tip={w("Drag here to loop some bars. Press to turn the loop on or off.")} onPointerDown={(e) => cycle(e, "new")} />}
          {Array.from({ length: Math.ceil(bars / every) }, (_, i) => <span key={i} style={{ left: i * every * bw }}>{i * every + 1}</span>)}
          {loop && <div className="tl-loop" style={{ left: (loop[0] / B) * bw, width: ((loop[1] - loop[0]) / B) * bw }} onPointerDown={(e) => cycle(e, "all")}><i onPointerDown={(e) => cycle(e, 0)} /><i onPointerDown={(e) => cycle(e, 1)} /></div>}
          {secs.map((m, i) => { const to = secs[i + 1]?.t ?? Math.max(end, m.t + B); return <button key={m.t} type="button" className="tl-mark" style={{ left: (m.t / B) * bw, width: ((to - m.t) / B) * bw - 1 }} data-tip={w("Go to {name}. Press twice to play only this.", { name: m.name })} onPointerDown={(e) => e.stopPropagation()} onClick={() => studio.seek(m.t)} onDoubleClick={() => { studio.set({ loop: true, range: [m.t, to] }); if (!studio.s.playing) studio.player.play(m.t); }}><span>{m.name}</span></button>; })}
        </div>
      </div>
      {s.energy && !phone && <Energy bw={bw} bars={bars} box={box} />}
      {piece.layers.map((l) => (
        <div className="tl-row" key={l.id} data-layer={l.id} style={hue(l)} data-off={!on(l) || undefined} data-on={l.id === s.layer || undefined} data-lift={l.id === lift || undefined}>
          <div className="tl-head" onPointerDown={(e) => carry(e, l.id)} onClick={() => { if (!dragged.current) { if (phone) studio.pick(l.id); else studio.select(l.id); } }} onContextMenu={(e) => { if (phone) return; e.preventDefault(); studio.select(l.id); setHead({ id: l.id, at: point(e) }); }}>
            {naming === l.id ? <span className="tl-name"><Icon name={iconOf(l)} /><input autoFocus aria-label={w("Name of this track")} defaultValue={nameOf(l)} maxLength={24} spellCheck={false} onFocus={(e) => e.target.select()} onBlur={(e) => { const v = e.target.value.trim(); if (v !== nameOf(l)) studio.setLayer(l.id, { name: v || undefined }, "name"); setNaming(null); }} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { e.currentTarget.value = nameOf(l); e.currentTarget.blur(); } }} /></span>
              : <button type="button" className="tl-name" aria-label={phone ? w("{name}, open", { name: nameOf(l) }) : nameOf(l)} aria-pressed={l.id === s.layer} onDoubleClick={() => { if (!phone) setNaming(l.id); }}><Icon name={iconOf(l)} /><span>{nameOf(l)}</span></button>}
            <div className="tl-ms" onClick={(e) => e.stopPropagation()}>
              <button type="button" aria-pressed={l.mute} aria-label={w("Mute {name}", { name: nameOf(l) })} data-tip={w("Mute")} onClick={() => studio.setLayer(l.id, { mute: !l.mute })}>M</button>
              <button type="button" aria-pressed={l.solo} data-solo="" aria-label={w("Play only {name}", { name: nameOf(l) })} data-tip={w("Solo: hear only this")} onClick={() => studio.setLayer(l.id, { solo: !l.solo })}>S</button>
            </div>
            {!phone && <label className="tl-vol" data-tip={w("Volume")} onClick={(e) => e.stopPropagation()}><i ref={(el) => { if (el) meters.current.set(l.id, el); else meters.current.delete(l.id); }} />
              <input type="range" min={0} max={1} step={0.01} value={l.vol} aria-label={w("Volume of {name}", { name: nameOf(l) })} style={{ "--p": l.vol } as CSSProperties} onChange={(e) => studio.setLayer(l.id, { vol: +e.target.value }, "vol")} onDoubleClick={() => studio.setLayer(l.id, { vol: 0.75 })} /></label>}
            {!phone && <Btn icon="more" className="tl-more" label={w("More for {name}", { name: nameOf(l) })} aria-haspopup="menu" onClick={(e) => { e.stopPropagation(); studio.select(l.id); setHead({ id: l.id, at: under(e.currentTarget) }); }} />}
            {!phone && <i className="tl-tall" role="separator" aria-orientation="horizontal" aria-label={w("Height of the tracks")} onPointerDown={(e) => pull(e, "rows")} onDoubleClick={() => plain("rows")} />}
          </div>
          <Lane l={l} bw={bw} B={B} bars={bars} box={box} phone={phone} frame={frame} rec={s.rec === "on" && !s.tape && l.id === s.layer ? take : null} menu={setMenu} />
        </div>
      ))}
      {s.tape && <Taking take={take} />}
      {rect && <i className="tl-rect" style={{ left: rect[0], top: rect[1], width: rect[2] - rect[0], height: rect[3] - rect[1] }} />}
      <i className="tl-line" ref={line} data-rec={s.rec === "on" || undefined} />
      {menu && <Menu at={menu} label={w("Clip")} acts={clipActs(s)} close={() => setMenu(null)} />}
      {head && led && <Menu at={head.at} label={nameOf(led)} acts={layerActs(s, led, () => setNaming(led.id))} close={() => setHead(null)} />}
    </div>
  );
}

/** The track a recording is about to become. */
function Taking({ take }: { take: React.RefObject<HTMLElement | null> }) {
  const row = useRef<HTMLDivElement>(null); useEffect(() => { row.current?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, []);
  return <div className="tl-row" data-taking="" ref={row}><div className="tl-head"><span className="tl-name"><Icon name="mic" /><span>{w("New recording")}</span></span></div><div className="tl-lane" data-song=""><i className="tl-take" ref={take} /></div></div>;
}
/** What a clip lands on. Closer up, the steps get smaller, unless someone chose one. */
const stepOf = (l: Layer, bw: number, B: number) => { const { grid } = studio.s; return grid > 0 ? grid : grid < 0 ? B : bw >= 320 ? STEP : bw >= 150 || (l.kind === "song" && bw >= 40) ? BEAT : B; };
/** Every clip the pointer passes over is deleted, or silenced. */
function sweep(e: React.PointerEvent, box: HTMLElement, hand: "erase" | "hush") {
  e.preventDefault(); const tag = gesture(), seen = new Set<number>(); let mute: boolean | null = null;
  const touch = (el: Element | null) => {
    const id = +(el?.closest<HTMLElement>(".blk")?.dataset.part ?? 0); if (!id || seen.has(id)) return; seen.add(id); const x = studio.s.piece.layers.flatMap((l) => l.parts).find((q) => q.id === id); if (!x) return; mute ??= !x.mute;
    studio.edit((p) => ({ ...p, layers: p.layers.map((l) => (l.parts.some((q) => q.id === id) ? { ...l, parts: hand === "erase" ? l.parts.filter((q) => q.id !== id) : l.parts.map((q) => (q.id === id ? { ...q, mute: mute || undefined } : q)) } : l)) }), tag);
  };
  touch(e.target as Element); const go = (m: PointerEvent) => touch(document.elementFromPoint(m.clientX, m.clientY)), stop = () => { removeEventListener("pointermove", go); removeEventListener("pointerup", stop); removeEventListener("pointercancel", stop); }; void box;
  addEventListener("pointermove", go); addEventListener("pointerup", stop); addEventListener("pointercancel", stop);
}

type LaneProps = { l: Layer; bw: number; B: number; bars: number; box: React.RefObject<HTMLDivElement | null>; phone: boolean; rec: React.RefObject<HTMLElement | null> | null; frame: (e: React.PointerEvent, l: Layer) => void; menu: (at: ReturnType<typeof point>) => void };
function Lane({ l, bw, B, bars, box, phone, rec, frame, menu }: LaneProps) {
  const s = useStudio(), ghost = useRef<HTMLElement>(null), song = l.kind === "song", step = stepOf(l, bw, B), draws = !song && s.hand === "draw" && !phone;
  const at = (e: { clientX: number; currentTarget: EventTarget }, snap: number) => Math.floor(((e.clientX - (e.currentTarget as HTMLElement).getBoundingClientRect().left) / bw) * B / snap) * snap;
  const hover = (e: React.PointerEvent) => {
    const g = ghost.current; if (!g || e.pointerType !== "mouse" || e.buttons) return; const t = at(e, step), show = e.target === e.currentTarget && t < bars * B && free(l, t, t + Math.max(step, STEP));
    g.style.opacity = show ? "1" : "0"; if (show) { g.style.left = `${(t / B) * bw}px`; g.style.width = `${(Math.max(step, BEAT) / B) * bw - 1}px`; }
  };
  const down = (e: React.PointerEvent) => {
    if (e.target !== e.currentTarget || e.button || e.pointerType !== "mouse" || phone) return;
    if (s.hand === "erase" || s.hand === "hush") return sweep(e, box.current!, s.hand);
    if (!draws) return frame(e, l);
    // A new clip is as long as the drag. A single press makes one bar, or whatever fits.
    const from = at(e, step), room = Math.min(END, ...l.parts.filter((x) => x.at > from).map((x) => x.at)) - from, g = ghost.current!; if (!free(l, from, from + STEP)) return; let len = Math.min(room, Math.max(step, B)); g.style.opacity = "1";
    const show = () => { g.style.left = `${(from / B) * bw}px`; g.style.width = `${(len / B) * bw - 1}px`; }; show();
    follow(e, box.current!, (x) => { const t = ((x - sideOf(box.current!)) / bw) * B; len = clamp(Math.ceil((t - from) / step) * step, step, room); show(); }, () => { g.style.opacity = "0"; studio.drawPart(l.id, from, len); });
  };
  return (
    <div className="tl-lane" data-song={song || undefined} onPointerDown={down} onPointerMove={draws ? hover : undefined} onPointerLeave={() => { if (ghost.current) ghost.current.style.opacity = "0"; }}
      onClick={(e) => { if (e.target !== e.currentTarget) return; if (phone) { if (s.many.length) studio.set({ many: [] }); else if (!song) studio.addPart(l.id, Math.floor(at(e, B) / B)); } }}
      onDoubleClick={(e) => { if (e.target === e.currentTarget && !phone && !song && s.hand === "pick") studio.addPart(l.id, Math.floor(at(e, B) / B)); }}
      onContextMenu={(e) => { if (phone || e.target !== e.currentTarget) return; e.preventDefault(); }}>
      {draws && <i className="tl-ghost" ref={ghost} />}
      {!l.parts.length && !song && <p>{phone ? w("Tap here for a clip") : w("Press twice anywhere here for a new clip")}</p>}
      {l.parts.map((x) => <Block key={x.id} l={l} x={x} bw={bw} B={B} step={step} box={box} phone={phone} on={s.many.length ? s.many.includes(x.id) : x.id === s.part && l.id === s.layer} missing={!!l.song && s.gone.includes(l.song.file)} menu={menu} />)}
      {rec && <i className="tl-take" ref={rec} />}
    </div>
  );
}

function Block({ l, x, bw, B, step, box, phone, on, missing, menu }: { l: Layer; x: Part; bw: number; B: number; step: number; box: React.RefObject<HTMLDivElement | null>; phone: boolean; on: boolean; missing: boolean; menu: (at: ReturnType<typeof point>) => void }) {
  const moved = useRef(false), wave = useRef<HTMLCanvasElement>(null), k = bw / B, song = l.kind === "song", { changed, piece: { bpm }, hand: tool, many } = useStudio(), hand = phone ? "pick" : tool, wide = x.len * k;
  useEffect(() => { if (song && wave.current) drawWave(wave.current, l, x.from, secondsOf(l, x.len), "#0d0d0f"); }, [song, l, x.from, x.len, bw, changed, bpm]);
  const down = (e: React.PointerEvent) => {
    moved.current = false; if (e.button) return;
    if (hand === "erase" || hand === "hush") { if (e.pointerType === "mouse") sweep(e, box.current!, hand); return; }
    // A finger scrolls the bars. Only the clip that is picked follows it.
    if (hand === "slice" || (e.pointerType !== "mouse" && !on)) return;
    const el = box.current!, r = el.getBoundingClientRect(), x0 = e.clientX - r.left + el.scrollLeft, side = (e.target as Element).closest("[data-start]") ? "start" : (e.target as Element).closest("[data-end]") ? "end" : null, tag = gesture(), base = studio.s.piece, chosen = studio.chosen, ids = new Set(chosen.includes(x.id) ? chosen : [x.id]);
    // Alt or Ctrl leaves the clip where it is and moves a copy. People from FL Studio hold Shift.
    const copy = !side && (e.altKey || e.ctrlKey || e.metaKey || (e.shiftKey && studio.s.keys === "fl")), names = new Map<number, number>(), rows = [...el.querySelectorAll<HTMLElement>(".tl-row[data-layer]")], mine = base.layers.findIndex((q) => q.id === l.id);
    follow(e, el, (px, py) => {
      const by = Math.round((px - x0) / k / step) * step;
      if (!moved.current) { moved.current = true; if (!chosen.includes(x.id)) studio.select(l.id, x.id); }
      if (side) { studio.edit(() => sizeClips(base, ids, side, by, step), tag); return; }
      const row = rows.findIndex((q) => py < q.offsetTop + q.offsetHeight), to = moveClips(base, ids, by, (row < 0 ? rows.length - 1 : row) - mine, copy, names), part = copy ? names.get(x.id) ?? x.id : x.id, home = to.piece.layers.find((q) => q.parts.some((o) => o.id === part));
      studio.edit(() => to.piece, tag, { ...(home && { layer: home.id, part }), many: ids.size > 1 ? to.made : [] });
    });
  };
  const click = (e: React.MouseEvent) => {
    if (moved.current) return;
    if (hand === "slice") { const at = Math.round((e.clientX - e.currentTarget.getBoundingClientRect().left) / k / Math.min(step, BEAT)) * Math.min(step, BEAT); studio.sliceAt(x.id, Math.round((x.at + at) / STEP) * STEP); return; }
    if (hand === "erase" || hand === "hush") return;
    if (e.shiftKey && !phone) { const now = studio.chosen; studio.choose(now.includes(x.id) ? now.filter((id) => id !== x.id) : [...now, x.id]); return; }
    if (phone) studio.set({ layer: l.id, part: x.id, many: [], open: false }); else studio.select(l.id, x.id);
  };
  const bar = Math.floor(x.at / B) + 1, last = Math.ceil((x.at + x.len) / B);
  return (
    <button type="button" className="blk" data-part={x.id} data-on={on || undefined} data-missing={missing || undefined} data-mute={x.mute || undefined} style={{ left: x.at * k, width: wide - 1 }} aria-label={w(last > bar ? "Clip, bar {from} to {to}" : "Clip, bar {from}", { from: bar, to: last })} aria-pressed={on} onPointerDown={down} onClick={click}
      onDoubleClick={() => { if (!phone && hand !== "slice" && hand !== "erase" && hand !== "hush") studio.pick(l.id, x.id, "notes"); }}
      onContextMenu={(e) => { if (phone) return; e.preventDefault(); if (!many.includes(x.id)) studio.select(l.id, x.id); menu(point(e)); }}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); studio.pick(l.id, x.id, "notes"); return; } const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d || !e.shiftKey) return; e.preventDefault(); e.stopPropagation(); studio.edit((p) => sizeClips(p, new Set(studio.chosen), "end", d * step, step), "size"); }}>
      <span>{missing ? w("Add the file again") : nameOf(l)}</span>
      {song ? <canvas ref={wave} /> : <Shape notes={x.notes} loop={x.loop} len={x.len} drums={l.kind === "drums"} />}
      {!song && Array.from({ length: Math.max(0, Math.ceil(x.len / x.loop) - 1) }, (_, i) => <i key={i} style={{ left: (i + 1) * x.loop * k }} />)}
      {(x.in || x.out) && <svg className="blk-fade" viewBox={`0 0 ${x.len} 1`} preserveAspectRatio="none" aria-hidden="true"><path d={`M0 0H${x.in ?? 0}L0 1zM${x.len} 0V1L${x.len - (x.out ?? 0)} 0z`} /></svg>}
      {(x.link || x.mute) && wide > 26 && <em>{x.link && <Icon name="link" />}{x.mute && <Icon name="hush" />}</em>}
      {(hand === "pick" || hand === "draw") && <><b data-start="" /><b data-end="" /></>}
      {on && !phone && wide > 64 && <u aria-hidden="true" data-tip={w("More for this clip")} onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); menu(under(e.currentTarget)); }}><Icon name="more" /></u>}
    </button>
  );
}
/** A song can't go on for longer than it is. */
export const songRoom = (l: Layer, x: Part) => Math.max(BEAT, Math.floor((l.song!.seconds - x.from) / secondsOf(l, BEAT)) * BEAT);
