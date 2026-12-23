import { useEffect, useMemo, useRef, useState } from "react";
import { BEAT, barOf, barsOf, chordOn, clamp, inKey, type Dot, type Layer, type Note } from "../model";
import { around, chordAt, chordName, chordal, fitting } from "../make";
import { padName, padsOf, studio, useStudio, type Strum, type Surf } from "../studio";
import { named, useFrame, usePhone } from "./ui";
import { w } from "@/content/say";

/*
  THE WATER AND THE STRINGS
  Two ways to play a layer without knowing the keys. Both stay in the key, both
  keep time, and what they play is written into the block as notes like any other.
*/
const pc = (p: number) => ((p % 12) + 12) % 12, calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const find = (id: number) => () => studio.s.piece.layers.find((x) => x.id === id) ?? null;
/** The chords the other layers play, asked for one moment at a time. */
export function useChords(l: Layer) {
  const { piece } = useStudio();
  return useMemo(() => (piece.layers.some((o) => o.id !== l.id && !o.mute && chordal(o)) ? fitting(around(piece, l, { at: 0, loop: barsOf(piece) * barOf(piece) }, chordal)) : null), [piece.layers, l.id]);
}
/** The nearest note that belongs to the chord. */
const settle = (p: number, on: ReadonlySet<number> | null | undefined) => { if (!on?.size || on.has(pc(p))) return p; for (let d = 1; d < 7; d++) { if (on.has(pc(p - d))) return p - d; if (on.has(pc(p + d))) return p + d; } return p; };

/** One go: from the first finger down to the last one up. After that it is written down. */
function useGo(l: Layer, strum: boolean) {
  const n = useRef(0), moves = useRef<Dot[]>([]), side = useRef<Surf["side"]>("tone");
  return {
    moves,
    begin(what: Surf["side"] = "loud") { if (n.current++) return; studio.ground(); side.current = what; moves.current = []; studio.player.sketch = studio.s.surf.keep && studio.s.rec === "off" ? [] : null; },
    /** Gives back whether this was the last one. */
    end(after?: () => void) {
      if (--n.current > 0) return; n.current = 0; const got = studio.player.sketch, s = side.current; studio.player.sketch = null;
      if (s !== "loud") { const now = find(l.id)(); if (now) studio.player.ungrip(now, s); }
      if (got?.length) { studio.jot(l.id, got, strum, s === "loud" ? null : s, moves.current); after?.(); }
    },
  };
}
/** The canvas under both, drawn before every picture at the size it has. */
function useScene(draw: (c: CanvasRenderingContext2D, W: number, H: number, tick: number, dt: number) => void) {
  const ref = useRef<HTMLCanvasElement>(null), last = useRef(0);
  useFrame((tick) => {
    const el = ref.current; if (!el) return; const dpr = Math.min(2, devicePixelRatio || 1), W = el.clientWidth, H = el.clientHeight; if (!W || !H) return;
    if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) { el.width = Math.round(W * dpr); el.height = Math.round(H * dpr); }
    const c = el.getContext("2d")!, now = performance.now(), dt = Math.min(0.1, (now - last.current) / 1000); last.current = now;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H); draw(c, W, H, tick, dt);
  });
  return ref;
}
const FONT = '"Geist Variable", system-ui, sans-serif';

/* ---------- the water ---------- */
type Spot = { t: number; x: number; y: number };
type Finger = Spot & { row: number; held: number[]; phase: number; trail: Spot[] };
/** Lines that were drawn, kept for as long as the notes they made are there. */
type Drawn = { from: number; pts: Spot[]; made: Set<string>; phase: number };
const drawn = new Map<number, Drawn[]>();
const key = (n: Pick<Note, "t" | "p">) => `${n.t}:${n.p}`;
/** What a place from left to right means for each control. */
const turned = (side: Surf["side"], x: number) => (side === "tone" ? 0.14 + 0.36 * x : x);

export function Waves({ l, base }: { l: Layer; base: number }) {
  const s = useStudio(), phone = usePhone(), fits = useChords(l), go = useGo(l, false), fingers = useRef(new Map<number, Finger>()), water = useRef({ W: 0, H: 0, now: new Float32Array(0), old: new Float32Array(0), due: 0, tick: 0 }), drums = l.kind === "drums", [touched, setTouched] = useState(false);
  const rows = useMemo(() => { if (drums) return padsOf(l); const out: number[] = []; let p = base + pc(s.piece.root - base); if (p - base > 6) p -= 12; for (; out.length < (phone ? 11 : 15) && p <= 108; p++) if (inKey(p, s.piece)) out.push(p); return out; }, [drums, l.pads, base, phone, s.piece.root, s.piece.minor, s.piece.scale]);
  const now = useRef({ rows, fits }); now.current = { rows, fits };
  const part = studio.part, empty = !part?.notes.length;

  /** What one place on the water plays at one moment. Notes on the beat belong to the chord, those between may pass. */
  const notes = (f: Finger, t: number): number[] => {
    const { rows, fits } = now.current, p = rows[Math.min(f.row, rows.length - 1)]; if (drums) return [p];
    const { surf, chords, piece } = studio.s, q = surf.follow && (!surf.every || t % BEAT === 0) ? settle(p, fits?.(t)) : p; return chords ? chordOn(q, piece) : [q];
  };
  const loud = (f: Finger, t: number) => (studio.s.surf.side === "loud" ? 26 + f.x * 96 : 94) + (t % BEAT === 0 ? 12 : t % (BEAT / 2) === 0 ? -2 : -14);
  const strike = (id: number, f: Finger) => { const t = studio.player.tick(), ps = notes(f, t); if (ps[0] === f.held[0]) return; f.held.forEach((p) => studio.player.up(`w${id}:${p}`)); f.held = ps; const now = find(l.id)(); if (now) ps.forEach((p) => studio.player.down(`w${id}:${p}`, now, p, clamp(Math.round(loud(f, BEAT)), 1, 127))); };
  const read = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width, 0, 1), y = clamp(1 - (e.clientY - r.top) / r.height, 0, 0.9999); return { x, y, row: Math.floor(y * now.current.rows.length) }; };
  const steer = (f: Finger) => { const { side } = studio.s.surf, t = studio.player.tick(); f.t = t; f.trail.push({ t, x: f.x, y: f.y }); if (f.trail.length > 600) f.trail.shift(); if (side === "loud") return; const v = turned(side, f.x), now = find(l.id)(); if (now) studio.player.grip(now, side, v); if (studio.player.sketch && studio.s.playing) go.moves.current.push({ t, v }); };
  const down = (e: React.PointerEvent) => {
    if (e.button || fingers.current.has(e.pointerId)) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setTouched(true);
    const id = e.pointerId, { every, side } = studio.s.surf, f: Finger = { ...read(e), t: 0, held: [], phase: 0, trail: [] }; studio.player.wake(); go.begin(side); fingers.current.set(id, f); steer(f);
    if (every) studio.player.pulse(`w${id}`, { layer: find(l.id), every, notes: (t) => notes(f, t), loud: (t) => loud(f, t) }); else strike(id, f);
  };
  const move = (e: React.PointerEvent) => { const f = fingers.current.get(e.pointerId); if (!f) return; Object.assign(f, read(e)); steer(f); if (f.held.length) strike(e.pointerId, f); };
  const up = (e: React.PointerEvent) => {
    const id = e.pointerId, f = fingers.current.get(id); if (!f) return; fingers.current.delete(id); f.held.forEach((p) => studio.player.up(`w${id}:${p}`));
    studio.player.unpulse(`w${id}`, () => { const was = new Set((studio.part?.notes ?? []).map(key)); go.end(() => {
      // The line stays on the water, and goes round with the notes it made.
      const x = studio.part; if (!x || f.trail.length < 2) return; const made = new Set(x.notes.map(key).filter((q) => !was.has(q))); if (!made.size) return;
      let sum = 0; const long = x.loop, pts = f.trail.map((q, i) => { const d = i ? q.t - f.trail[i - 1].t : 0; sum += d < 0 ? 0 : d; return { ...q, t: sum }; }), over = Math.max(0, sum - long);
      drawn.set(x.id, [...(drawn.get(x.id) ?? []).slice(-7), { from: f.trail[f.trail.length - 1].t - (sum - over), pts: pts.filter((q) => q.t >= over).map((q) => ({ ...q, t: q.t - over })), made, phase: 0 }]);
    }); });
  };
  useEffect(() => () => { for (const [id, f] of fingers.current) { f.held.forEach((p) => studio.player.up(`w${id}:${p}`)); studio.player.unpulse(`w${id}`); } fingers.current.clear(); }, [l.id]);

  const canvas = useScene((c, W, H, tick, dt) => {
    const q = water.current, cols = clamp(Math.round(W / 15), 22, 96), lines = clamp(Math.round(H / 13), 14, 44), { rows } = now.current, n = rows.length, still = calm(), x = studio.part, rel = x && studio.s.playing && tick >= x.at && tick < x.at + x.len ? (tick - x.at) % x.loop : -1;
    if (q.W !== cols || q.H !== lines) Object.assign(q, { W: cols, H: lines, now: new Float32Array(cols * lines), old: new Float32Array(cols * lines) });
    const yOf = (p: number) => { let i = rows.indexOf(p); if (i < 0) { i = rows.findIndex((r) => r > p); if (i <= 0) return -1; i -= 0.5; } return (i + 0.5) / n; }, push: { x: number; y: number; f: { phase: number }; row: number }[] = [...fingers.current.values()].map((f) => ({ x: f.x, y: f.y, f, row: f.row }));
    // Lines whose notes were taken away go with them.
    const here = new Set(x?.notes.map(key)), kept = x ? (drawn.get(x.id) ?? []).filter((d) => { let k = 0; for (const m of d.made) if (here.has(m)) k++; return k * 2 >= d.made.size; }) : [], mine = new Set(kept.flatMap((d) => [...d.made])), heads: { x: number; y: number }[] = [];
    if (x) for (const d of kept) { if (rel < 0) continue; const r = (((tick - d.from) % x.loop) + x.loop) % x.loop, end = d.pts[d.pts.length - 1].t; if (r > end) continue; let i = 0; while (i < d.pts.length - 2 && d.pts[i + 1].t <= r) i++; const a = d.pts[i], b = d.pts[i + 1], m = b.t > a.t ? clamp((r - a.t) / (b.t - a.t), 0, 1) : 0, h = { x: a.x + (b.x - a.x) * m, y: a.y + (b.y - a.y) * m }; heads.push(h); push.push({ ...h, f: d, row: h.y * n }); }
    q.due = Math.min(4, q.due + dt * 60);
    for (; q.due >= 1; q.due--) {
      const { now: a, old: b } = q;
      for (let j = 1; j < lines - 1; j++) for (let i = 1; i < cols - 1; i++) { const o = j * cols + i, v = a[o], next = 2 * v - b[o] + 0.2 * (a[o - 1] + a[o + 1] + a[o - cols] + a[o + cols] - 4 * v); b[o] = v + (next - v) * 0.985; }
      q.now = b; q.old = a;
      for (const p of push) { p.f.phase += (3 + p.row * 0.4) / 60; q.now[clamp(Math.round((1 - p.y) * (lines - 1)), 1, lines - 2) * cols + clamp(Math.round(p.x * (cols - 1)), 1, cols - 2)] = Math.sin(p.f.phase * Math.PI * 2) * 1.5; }
    }
    // Notes that came some other way drop into the water as the block goes round.
    if (x) for (const m of x.notes) { if (mine.has(key(m))) continue; const y = yOf(m.p); if (y < 0) continue; if (rel >= 0 && (q.tick <= rel ? m.t > q.tick && m.t <= rel : m.t <= rel)) q.now[clamp(Math.round((1 - y) * (lines - 1)), 1, lines - 2) * cols + clamp(Math.round((m.t / x.loop) * (cols - 1)), 1, cols - 2)] = 1.6; }
    q.tick = rel;
    const sx = W / cols, sy = H / lines;
    for (let j = 0; j < lines; j++) for (let i = 0; i < cols; i++) {
      const v = clamp(q.now[j * cols + i] * 1.6, -1, 1), a = Math.abs(v), d = 1.6 * (1 + a * 0.9);
      c.fillStyle = a < 0.05 ? "rgba(255,255,255,.17)" : v > 0.55 ? `rgb(247,${Math.round(250 - 95 * ((v - 0.55) / 0.45))},58)` : `rgba(${Math.round(255 - 21 * a)},${Math.round(255 - 5 * a)},${Math.round(255 - 189 * a)},${0.2 + a * 0.8})`;
      c.fillRect((i + 0.5) * sx - d / 2, (j + 0.5) * sy - d / 2 - (still ? 0 : v * 10), d, d);
    }
    const wash = c.createLinearGradient(0, H, 0, 0); wash.addColorStop(0, "#fca272"); wash.addColorStop(0.35, "#fae65d"); wash.addColorStop(0.7, "#f2fb56"); wash.addColorStop(1, "#b9b4cc");
    const line = (pts: readonly { x: number; y: number }[], alpha: number, wide = 2) => { if (pts.length < 2) return; c.globalAlpha = alpha; c.strokeStyle = wash; c.lineWidth = wide; c.lineJoin = "round"; c.lineCap = "round"; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x * W, (1 - p.y) * H) : c.moveTo(p.x * W, (1 - p.y) * H))); c.stroke(); c.globalAlpha = 1; };
    if (x && !drums) { c.fillStyle = "#fcfcfc"; for (const m of x.notes) { if (mine.has(key(m))) continue; const y = yOf(m.p); if (y >= 0) { c.globalAlpha = rel >= m.t && rel < m.t + m.d ? 1 : 0.42; c.fillRect((m.t / x.loop) * W, (1 - y) * H - 1.5, Math.max(4, (m.d / x.loop) * W - 2), 3); } } c.globalAlpha = 1; }
    // Before anything is played, a slow line shows what the water is for.
    if (!touched && !kept.length && !fingers.current.size && empty) { const t = still ? 1 : Math.min(1, (performance.now() / 4200) % 1.35), m = Math.round(60 * t); line(Array.from({ length: m }, (_, i) => ({ x: 0.16 + (0.68 * i) / 59, y: 0.5 + 0.22 * Math.sin((i / 59) * Math.PI * 2.6) })), 0.6); }
    for (const d of kept) line(d.pts, 0.75);
    // Which note each height is.
    c.font = `500 11px ${FONT}`; c.textBaseline = "middle"; c.textAlign = "left"; const lit = new Set([...fingers.current.values()].map((f) => f.row)), tight = H / n < 13 && !drums;
    const shade = c.createLinearGradient(0, 0, 56, 0); shade.addColorStop(0, "#09090a"); shade.addColorStop(0.72, "#09090a"); shade.addColorStop(1, "rgba(9,9,10,0)"); if (!drums) { c.fillStyle = shade; c.fillRect(0, 0, 56, H); }
    rows.forEach((p, i) => { const root = !drums && pc(p - studio.s.piece.root) === 0; if (tight && !root && !lit.has(i) && i % 2) return; c.fillStyle = lit.has(i) ? "#fcfcfc" : root || drums ? "rgba(252,252,252,.72)" : "rgba(252,252,252,.4)"; c.fillText(drums ? padName(l, p) : named(p), 12, H * (1 - (i + 0.5) / n)); });
    for (const f of fingers.current.values()) { line(f.trail, 1, 2.5); const y = Math.round(H * (1 - (f.row + 0.5) / n)) + 0.5; c.fillStyle = "rgba(255,255,255,.28)"; c.fillRect(0, y - 0.5, W, 1); c.fillStyle = "#fcfcfc"; c.fillRect(f.x * W - 5, (1 - f.y) * H - 5, 10, 10); }
    for (const h of heads) { c.fillStyle = "#fcfcfc"; c.fillRect(h.x * W - 4, (1 - h.y) * H - 4, 8, 8); }
  });
  const ends = { tone: [w("Darker"), w("Brighter")], loud: [w("Softer"), w("Louder")], room: [w("Dry"), w("More room")], echo: [w("Dry"), w("More echo")] }[s.surf.side];
  return (
    <div className="surf">
      <canvas ref={canvas} role="application" aria-label={w("Water. Drag to play: up is higher. The letter keys play notes too.")} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onContextMenu={(e) => e.preventDefault()} />
      {!touched && empty && <p className="surf-hint">{drums ? w("Press and drag. Each height is a drum.") : w("Press and drag. Up is higher, and every note fits.")}</p>}
      <p className="surf-ends" aria-hidden="true"><span>{ends[0]}</span><i /><span>{ends[1]}</span></p>
    </div>
  );
}

/* ---------- the strings ---------- */
const STRUMS: Record<Strum, { every: number; on: readonly number[] }> = { once: { every: 0, on: [] }, beat: { every: BEAT, on: [1] }, folk: { every: BEAT / 2, on: [1.1, 0, 1, 0.8, 0, 0.9, 1, 0.8] }, off: { every: BEAT / 2, on: [0, 1] } };
export function Strings({ l, base }: { l: Layer; base: number }) {
  const s = useStudio(), phone = usePhone(), fits = useChords(l), go = useGo(l, true), count = phone && innerWidth < innerHeight ? 9 : 14, amp = useRef(new Float32Array(24)), last = useRef(new Map<number, { x: number; at: number; v: number }>()), rings = useRef(new Map<number, number>()), row = useRef<HTMLDivElement>(null), seen = useRef(-1);
  const chord = s.surf.chord === 0 && !fits ? 1 : s.surf.chord, size = s.chords ? 4 : 3;
  /** The strings, lowest first, tuned to the chord that is picked. */
  const tuned = (t: number, which = chord): number[] => {
    const { piece } = studio.s, on = which > 0 ? new Set(chordAt(piece, which, size).map(pc)) : which === 0 ? fits?.(t) ?? new Set(chordAt(piece, 1, size).map(pc)) : null, low = which > 0 ? pc(chordAt(piece, which)[0]) : pc(piece.root), out: number[] = [];
    let p = base - 12 + pc(low - base); if (which === 0) p = base - 12; for (; out.length < count && p <= 108; p++) if (on ? on.has(pc(p)) : inKey(p, piece)) out.push(p); return out;
  };
  const held = useRef<number[]>([]);
  const pluck = (i: number, v: number) => {
    const p = tuned(studio.player.tick())[i], now = find(l.id)(); if (p === undefined || !now) return; const k = `s${i}`; clearTimeout(rings.current.get(i)); studio.player.up(k); studio.player.down(k, now, p, clamp(Math.round(v), 1, 127)); amp.current[i] = clamp(v / 100, 0.35, 1);
    rings.current.set(i, window.setTimeout(() => studio.player.up(k), 1100));
  };
  const at = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * count - 0.5; };
  const down = (e: React.PointerEvent) => { if (e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); studio.player.wake(); go.begin(); const x = at(e), i = clamp(Math.round(x), 0, count - 1); last.current.set(e.pointerId, { x, at: e.timeStamp, v: 84 }); pluck(i, 88); };
  // Crossing a string plucks it, and a faster hand plucks harder.
  const move = (e: React.PointerEvent) => { const f = last.current.get(e.pointerId); if (!f) return; const x = at(e), dt = Math.max(1, e.timeStamp - f.at), speed = Math.abs(x - f.x) / dt, up = x > f.x; f.v = f.v * 0.6 + clamp(52 + speed * 1500, 48, 122) * 0.4; const a = Math.min(x, f.x), b = Math.max(x, f.x), hit: number[] = []; for (let i = Math.ceil(a); i <= b; i++) if (i !== f.x && i >= 0 && i < count) hit.push(i); if (!up) hit.reverse(); hit.forEach((i) => pluck(i, f.v)); f.x = x; f.at = e.timeStamp; };
  const lift = (e: React.PointerEvent) => { if (last.current.delete(e.pointerId)) go.end(); };

  /** A chord button is a hand across all the strings, once or in a rhythm for as long as it stays down. */
  const press = (step: number) => {
    studio.setSurf({ chord: step }); studio.player.wake(); go.begin(); const { every, on } = STRUMS[studio.s.surf.strum], strings = (t: number) => tuned(t, step).slice(step < 0 ? 0 : size === 4 ? 2 : 1, phone ? 7 : 8);
    if (every) { studio.player.pulse("strum", { layer: find(l.id), every, spread: 4, notes: (t) => { strings(t).forEach((p) => { const i = tuned(t, step).indexOf(p); if (i >= 0) amp.current[i] = 0.8; }); return strings(t); }, loud: (t) => 88 * on[Math.floor((t % (every * on.length)) / every)] }); return () => studio.player.unpulse("strum", () => go.end()); }
    const now = find(l.id)(), ps = strings(studio.player.tick()), all = tuned(studio.player.tick(), step); if (!now) { go.end(); return () => {}; }
    let i = 0; const next = () => { if (i < ps.length) { const p = ps[i++], j = all.indexOf(p), k = `s${j}`; clearTimeout(rings.current.get(j)); studio.player.up(k); studio.player.down(k, now, p, 92 - i * 2); amp.current[j] = 0.9; rings.current.set(j, window.setTimeout(() => studio.player.up(k), 1400)); setTimeout(next, 14); } else go.end(); }; next();
    return () => {};
  };
  const off = useRef<(() => void) | null>(null), lets = () => { off.current?.(); off.current = null; }, STEPS = [1, 2, 3, 4, 5, 6, 7], names = STEPS.map((n) => chordName(chordAt(s.piece, n, size))), presses = useRef(press); presses.current = press;
  useEffect(() => {
    const kd = (e: KeyboardEvent) => { const n = /^Digit([1-7])$/.exec(e.code)?.[1]; if (!n || e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open], .pop") || document.activeElement instanceof HTMLInputElement) return; e.preventDefault(); lets(); off.current = presses.current(+n); }, ku = (e: KeyboardEvent) => { if (/^Digit[1-7]$/.test(e.code)) lets(); };
    addEventListener("keydown", kd); addEventListener("keyup", ku); addEventListener("pointerup", lets); addEventListener("pointercancel", lets); addEventListener("blur", lets);
    return () => { removeEventListener("keydown", kd); removeEventListener("keyup", ku); removeEventListener("pointerup", lets); removeEventListener("pointercancel", lets); removeEventListener("blur", lets); lets(); for (const [i, t] of rings.current) { clearTimeout(t); studio.player.up(`s${i}`); } };
  }, [l.id]);

  const canvas = useScene((c, W, H, tick, dt) => {
    const ps = tuned(tick), a = amp.current, x = studio.part, rel = x && studio.s.playing && tick >= x.at && tick < x.at + x.len ? (tick - x.at) % x.loop : -1, time = performance.now() / 1000, still = calm(); held.current = ps;
    // What the block plays moves the strings as well.
    if (x && rel >= 0) for (const m of x.notes) if (seen.current <= rel ? m.t > seen.current && m.t <= rel : m.t <= rel) { const i = ps.indexOf(m.p); if (i >= 0) a[i] = Math.max(a[i], (m.v / 127) * 0.8); } seen.current = rel;
    const here = fits?.(tick), one = here && STEPS.find((n) => { const y = chordAt(studio.s.piece, n).map(pc); return y.every((q) => here.has(q)); }); row.current?.querySelectorAll<HTMLElement>("[data-step]").forEach((el) => { const on = one === +el.dataset.step! && studio.s.playing; if (on !== "now" in el.dataset) { if (on) el.dataset.now = ""; else delete el.dataset.now; } });
    ps.forEach((p, i) => {
      a[i] *= Math.exp(-dt * 2.6); const px = ((i + 0.5) / count) * W, v = a[i], root = pc(p - (chord > 0 ? chordAt(studio.s.piece, chord)[0] : studio.s.piece.root)) === 0, wide = 1 + (1 - i / count) * 1.6;
      const mix = (from: number[], to: number[], m: number) => from.map((q, j) => Math.round(q + (to[j] - q) * m)), rgb = v > 0.45 ? mix([252, 162, 114], [234, 250, 66], (v - 0.45) / 0.55) : mix([118, 118, 124], [252, 162, 114], v / 0.45);
      c.strokeStyle = `rgb(${rgb.join()})`; c.lineWidth = wide; c.beginPath(); const sway = v * Math.min(15, W / count / 3) * (still ? 0 : Math.sin(time * (34 + i * 3)));
      c.moveTo(px, 0); c.quadraticCurveTo(px + sway * 2, H / 2 - 10, px, H - 22); c.stroke(); if (v > 0.06 && !still) { c.globalAlpha = 0.35; c.beginPath(); c.moveTo(px, 0); c.quadraticCurveTo(px - sway * 2, H / 2 - 10, px, H - 22); c.stroke(); c.globalAlpha = 1; }
      c.font = `500 11px ${FONT}`; c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillStyle = root ? "#fcfcfc" : "rgba(252,252,252,.5)"; c.fillText(named(p), px, H - 6);
    });
  });
  const button = (n: number, name: string, keys?: string) => <button key={n} type="button" data-step={n > 0 ? n : undefined} aria-pressed={chord === n} onPointerDown={(e) => { if (e.button) return; lets(); off.current = press(n); }} onClick={(e) => { if (!e.detail) { press(n)(); } }}><span>{name}</span>{keys && <kbd>{keys}</kbd>}</button>;
  return (
    <div className="surf surf-strings">
      <div className="surf-chords" ref={row} role="group" aria-label={w("Chords in this key")}>{fits && button(0, w("With the song"))}{STEPS.map((n) => button(n, names[n - 1], String(n)))}{button(-1, w("Scale"))}</div>
      <canvas ref={canvas} role="application" aria-label={w("Strings. Drag across them to strum. Number keys 1 to 7 play the chords.")} onPointerDown={down} onPointerMove={move} onPointerUp={lift} onPointerCancel={lift} onLostPointerCapture={lift} onContextMenu={(e) => e.preventDefault()} />
    </div>
  );
}
