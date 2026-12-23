import { memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { BEAT, STEP, barOf, chordOn, clamp, inKey, noteName, notesIn, pulseOf, scaleOf, type Key, type Layer, type Note, type Part } from "../model";
import { toneOf } from "../sound/tones";
import { padName, padsOf, studio, useStudio } from "../studio";
import { addPad, nextPad } from "./Sound";
import { HUES, Icon, drawWave, follow, gesture, secondsOf, sideOf, useFrame, usePhone } from "./ui";
import { meaning } from "../keys";
import { w } from "@/content/say";

/* Three ways to see a block: a grid of beats, a roll of notes, or the wave of a song. */
export function useView(box: RefObject<HTMLElement | null>) {
  const [view, set] = useState(0);
  useLayoutEffect(() => { const el = box.current!, f = () => set(Math.max(0, el.clientWidth - sideOf(el))); f(); const o = new ResizeObserver(f); o.observe(el); return () => o.disconnect(); }, [box]);
  return view;
}
/** The line inside one block, which starts again with every repeat. */
function useLine(box: RefObject<HTMLElement | null>, line: RefObject<HTMLElement | null>, x: Part, k: number, view: number) {
  useFrame((t) => {
    const el = line.current; if (!el) return;
    const r = t - x.at, on = studio.s.playing && r >= 0 && r < x.len, px = on ? (r % x.loop) * k : 0;
    el.style.opacity = on ? "1" : "0"; if (!on) return;
    el.style.translate = `${px.toFixed(1)}px 0`;
    const b = box.current!; if (b.scrollWidth > b.clientWidth + 2 && !b.matches(":active") && (px < b.scrollLeft || px > b.scrollLeft + view - 8)) b.scrollLeft = px;
  });
}
const lines = (k: number, snap: number, bar: number, pulse: number) => ({ "--cell": `${snap * k}px`, "--beat": `${pulse * k}px`, "--barw": `${bar * k}px` }) as CSSProperties;
/** Bars and beats along the top. When beats get narrow, only the bars keep their number. */
function Beatline({ loop, k }: { loop: number; k: number }) {
  const { piece } = useStudio(), bar = barOf(piece), pulse = pulseOf(piece), step = pulse * k >= 30 ? pulse : bar;
  return <div className="gr-count" aria-hidden="true">{Array.from({ length: Math.ceil(loop / step) }, (_, i) => { const t = i * step, b = Math.floor(t / bar) + 1, beat = (t % bar) / pulse; return <span key={t} data-bar={!beat || undefined} style={{ left: t * k }}>{beat ? `${b}.${beat + 1}` : b}</span>; })}</div>;
}
/** Looking closer keeps the middle in the middle. */
function useZoom(box: RefObject<HTMLElement | null>, zoom: number, view: number) {
  const was = useRef(1);
  useLayoutEffect(() => { const now = 1.4 ** zoom, b = box.current; if (b && now !== was.current) b.scrollLeft = ((b.scrollLeft + view / 2) * now) / was.current - view / 2; was.current = now; }, [zoom]);
  return 1.4 ** zoom;
}

/* ---------- loudness ---------- */
function Loud({ x, k, name, only }: { x: Part; k: number; name: string; only?: number }) {
  const { snap } = useStudio(), down = (e: React.PointerEvent) => {
    if (e.button) return;
    const el = e.currentTarget as HTMLElement, tag = gesture();
    const set = (cx: number, cy: number) => {
      const r = el.getBoundingClientRect(), t = (cx - r.left) / k, v = clamp(Math.round((1 - (cy - r.top - 6) / (r.height - 12)) * 127), 8, 127), now = studio.part; if (!now) return;
      let best = Infinity, near = -1; for (const n of now.notes) if (only === undefined || n.p === only) { const d = Math.abs(n.t + Math.min(n.d, snap) / 2 - t); if (d < best) { best = d; near = n.t; } }
      if (near >= 0 && best < Math.max(snap, 14)) studio.setNotes(now.id, now.notes.map((n) => (n.t === near && (only === undefined || n.p === only) ? { ...n, v } : n)), tag);
    };
    set(e.clientX, e.clientY); el.setPointerCapture(e.pointerId);
    const go = (m: PointerEvent) => set(m.clientX, m.clientY), stop = () => { el.removeEventListener("pointermove", go); el.removeEventListener("pointerup", stop); el.removeEventListener("pointercancel", stop); };
    el.addEventListener("pointermove", go); el.addEventListener("pointerup", stop); el.addEventListener("pointercancel", stop);
  };
  return (
    <div className="gr-row gr-loud"><span className="gr-name"><b>{w("Velocity")}</b><small>{name}</small></span>
      <div className="gr-cells" onPointerDown={down} style={{ width: x.loop * k }}>{x.notes.filter((n) => only === undefined || n.p === only).map((n, i) => <i key={i} style={{ left: n.t * k, height: `${(n.v / 127) * 100}%` }} />)}</div>
    </div>
  );
}

/* ---------- beats ---------- */
export function Beats({ l, x, zoom }: { l: Layer; x: Part; zoom: number }) {
  const s = useStudio(), phone = usePhone(), box = useRef<HTMLDivElement>(null), line = useRef<HTMLElement>(null), view = useView(box), near = useZoom(box, zoom, view), pads = padsOf(l), { snap } = s, bar = barOf(s.piece), pulse = pulseOf(s.piece);
  const [at, setAt] = useState<[number, number]>([0, 0]), hand = useRef(""), row = pads.includes(s.pad) ? s.pad : 0, setRow = (pad: number) => { if (pad !== studio.s.pad) studio.set({ pad }); };
  const cols = x.loop / snap, cw = Math.max(phone ? 32 : 24, view / cols) * near, k = cw / snap, colOf = (n: Note) => Math.min(cols - 1, Math.round(n.t / snap));
  useLine(box, line, x, k, view);
  const has = (p: number, c: number) => studio.part?.notes.some((n) => n.p === p && colOf(n) === c) ?? false;
  const put = (p: number, c: number, on: boolean, tag = "") => {
    const now = studio.part; if (!now || has(p, c) === on) return;
    studio.setNotes(now.id, on ? [...now.notes, { t: c * snap, d: STEP, p, v: 100 }] : now.notes.filter((n) => !(n.p === p && colOf(n) === c)), tag);
    if (on) studio.player.sample(l, p, 100);
  };
  const cellOf = (el: Element | null): [number, number] | null => { const c = el?.closest<HTMLElement>("[data-c]"); return c ? [+c.dataset.p!, +c.dataset.c!] : null; };
  // A mouse paints across the cells, and its right button wipes them. A finger scrolls, so for a finger only a tap counts.
  const down = (e: React.PointerEvent) => {
    hand.current = e.pointerType;
    const hit = cellOf(e.target as Element), wipe = e.button === 2; if (!hit || (e.button && !wipe) || e.pointerType !== "mouse") return;
    e.preventDefault(); const on = !wipe && !has(...hit), tag = gesture(); setRow(hit[0]); setAt(hit); put(...hit, on, tag);
    const go = (m: PointerEvent) => { const c = cellOf(document.elementFromPoint(m.clientX, m.clientY)); if (c) put(...c, on, tag); }, stop = () => { removeEventListener("pointermove", go); removeEventListener("pointerup", stop); };
    addEventListener("pointermove", go); addEventListener("pointerup", stop);
  };
  const click = (e: React.MouseEvent) => { const hit = cellOf(e.target as Element); if (!hit || (hand.current === "mouse" && e.detail)) return; setRow(hit[0]); setAt(hit); put(...hit, !has(...hit)); };
  const key = (e: React.KeyboardEvent) => {
    const d = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[e.key], hit = cellOf(e.target as Element); if (!d || !hit) return;
    e.preventDefault(); const to: [number, number] = [pads[clamp(pads.indexOf(hit[0]) + d[0], 0, pads.length - 1)], clamp(hit[1] + d[1], 0, cols - 1)]; setAt(to); setRow(to[0]); box.current!.querySelector<HTMLElement>(`[data-p="${to[0]}"][data-c="${to[1]}"]`)?.focus();
  };
  return (
    <div className="gr gr-beats" ref={box} data-lenis-prevent="" style={lines(k, snap, bar, pulse)}>
      <div className="gr-in" style={{ width: `calc(var(--side) + ${cols * cw}px)` }} onPointerDown={down} onClick={click} onKeyDown={key} onContextMenu={(e) => { if (hand.current === "mouse") e.preventDefault(); }}>
        <div className="gr-row gr-top"><span className="gr-name" data-side="" /><Beatline loop={x.loop} k={k} /></div>
        {pads.map((p) => <BeatRow key={p} p={p} name={padName(l, p)} cols={cols} snap={snap} bar={bar} pulse={pulse} off={!!l.pads?.[p]?.mute} on={x.notes.filter((n) => n.p === p).map((n) => `${colOf(n)}:${n.v}`).join()} focus={at[0] === p ? Math.min(at[1], cols - 1) : -1} picked={row === p} hear={() => { setRow(p); studio.player.sample(l, p, 104); }} />)}
        {nextPad(l) !== null && <div className="gr-row gr-new"><button type="button" className="gr-name" onClick={() => addPad(l)}><Icon name="add" /><span>{w("Add a sound")}</span></button><div /></div>}
        {s.loud && <Loud x={x} k={k} only={row} name={padName(l, row)} />}
        <i className="gr-line" ref={line} />
        {x.len < x.loop && <i className="gr-cut" style={{ left: `calc(var(--side) + ${x.len * k}px)` }}><span>{w("The clip ends here")}</span></i>}
      </div>
    </div>
  );
}
const BeatRow = memo(function BeatRow({ p, name, cols, snap, bar, pulse, on, off, focus, picked, hear }: { p: number; name: string; cols: number; snap: number; bar: number; pulse: number; on: string; off: boolean; focus: number; picked: boolean; hear: () => void }) {
  const hits = new Map(on ? on.split(",").map((h) => h.split(":").map(Number) as [number, number]) : []);
  return (
    <div className="gr-row" data-picked={picked || undefined} data-off={off || undefined}><button type="button" className="gr-name" data-tip={name} aria-label={w("Hear {name}", { name })} onClick={hear}><span>{name}</span></button>
      <div className="gr-cells" role="group" aria-label={name}>{Array.from({ length: cols }, (_, c) => { const v = hits.get(c), t = c * snap, beat = Math.floor((t % bar) / pulse); return <button key={c} type="button" data-p={p} data-c={c} data-odd={beat % 2 || undefined} data-one={(t % bar === 0 && c > 0) || undefined} tabIndex={c === focus ? 0 : -1} aria-pressed={v !== undefined} aria-label={w("{name}, bar {bar}, beat {beat}, step {step}", { name, bar: Math.floor(t / bar) + 1, beat: beat + 1, step: Math.floor(((t % bar) % pulse) / snap) + 1 })} style={v ? ({ "--v": v / 127 } as CSSProperties) : undefined} />; })}</div>
    </div>
  );
}, (a, b) => a.on === b.on && a.off === b.off && a.focus === b.focus && a.picked === b.picked && a.cols === b.cols && a.snap === b.snap && a.name === b.name && a.bar === b.bar && a.pulse === b.pulse);

/* ---------- notes ---------- */
let lastLen = BEAT / 2;
/** Copied notes, and where in the block they were. */
let clip: Note[] = [];
const Rows = memo(function Rows({ rows, piece, hear }: { rows: number[]; piece: Key; hear: (p: number) => void }) {
  return <>{rows.map((p) => <div key={p} className="gr-row" data-root={(p - piece.root) % 12 === 0 || undefined} data-out={!inKey(p, piece) || undefined} data-black={[1, 3, 6, 8, 10].includes(p % 12) || undefined}><button type="button" className="gr-name" tabIndex={-1} aria-label={w("Hear {note}", { note: noteName(p) })} onClick={() => hear(p)}>{noteName(p)}</button><div className="gr-cells" /></div>)}</>;
}, (a, b) => a.piece.root === b.piece.root && scaleOf(a.piece).id === scaleOf(b.piece).id && a.hear === b.hear && a.rows.join() === b.rows.join());

export function Roll({ l, x, zoom }: { l: Layer; x: Part; zoom: number }) {
  const s = useStudio(), phone = usePhone(), box = useRef<HTMLDivElement>(null), line = useRef<HTMLElement>(null), view = useView(box), near = useZoom(box, zoom, view), { snap, piece, sel, pen } = s, tone = toneOf(l.sound), bar = barOf(piece), pulse = pulseOf(piece), scale = scaleOf(piece).id;
  const rh = phone ? 28 : s.keyOnly ? 19 : 17, cols = x.loop / snap, cw = Math.max(phone ? 30 : 16, view / cols) * near, k = cw / snap, [rect, setRect] = useState<number[] | null>(null), [cur, setCur] = useState<[number, number]>([-1, 0]), skip = useRef(false), hand = useRef("");
  const pick = (list: Iterable<Note>) => studio.set({ sel: new Set(list) }), mine = x.notes.filter((n) => sel.has(n)), used = x.notes.map((n) => n.p).sort((a, b) => a - b).join();
  // With "In key" on, only the notes that fit are shown, so nothing can sound wrong.
  const rows = useMemo(() => { const u = new Set(used ? used.split(",").map(Number) : []), out: number[] = []; for (let p = Math.max(tone.high, ...u); p >= Math.min(tone.low, ...u); p--) if (!s.keyOnly || inKey(p, piece) || u.has(p)) out.push(p); return out; }, [used, tone, s.keyOnly, piece.root, scale]);
  const rowOf = (p: number) => { const i = rows.indexOf(p); return i < 0 ? rows.findIndex((r) => r < p) : i; };
  useLine(box, line, x, k, view);
  useLayoutEffect(() => {
    const el = box.current!, mid = x.notes.length ? x.notes.reduce((a, n) => a + n.p, 0) / x.notes.length : tone.home + 5, i = rows.findIndex((p) => p <= mid);
    el.scrollTop = i * rh - (el.clientHeight - 24) / 2; el.scrollLeft = 0; if (studio.s.sel.size) pick([]);
  }, [l.id, x.id, s.keyOnly, l.sound, phone]);
  const now = useRef(l); now.current = l;
  const hear = useMemo(() => (p: number, v = 100) => studio.player.sample(now.current, p, v), []);
  const add = (t: number, p: number, tag = "") => {
    const part = studio.part; if (!part) return [];
    const d = Math.min(lastLen, x.loop - t), ps = (s.chords ? chordOn(p, piece) : [p]).filter((q) => !part.notes.some((n) => n.p === q && n.t < t + d && n.t + n.d > t)), made = ps.map((q): Note => ({ t, d, p: q, v: 100 }));
    studio.setNotes(part.id, [...part.notes, ...made], tag); if (!studio.s.playing) made.forEach((n) => hear(n.p)); return made;
  };
  const drop = (gone: ReadonlySet<Note>, tag = "") => { const part = studio.part; if (part && gone.size) studio.setNotes(part.id, part.notes.filter((n) => !gone.has(n)), tag); };
  const spot = (px: number, py: number) => ({ t: clamp(Math.floor(px / k / snap), 0, cols - 1) * snap, p: rows[clamp(Math.floor(py / rh), 0, rows.length - 1)] });
  const local = (e: { clientX: number; clientY: number }, el: HTMLElement) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  /** Both halves stay picked, so they can be moved on from there. */
  const cut = (n: Note, px: number) => { let at = Math.round(px / k / snap) * snap - n.t; if (at <= 0 || at >= n.d) at = n.d > snap ? clamp(at, snap, n.d - 1) : 0; if (!at) return; const two = [{ ...n, d: at }, { ...n, t: n.t + at, d: n.d - at }]; studio.setNotes(x.id, [...x.notes.filter((o) => o !== n), ...two]); pick([]); };

  const down = (e: React.PointerEvent) => {
    hand.current = e.pointerType; skip.current = false; const wipe = e.button === 2 && e.pointerType === "mouse"; if (e.button && !wipe) return;
    const el = e.currentTarget as HTMLElement, b = box.current!, off = sideOf(b), hit = (e.target as Element).closest<HTMLElement>("[data-i]"), [x0, y0] = local(e, el), tag = gesture(), map = (px: number, py: number) => [px - off, py - el.offsetTop] as const, touch = e.pointerType !== "mouse";
    if (wipe || pen === "rub") {
      skip.current = true; e.preventDefault(); el.focus({ preventScroll: true });
      const rub = (px: number, py: number) => { const part = studio.part; if (!part) return; const t = px / k, p = rows[Math.floor(py / rh)]; drop(new Set(part.notes.filter((n) => n.p === p && n.t <= t && n.t + n.d > t)), tag); }; rub(x0, y0); follow(e, b, (px, py) => rub(...map(px, py))); return;
    }
    if (hit && pen === "cut") { skip.current = true; cut(x.notes[+hit.dataset.i!], x0); return; }
    if (hit) {
      skip.current = true;
      const n = x.notes[+hit.dataset.i!], end = !!(e.target as Element).closest("[data-end]"), group = sel.has(n) ? sel : new Set([n]), base = x.notes.filter((o) => group.has(o)), rest = x.notes.filter((o) => !group.has(o)), more = e.shiftKey || e.ctrlKey || e.metaKey || (touch && pen === "pick");
      let said = n.p;
      follow(e, b, (px, py) => {
        const [mx, my] = map(px, py), dt = Math.round((mx - x0) / k / snap) * snap, dr = Math.round((my - y0) / rh);
        const minT = Math.min(...base.map((o) => o.t)), maxE = Math.max(...base.map((o) => o.t + 1)), dT = clamp(dt, -minT, x.loop - maxE), r0 = base.map((o) => rowOf(o.p)), dR = clamp(dr, -Math.min(...r0), rows.length - 1 - Math.max(...r0));
        const next = base.map((o, i): Note => end ? { ...o, d: clamp(Math.round((o.t + o.d + dt) / snap) * snap - o.t, Math.min(snap, o.d), x.loop - o.t) } : { ...o, t: o.t + dT, d: Math.min(o.d, x.loop - o.t - dT), p: rows[r0[i] + dR] });
        if (end) lastLen = next[base.indexOf(n)].d; else { const p = next[base.indexOf(n)].p; if (p !== said) { said = p; hear(p); } }
        studio.setNotes(x.id, [...rest, ...next], tag); if (group === sel || pen === "pick") pick(next);
      }, (moved) => {
        if (moved || end) return;
        if (more) pick(sel.has(n) ? mine.filter((o) => o !== n) : [...mine, n]); else if (pen === "pick") { pick([n]); hear(n.p, n.v); } else { drop(new Set([n])); pick([]); }
      });
      return;
    }
    if (pen === "cut") { skip.current = true; if (sel.size) pick([]); return; }
    if (pen === "pick" || (!touch && e.shiftKey)) {
      skip.current = true; const kept = e.shiftKey ? mine : []; if (!kept.length && sel.size) pick([]);
      follow(e, b, (px, py) => { const [mx, my] = map(px, py), r = [Math.min(x0, mx), Math.min(y0, my), Math.max(x0, mx), Math.max(y0, my)]; setRect(r); const got = x.notes.filter((n) => { const top = rowOf(n.p) * rh; return n.t * k < r[2] && (n.t + n.d) * k > r[0] && top < r[3] && top + rh > r[1]; }); if (got.length + kept.length !== studio.s.sel.size || got.some((n) => !studio.s.sel.has(n))) pick([...kept, ...got]); }, () => setRect(null));
      return;
    }
    if (touch) return;
    const { t, p } = spot(x0, y0), made = add(t, p, tag); if (!made.length) return;
    pick([]);
    follow(e, b, (px) => { const [mx] = map(px, 0), d = clamp(Math.ceil((mx - t * k) / k / snap) * snap, snap, x.loop - t); lastLen = d; const part = studio.part; if (part) studio.setNotes(part.id, part.notes.map((n) => (n.t === t && made.some((m) => m.p === n.p) ? { ...n, d } : n)), tag); });
  };
  const click = (e: React.MouseEvent) => { if (skip.current || pen !== "draw" || hand.current === "mouse" || !e.detail) { skip.current = false; return; } const { t, p } = spot(...local(e, e.currentTarget as HTMLElement)); add(t, p); if (sel.size) pick([]); };

  /** Lays notes down in one go, picked, so they can be moved straight away. */
  const lay = (list: Note[]) => { const fit = studio.layNotes(x.id, list); if (fit.length) pick(fit); };
  const span = (list: Note[]) => { const a = Math.min(...list.map((n) => n.t)), b = Math.max(...list.map((n) => n.t + n.d)); return { a, long: Math.ceil((b - a) / pulse) * pulse }; };
  const key = (e: React.KeyboardEvent) => {
    const eat = () => { e.preventDefault(); e.stopPropagation(); };
    // The same keys as for clips, in whichever software's order someone chose.
    const does = { all: "a", copy: "c", cut: "x", paste: "v", duplicate: "d", quantize: "q" }[meaning(e, s.keys) as string];
    if (does) {
      const c = does; if (c === "a") { eat(); pick(x.notes); } else if ((c === "c" || c === "x") && mine.length) { eat(); clip = mine; if (c === "x") { drop(new Set(mine)); pick([]); } studio.set({ say: w(mine.length === 1 ? "{n} note copied" : "{n} notes copied", { n: mine.length }) }); }
      else if (c === "v" && clip.length) { eat(); const { a, long } = span(clip), to = mine.length ? span(mine).a + span(mine).long : x.notes.some((n) => clip.some((o) => o.t === n.t && o.p === n.p)) ? a + long : a; lay(clip.map((n) => ({ ...n, t: n.t - a + to }))); }
      else if (c === "d" && mine.length) { eat(); const { long } = span(mine); lay(mine.map((n) => ({ ...n, t: n.t + long }))); }
      else if (c === "q") { eat(); studio.quantize(); }
      return;
    }
    const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key], gone = e.key === "Delete" || e.key === "Backspace";
    if (mine.length && (d || gone)) {
      eat(); if (gone) { drop(new Set(mine)); pick([]); return; }
      const next = mine.map((n): Note => e.shiftKey ? (d![0] ? { ...n, d: clamp(n.d + d![0] * snap, Math.min(snap, n.d), x.loop - n.t) } : { ...n, p: n.p - d![1] * 12 }) : { ...n, t: n.t + d![0] * snap, p: rows[rowOf(n.p) + d![1]] ?? n.p });
      if (next.some((n) => n.t < 0 || n.t >= x.loop || n.p < 12 || n.p > 119)) return; studio.setNotes(x.id, [...x.notes.filter((n) => !sel.has(n)), ...next], "nudge"); pick(next); if (d![1]) hear(next[0].p, next[0].v); return;
    }
    if (e.key === "Escape" && sel.size) { e.stopPropagation(); pick([]); return; }
    const r = cur[0] < 0 ? rowOf(rows.reduce((a, p) => (Math.abs(p - tone.home) < Math.abs(a - tone.home) ? p : a))) : Math.min(cur[0], rows.length - 1), c = Math.min(cur[1], cols - 1), t = c * snap, here = x.notes.find((n) => n.p === rows[r] && n.t <= t && n.t + n.d > t);
    if (d && e.shiftKey && here) { e.preventDefault(); studio.setNotes(x.id, x.notes.map((n) => (n === here ? { ...n, d: clamp(n.d + d[0] * snap, snap, x.loop - n.t) } : n)), "longer"); return; }
    if (d) { e.preventDefault(); const to: [number, number] = [clamp(r + d[1], 0, rows.length - 1), clamp(c + d[0], 0, cols - 1)]; setCur(to); studio.set({ say: w("{note}, beat {beat}", { note: noteName(rows[to[0]]), beat: Math.floor((to[1] * snap) / pulse) + 1 }) }); const b = box.current!, y = to[0] * rh; if (y < b.scrollTop) b.scrollTop = y; else if (y + rh * 3 > b.scrollTop + b.clientHeight) b.scrollTop = y + rh * 3 - b.clientHeight; const cx = to[1] * cw; if (cx < b.scrollLeft) b.scrollLeft = cx; else if (cx + cw > b.scrollLeft + view) b.scrollLeft = cx + cw - view; }
    if (e.key === "Enter" || gone) { eat(); setCur([r, c]); if (here) drop(new Set([here])); else if (!gone) add(t, rows[r]); else return; studio.set({ say: here ? w("Note deleted") : w("{note} added", { note: noteName(rows[r]) }) }); }
  };
  // What the other instruments play at the same time, so a tune can be written against them.
  const ghosts = useMemo(() => (s.ghosts ? piece.layers.filter((o) => o.kind === "tone" && o.id !== l.id && !o.mute).map((o) => {
    const at = new Map(rows.map((p, i) => [p, i] as const)); let path = "";
    for (const n of notesIn(o, x.at, x.at + Math.min(x.loop, x.len))) { const row = at.get(n.p), t = n.t - x.at; if (row !== undefined) path += `M${(t * k).toFixed(1)} ${row * rh + 4}h${Math.max(4, Math.min(n.d, x.loop - t) * k - 2).toFixed(1)}v${rh - 9}H${(t * k).toFixed(1)}z`; }
    return { id: o.id, hue: o.hue, path };
  }).filter((g) => g.path) : []), [s.ghosts, piece.layers, l.id, rows, k, rh, x.at, x.loop, x.len]);
  return (
    <div className="gr gr-roll" ref={box} data-lenis-prevent="" style={{ ...lines(k, snap, bar, pulse), "--rh": `${rh}px` } as CSSProperties}>
      <div className="gr-in" style={{ width: `calc(var(--side) + ${cols * cw}px)` }}>
        <div className="gr-row gr-top"><span className="gr-name" data-side="" /><Beatline loop={x.loop} k={k} /></div>
        <div className="gr-body"><Rows rows={rows} piece={piece} hear={hear} />
          <div className="gr-notes" data-pen={pen} role="application" tabIndex={0} aria-label={w("Notes. Arrow keys move, Enter adds or deletes, Shift with left or right changes the length.")} onPointerDown={down} onClick={click} onKeyDown={key} onContextMenu={(e) => { if (hand.current === "mouse") e.preventDefault(); }}>
            {ghosts.length > 0 && <svg className="gr-ghosts" width={cols * cw} height={rows.length * rh} aria-hidden="true">{ghosts.map((g) => <path key={g.id} d={g.path} fill={HUES[g.hue]} />)}</svg>}
            {x.notes.map((n, i) => <i key={i} data-i={i} data-sel={sel.has(n) || undefined} style={{ left: n.t * k, width: Math.max(6, n.d * k - 1), top: rowOf(n.p) * rh + 1, "--v": n.v / 127 } as CSSProperties}>{n.d * k > 34 && <span>{noteName(n.p)}</span>}<b data-end="" /></i>)}
            {cur[0] >= 0 && <u style={{ left: cur[1] * cw, top: cur[0] * rh, width: cw }} />}
            {rect && <s style={{ left: rect[0], top: rect[1], width: rect[2] - rect[0], height: rect[3] - rect[1] }} />}
          </div>
        </div>
        {s.loud && <Loud x={x} k={k} name={w("All notes")} />}
        <i className="gr-line" ref={line} />
        {x.len < x.loop && <i className="gr-cut" style={{ left: `calc(var(--side) + ${x.len * k}px)` }}><span>{w("The clip ends here")}</span></i>}
      </div>
    </div>
  );
}

/* ---------- a song ---------- */
export function Wave({ l, x, zoom }: { l: Layer; x: Part; zoom: number }) {
  const s = useStudio(), box = useRef<HTMLDivElement>(null), pic = useRef<HTMLCanvasElement>(null), line = useRef<HTMLElement>(null), view = useView(box), song = l.song!, W = Math.round(view * 1.7 ** zoom), pps = W / song.seconds, long = secondsOf(l, x.len), beat = secondsOf(l, BEAT);
  useLayoutEffect(() => { if (pic.current && W) drawWave(pic.current, l, 0, song.seconds, "#fcfcfc"); }, [W, song.file, s.changed, s.piece.bpm]);
  useLayoutEffect(() => { const b = box.current!; b.scrollLeft = x.from * pps - view * 0.15; }, [zoom, x.id]);
  useFrame((t) => { const r = t - x.at, on = r >= 0 && r <= x.len, el = line.current; if (el) { el.style.opacity = on ? "1" : "0"; el.style.translate = `${((x.from + secondsOf(l, Math.max(0, r))) * pps).toFixed(1)}px 0`; } });
  const drag = (what: "a" | "b" | "all") => (e: React.PointerEvent) => {
    if (e.button) return; e.stopPropagation();
    const b = box.current!, r = b.getBoundingClientRect(), x0 = e.clientX - r.left + b.scrollLeft, tag = gesture(), was = { ...x }, px0 = e.clientX - (e.currentTarget as HTMLElement).getBoundingClientRect().left;
    follow(e, b, (px) => {
      const sec = (px - x0) / pps, n = Math.round(sec / beat);
      if (what === "all") studio.setPart(x.id, { from: clamp(was.from + sec, 0, Math.max(0, song.seconds - long)) }, tag);
      else if (what === "b") studio.setPart(x.id, { len: clamp(was.len + n * BEAT, BEAT, Math.max(BEAT, Math.floor((song.seconds - was.from) / beat) * BEAT)) }, tag);
      else { const d = clamp(n, Math.max(-Math.floor(was.from / beat), -was.at / BEAT), was.len / BEAT - 1); studio.setPart(x.id, { at: was.at + d * BEAT, len: was.len - d * BEAT, from: was.from + d * beat }, tag); }
    }, (moved) => { if (!moved && what === "all") { const t = x.at + Math.round((px0 / pps / beat) * BEAT); studio.seek(clamp(t, x.at, x.at + x.len - 1)); if (!studio.s.playing) studio.player.play(); } });
  };
  return (
    <div className="gr wv" ref={box} data-lenis-prevent="">
      <div className="wv-in" style={{ width: W }}>
        <canvas ref={pic} />
        <div className="wv-part" style={{ left: x.from * pps, width: long * pps }} onPointerDown={drag("all")}>{(x.in || x.out) && <svg viewBox={`0 0 ${x.len} 1`} preserveAspectRatio="none" aria-hidden="true"><path d={`M0 0H${x.in ?? 0}L0 1zM${x.len} 0V1L${x.len - (x.out ?? 0)} 0z`} /></svg>}<b onPointerDown={drag("a")} data-tip={w("Start of the clip")} /><b onPointerDown={drag("b")} data-tip={w("End of the clip")} /></div>
        <i className="gr-line" ref={line} />
      </div>
    </div>
  );
}
