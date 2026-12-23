import { memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { BAR, BEAT, STEP, chordOn, clamp, inKey, noteName, type Layer, type Note, type Part } from "../model";
import { kitOf } from "../sound/drums";
import { toneOf } from "../sound/tones";
import { studio, useStudio } from "../studio";
import { drawWave, follow, gesture, secondsOf, sideOf, useFrame, usePhone } from "./ui";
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
const lines = (k: number, snap: number) => ({ "--cell": `${snap * k}px`, "--beat": `${BEAT * k}px`, "--barw": `${BAR * k}px` }) as CSSProperties;
const Beatline = ({ loop, k }: { loop: number; k: number }) => <div className="gr-count" aria-hidden="true">{Array.from({ length: loop / BEAT }, (_, i) => <span key={i} data-bar={i % 4 === 0 || undefined} style={{ left: i * BEAT * k }}>{i % 4 ? `${Math.floor(i / 4) + 1}.${(i % 4) + 1}` : i / 4 + 1}</span>)}</div>;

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
    <div className="gr-row gr-loud"><span className="gr-name"><b>{w("Loudness")}</b><small>{name}</small></span>
      <div className="gr-cells" onPointerDown={down} style={{ width: x.loop * k }}>{x.notes.filter((n) => only === undefined || n.p === only).map((n, i) => <i key={i} style={{ left: n.t * k, height: `${(n.v / 127) * 100}%` }} />)}</div>
    </div>
  );
}

/* ---------- beats ---------- */
export function Beats({ l, x }: { l: Layer; x: Part }) {
  const s = useStudio(), phone = usePhone(), box = useRef<HTMLDivElement>(null), line = useRef<HTMLElement>(null), view = useView(box), kit = kitOf(l.sound), { snap } = s;
  const [row, setRow] = useState(0), [at, setAt] = useState<[number, number]>([0, 0]), hand = useRef("");
  const cols = x.loop / snap, cw = Math.max(phone ? 32 : 24, view / cols), k = cw / snap, colOf = (n: Note) => Math.min(cols - 1, Math.round(n.t / snap));
  useLine(box, line, x, k, view);
  const has = (p: number, c: number) => studio.part?.notes.some((n) => n.p === p && colOf(n) === c) ?? false;
  const put = (p: number, c: number, on: boolean, tag = "") => {
    const now = studio.part; if (!now || has(p, c) === on) return;
    studio.setNotes(now.id, on ? [...now.notes, { t: c * snap, d: STEP, p, v: 100 }] : now.notes.filter((n) => !(n.p === p && colOf(n) === c)), tag);
    if (on) studio.player.sample(l, p, 100);
  };
  const cellOf = (el: Element | null): [number, number] | null => { const c = el?.closest<HTMLElement>("[data-c]"); return c ? [+c.dataset.p!, +c.dataset.c!] : null; };
  // A mouse paints across the cells. A finger scrolls, so for a finger only a tap counts.
  const down = (e: React.PointerEvent) => {
    hand.current = e.pointerType;
    const hit = cellOf(e.target as Element); if (!hit || e.button || e.pointerType !== "mouse") return;
    e.preventDefault(); const on = !has(...hit), tag = gesture(); setRow(hit[0]); setAt(hit); put(...hit, on, tag);
    const go = (m: PointerEvent) => { const c = cellOf(document.elementFromPoint(m.clientX, m.clientY)); if (c) put(...c, on, tag); }, stop = () => { removeEventListener("pointermove", go); removeEventListener("pointerup", stop); };
    addEventListener("pointermove", go); addEventListener("pointerup", stop);
  };
  const click = (e: React.MouseEvent) => { const hit = cellOf(e.target as Element); if (!hit || (hand.current === "mouse" && e.detail)) return; setRow(hit[0]); setAt(hit); put(...hit, !has(...hit)); };
  const key = (e: React.KeyboardEvent) => {
    const d = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[e.key], hit = cellOf(e.target as Element); if (!d || !hit) return;
    e.preventDefault(); const to: [number, number] = [clamp(hit[0] + d[0], 0, 9), clamp(hit[1] + d[1], 0, cols - 1)]; setAt(to); setRow(to[0]); box.current!.querySelector<HTMLElement>(`[data-p="${to[0]}"][data-c="${to[1]}"]`)?.focus();
  };
  return (
    <div className="gr" ref={box} data-lenis-prevent="" style={lines(k, snap)}>
      <div className="gr-in" style={{ width: `calc(var(--side) + ${cols * cw}px)` }} onPointerDown={down} onClick={click} onKeyDown={key}>
        <div className="gr-row gr-top"><span className="gr-name" data-side="" /><Beatline loop={x.loop} k={k} /></div>
        {kit.pads.map(([name], p) => <BeatRow key={p} p={p} name={w(name)} cols={cols} snap={snap} on={x.notes.filter((n) => n.p === p).map((n) => `${colOf(n)}:${n.v}`).join()} focus={at[0] === p ? Math.min(at[1], cols - 1) : -1} picked={s.loud && row === p} hear={() => { setRow(p); studio.player.sample(l, p, 104); }} />)}
        {s.loud && <Loud x={x} k={k} only={row} name={w(kit.pads[row][0])} />}
        <i className="gr-line" ref={line} />
        {x.len < x.loop && <i className="gr-cut" style={{ left: `calc(var(--side) + ${x.len * k}px)` }}><span>{w("The block ends here")}</span></i>}
      </div>
    </div>
  );
}
const BeatRow = memo(function BeatRow({ p, name, cols, snap, on, focus, picked, hear }: { p: number; name: string; cols: number; snap: number; on: string; focus: number; picked: boolean; hear: () => void }) {
  const hits = new Map(on ? on.split(",").map((h) => h.split(":").map(Number) as [number, number]) : []), beat = BEAT / snap;
  return (
    <div className="gr-row" data-picked={picked || undefined}><button type="button" className="gr-name" aria-label={w("Hear {name}", { name })} onClick={hear}>{name}</button>
      <div className="gr-cells" role="group" aria-label={name}>{Array.from({ length: cols }, (_, c) => { const v = hits.get(c); return <button key={c} type="button" data-p={p} data-c={c} data-odd={Math.floor(c / beat) % 2 || undefined} data-one={(c % (beat * 4) === 0 && c > 0) || undefined} tabIndex={c === focus ? 0 : -1} aria-pressed={v !== undefined} aria-label={w("{name}, beat {beat}, step {step}", { name, beat: Math.floor(c / beat) + 1, step: (c % beat) + 1 })} style={v ? ({ "--v": v / 127 } as CSSProperties) : undefined} />; })}</div>
    </div>
  );
}, (a, b) => a.on === b.on && a.focus === b.focus && a.picked === b.picked && a.cols === b.cols && a.snap === b.snap && a.name === b.name);

/* ---------- notes ---------- */
let lastLen = BEAT / 2;
const Rows = memo(function Rows({ rows, root, minor, hear }: { rows: number[]; root: number; minor: boolean; hear: (p: number) => void }) {
  return <>{rows.map((p) => <div key={p} className="gr-row" data-root={(p - root) % 12 === 0 || undefined} data-out={!inKey(p, { root, minor }) || undefined}><button type="button" className="gr-name" tabIndex={-1} aria-label={w("Hear {note}", { note: noteName(p) })} onClick={() => hear(p)}>{noteName(p)}</button><div className="gr-cells" /></div>)}</>;
}, (a, b) => a.root === b.root && a.minor === b.minor && a.rows.join() === b.rows.join());

export function Roll({ l, x }: { l: Layer; x: Part }) {
  const s = useStudio(), phone = usePhone(), box = useRef<HTMLDivElement>(null), line = useRef<HTMLElement>(null), view = useView(box), { snap, piece } = s, tone = toneOf(l.sound);
  const rh = phone ? 28 : 22, cols = x.loop / snap, cw = Math.max(phone ? 30 : 16, view / cols), k = cw / snap, [sel, setSel] = useState<Set<Note>>(new Set()), [rect, setRect] = useState<number[] | null>(null), [cur, setCur] = useState<[number, number]>([-1, 0]), skip = useRef(false), hand = useRef("");
  const used = x.notes.map((n) => n.p).sort((a, b) => a - b).join();
  // With "In key" on, only the notes that fit are shown, so nothing can sound wrong.
  const rows = useMemo(() => { const u = new Set(used ? used.split(",").map(Number) : []), out: number[] = []; for (let p = Math.max(tone.high, ...u); p >= Math.min(tone.low, ...u); p--) if (!s.keyOnly || inKey(p, piece) || u.has(p)) out.push(p); return out; }, [used, tone, s.keyOnly, piece.root, piece.minor]);
  const rowOf = (p: number) => { const i = rows.indexOf(p); return i < 0 ? rows.findIndex((r) => r < p) : i; };
  useLine(box, line, x, k, view);
  useLayoutEffect(() => {
    const el = box.current!, mid = x.notes.length ? x.notes.reduce((a, n) => a + n.p, 0) / x.notes.length : tone.home + 5, i = rows.findIndex((p) => p <= mid);
    el.scrollTop = i * rh - (el.clientHeight - 24) / 2; el.scrollLeft = 0; setSel(new Set());
  }, [l.id, x.id, s.keyOnly, l.sound, phone]);
  const hear = (p: number, v = 100) => studio.player.sample(l, p, v);
  const add = (t: number, p: number, tag = "") => {
    const now = studio.part; if (!now) return [];
    const d = Math.min(lastLen, x.loop - t), ps = (s.chords ? chordOn(p, piece) : [p]).filter((q) => !now.notes.some((n) => n.p === q && n.t < t + d && n.t + n.d > t)), made = ps.map((q): Note => ({ t, d, p: q, v: 100 }));
    studio.setNotes(now.id, [...now.notes, ...made], tag); if (!studio.s.playing) made.forEach((n) => hear(n.p)); return made;
  };
  const spot = (px: number, py: number) => ({ t: clamp(Math.floor(px / k / snap), 0, cols - 1) * snap, p: rows[clamp(Math.floor(py / rh), 0, rows.length - 1)] });
  const local = (e: { clientX: number; clientY: number }, el: HTMLElement) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };

  const down = (e: React.PointerEvent) => {
    hand.current = e.pointerType; skip.current = false; if (e.button) return;
    const el = e.currentTarget as HTMLElement, b = box.current!, off = sideOf(b), hit = (e.target as Element).closest<HTMLElement>("[data-i]"), [x0, y0] = local(e, el), tag = gesture(), map = (px: number, py: number) => [px - off, py - el.offsetTop] as const;
    if (hit) {
      skip.current = true;
      const n = x.notes[+hit.dataset.i!], end = !!(e.target as Element).closest("[data-end]"), group = sel.has(n) ? sel : new Set([n]), base = x.notes.filter((o) => group.has(o)), rest = x.notes.filter((o) => !group.has(o));
      let said = n.p;
      follow(e, b, (px, py) => {
        const [mx, my] = map(px, py), dt = Math.round((mx - x0) / k / snap) * snap, dr = Math.round((my - y0) / rh);
        const minT = Math.min(...base.map((o) => o.t)), maxE = Math.max(...base.map((o) => o.t + 1)), dT = clamp(dt, -minT, x.loop - maxE), r0 = base.map((o) => rowOf(o.p)), dR = clamp(dr, -Math.min(...r0), rows.length - 1 - Math.max(...r0));
        const next = base.map((o, i): Note => end ? { ...o, d: clamp(Math.round((o.t + o.d + dt) / snap) * snap - o.t, Math.min(snap, o.d), x.loop - o.t) } : { ...o, t: o.t + dT, d: Math.min(o.d, x.loop - o.t - dT), p: rows[r0[i] + dR] });
        if (end) lastLen = next[base.indexOf(n)].d; else { const p = next[base.indexOf(n)].p; if (p !== said) { said = p; hear(p); } }
        studio.setNotes(x.id, [...rest, ...next], tag); if (sel.has(n)) setSel(new Set(next));
      }, (moved) => { if (!moved && !end) { studio.setNotes(x.id, x.notes.filter((o) => o !== n)); setSel(new Set()); } });
      return;
    }
    if (e.pointerType !== "mouse") return;
    if (e.shiftKey) {
      follow(e, b, (px, py) => { const [mx, my] = map(px, py), r = [Math.min(x0, mx), Math.min(y0, my), Math.max(x0, mx), Math.max(y0, my)]; setRect(r); setSel(new Set(x.notes.filter((n) => { const top = rowOf(n.p) * rh; return n.t * k < r[2] && (n.t + n.d) * k > r[0] && top < r[3] && top + rh > r[1]; }))); }, () => setRect(null));
      return;
    }
    setSel(new Set());
    const { t, p } = spot(x0, y0), made = add(t, p, tag); if (!made.length) return;
    setSel(new Set(made));
    follow(e, b, (px) => { const [mx] = map(px, 0), d = clamp(Math.ceil((mx - t * k) / k / snap) * snap, snap, x.loop - t); lastLen = d; const now = studio.part; if (!now) return; const mine = new Set<Note>(); studio.setNotes(now.id, now.notes.map((n) => { if (n.t !== t || !made.some((m) => m.p === n.p)) return n; const o = { ...n, d }; mine.add(o); return o; }), tag); setSel(mine); });
  };
  const click = (e: React.MouseEvent) => { if (skip.current || hand.current === "mouse" || !e.detail) { skip.current = false; return; } const { t, p } = spot(...local(e, e.currentTarget as HTMLElement)); setSel(new Set(add(t, p))); };
  const key = (e: React.KeyboardEvent) => {
    const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key], gone = e.key === "Delete" || e.key === "Backspace";
    if (sel.size && (d || gone)) {
      e.preventDefault(); e.stopPropagation(); const rest = x.notes.filter((n) => !sel.has(n)); if (gone) { studio.setNotes(x.id, rest); setSel(new Set()); return; }
      const next = [...sel].map((n) => ({ ...n, t: n.t + d![0] * snap, p: rows[rowOf(n.p) + d![1]] ?? n.p })); if (next.some((n) => n.t < 0 || n.t >= x.loop)) return; studio.setNotes(x.id, [...rest, ...next], "nudge"); setSel(new Set(next)); return;
    }
    if (e.key === "Escape" && sel.size) { e.stopPropagation(); setSel(new Set()); return; }
    const r = cur[0] < 0 ? rowOf(rows.reduce((a, p) => (Math.abs(p - tone.home) < Math.abs(a - tone.home) ? p : a))) : Math.min(cur[0], rows.length - 1), c = Math.min(cur[1], cols - 1), t = c * snap, here = x.notes.find((n) => n.p === rows[r] && n.t <= t && n.t + n.d > t);
    if (d && e.shiftKey && here) { e.preventDefault(); studio.setNotes(x.id, x.notes.map((n) => (n === here ? { ...n, d: clamp(n.d + d[0] * snap, snap, x.loop - n.t) } : n)), "longer"); return; }
    if (d) { e.preventDefault(); const to: [number, number] = [clamp(r + d[1], 0, rows.length - 1), clamp(c + d[0], 0, cols - 1)]; setCur(to); studio.set({ say: w("{note}, beat {beat}", { note: noteName(rows[to[0]]), beat: Math.floor((to[1] * snap) / BEAT) + 1 }) }); const b = box.current!, y = to[0] * rh; if (y < b.scrollTop) b.scrollTop = y; else if (y + rh * 3 > b.scrollTop + b.clientHeight) b.scrollTop = y + rh * 3 - b.clientHeight; const cx = to[1] * cw; if (cx < b.scrollLeft) b.scrollLeft = cx; else if (cx + cw > b.scrollLeft + view) b.scrollLeft = cx + cw - view; }
    if (e.key === "Enter" || (gone && here)) { e.preventDefault(); e.stopPropagation(); setCur([r, c]); if (here) studio.setNotes(x.id, x.notes.filter((n) => n !== here)); else add(t, rows[r]); studio.set({ say: here ? w("Note deleted") : w("{note} added", { note: noteName(rows[r]) }) }); }
  };
  return (
    <div className="gr gr-roll" ref={box} data-lenis-prevent="" style={{ ...lines(k, snap), "--rh": `${rh}px` } as CSSProperties}>
      <div className="gr-in" style={{ width: `calc(var(--side) + ${cols * cw}px)` }}>
        <div className="gr-row gr-top"><span className="gr-name" data-side="" /><Beatline loop={x.loop} k={k} /></div>
        <div className="gr-body"><Rows rows={rows} root={piece.root} minor={piece.minor} hear={hear} />
          <div className="gr-notes" role="application" tabIndex={0} aria-label={w("Notes. Arrow keys move, Enter adds or deletes, Shift with left or right changes the length.")} onPointerDown={down} onClick={click} onKeyDown={key}>
            {x.notes.map((n, i) => <i key={i} data-i={i} data-sel={sel.has(n) || undefined} style={{ left: n.t * k, width: Math.max(6, n.d * k - 1), top: rowOf(n.p) * rh + 1, "--v": n.v / 127 } as CSSProperties}>{n.d * k > 34 && <span>{noteName(n.p)}</span>}<b data-end="" /></i>)}
            {cur[0] >= 0 && <u style={{ left: cur[1] * cw, top: cur[0] * rh, width: cw }} />}
            {rect && <s style={{ left: rect[0], top: rect[1], width: rect[2] - rect[0], height: rect[3] - rect[1] }} />}
          </div>
        </div>
        {s.loud && <Loud x={x} k={k} name={w("All notes")} />}
        <i className="gr-line" ref={line} />
        {x.len < x.loop && <i className="gr-cut" style={{ left: `calc(var(--side) + ${x.len * k}px)` }}><span>{w("The block ends here")}</span></i>}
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
        <div className="wv-part" style={{ left: x.from * pps, width: long * pps }} onPointerDown={drag("all")}><b onPointerDown={drag("a")} title={w("Start of the block")} /><b onPointerDown={drag("b")} title={w("End of the block")} /></div>
        <i className="gr-line" ref={line} />
      </div>
    </div>
  );
}
