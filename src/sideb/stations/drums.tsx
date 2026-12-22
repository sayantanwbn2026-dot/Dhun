import { useEffect, useRef, useState } from "react";
import { GROOVES, VOICES, type Voice } from "../data";
import { sb, useSideB } from "../engine/engine";
import { Action, Choice, Hold, Slide, Toggle, useCompact } from "../kit";

export const PAD_KEYS = ["Z", "X", "C", "V", "B", "N"];
const NAMES: Record<Voice, string> = { kick: "Kick", snare: "Snare", hat: "Hat", open: "Open", perc: "Perc", clap: "Clap" };
const HIT = ["silent", "on", "accent"], SURFACE = ["", "#8d923a", "#eafa42"];

export function DrumsStage() {
  const s = useSideB(), compact = useCompact();
  const grid = useRef<HTMLDivElement>(null), line = useRef<HTMLElement>(null), pads = useRef<HTMLDivElement>(null);
  const paint = useRef<number | null>(null), edited = useRef(false);
  const [half, setHalf] = useState<0 | 1>(0), [focus, setFocus] = useState(0);
  const span = compact ? 8 : 16, from = compact ? half * 8 : 0;
  const view = useRef({ span, from, compact }); view.current = { span, from, compact };

  useEffect(() => {
    const offSound = sb.onSound((e) => {
      if (e.kind !== "drum") return;
      const row = VOICES.indexOf(e.voice);
      if (e.step >= 0) {
        const i = row * 16 + (e.step % 16), cell = grid.current?.querySelector<HTMLElement>(`[data-i="${i}"]`);
        if (cell) cell.animate([{ background: "#fff" }, { background: SURFACE[sb.s.grid[i]] || "#17171a" }], { duration: 120, easing: "ease-out" });
      }
      const pad = pads.current?.children[row] as HTMLElement | undefined;
      pad?.animate([{ background: e.v > 0.85 ? "#eafa42" : "#8d923a" }, { background: "#17171a" }], { duration: 160, easing: "ease-out" });
    });
    const offFrame = sb.onFrame((t) => {
      const v = view.current, deck = sb.deckAt(t);
      if (!line.current) return;
      if (!deck) { line.current.style.opacity = "0"; return; }
      const at = ((sb.stepAt(t) % 16) + 16) % 16;
      if (v.compact && !edited.current && sb.on) setHalf(at >= 8 ? 1 : 0);
      const x = (at - v.from) / v.span;
      line.current.style.opacity = x >= 0 && x <= 1 ? "1" : "0";
      line.current.style.left = `${x * 100}%`;
    });
    return () => { offSound(); offFrame(); };
  }, []);

  const down = (i: number) => { edited.current = true; const next = (sb.s.grid[i] + 1) % 3; paint.current = next; sb.setCell(i, next); };
  const over = (e: React.PointerEvent) => {
    if (paint.current === null) return;
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-i]");
    if (el) sb.setCell(+el.dataset.i!, paint.current);
  };
  const keys = (e: React.KeyboardEvent, i: number) => {
    const move = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 16, ArrowUp: -16 }[e.key];
    if (move === undefined) return;
    e.preventDefault(); e.stopPropagation();
    const n = i + move;
    if (n < 0 || n > 95 || (Math.abs(move) === 1 && Math.floor(n / 16) !== Math.floor(i / 16))) return;
    if (compact) { edited.current = true; setHalf(n % 16 >= 8 ? 1 : 0); }
    setFocus(n);
    requestAnimationFrame(() => grid.current?.querySelector<HTMLElement>(`[data-i="${n}"]`)?.focus());
  };
  const hit = (e: React.PointerEvent<HTMLElement>, v: Voice) => {
    const el = e.currentTarget, r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    el.setPointerCapture(e.pointerId);
    sb.pad(v, 1 - 0.45 * Math.min(1, Math.hypot(x / r.width - 0.5, y / r.height - 0.5) / 0.6));
    const ring = el.querySelector("i")!;
    ring.style.left = `${x}px`; ring.style.top = `${y}px`;
    ring.animate([{ transform: "translate(-50%,-50%) scale(0.05)", opacity: 1 }, { transform: "translate(-50%,-50%) scale(1)", opacity: 0 }], { duration: 380, easing: "cubic-bezier(0.16,1,0.3,1)" });
  };
  const up = (v: Voice) => () => sb.padUp(v);

  return (
    <div className="sb-drums">
      {compact && (
        <div className="sb-half" role="group" aria-label="Half of the bar">
          {([0, 1] as const).map((h) => <button key={h} type="button" aria-pressed={half === h} onClick={() => { edited.current = true; setHalf(h); }}>{h ? "Steps 9 to 16" : "Steps 1 to 8"}</button>)}
        </div>
      )}
      <div className="sb-rows" aria-hidden="true">{VOICES.map((v) => <span key={v}>{NAMES[v]}</span>)}</div>
      <div className="sb-grid" ref={grid} role="group" aria-label="Beat, six sounds by sixteen steps" style={{ "--steps": span } as React.CSSProperties}
        onPointerMove={over} onPointerUp={() => (paint.current = null)} onPointerCancel={() => (paint.current = null)} onLostPointerCapture={() => (paint.current = null)}>
        {VOICES.map((v, r) => Array.from({ length: span }, (_, c) => {
          const i = r * 16 + from + c, value = s.grid[i];
          return <button key={i} type="button" data-i={i} data-v={value} data-beat={c % 4 === 0 || undefined} data-play="" tabIndex={i === focus || (compact && i === from && focus % 16 >= from + 8) ? 0 : -1}
            aria-pressed={value > 0} aria-label={`${NAMES[v]}, step ${(i % 16) + 1}, ${HIT[value]}`}
            onPointerDown={(e) => { e.currentTarget.releasePointerCapture?.(e.pointerId); down(i); }} onKeyDown={(e) => { keys(e, i); if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); e.stopPropagation(); sb.setCell(i, (value + 1) % 3); } }} onFocus={() => setFocus(i)} />;
        }))}
        <b className="sb-head" ref={line} aria-hidden="true" />
      </div>
      <div className="sb-pads" ref={pads}>
        {VOICES.map((v, i) => (
          <button key={v} type="button" data-play="" aria-label={`${NAMES[v]} pad, key ${PAD_KEYS[i]}`} onPointerDown={(e) => hit(e, v)} onPointerUp={up(v)} onPointerCancel={up(v)} onLostPointerCapture={up(v)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.repeat) sb.pad(v, 0.9); }} onKeyUp={up(v)}>
            <i /><span>{NAMES[v]}</span>{!compact && <kbd>{PAD_KEYS[i]}</kbd>}
          </button>
        ))}
      </div>
    </div>
  );
}

export function DrumsControls() {
  const s = useSideB(), timer = useRef(0);
  const wipe = () => {
    sb.setGrid(new Uint8Array(96), s.grid);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => sb.set({ undo: null }), 5000);
  };
  return (
    <>
      <Toggle label="Write" on={s.write} onChange={(write) => sb.set({ write })} />
      <Slide label="Swing" value={Math.round(s.swing * 100)} min={50} max={66} step={1} text={`${Math.round(s.swing * 100)}%`} reset={Math.round(GROOVES[s.groove].swing * 100)} onChange={(v) => sb.set({ swing: v / 100 })} />
      <Choice label="Kit" value={s.kit} options={[[0, "Dusty"], [1, "Clean"], [2, "Hard"]]} onPick={(kit) => { sb.set({ kit }); if (sb.ctx) sb.applyKit(); }} />
      <Hold label="Roll" on={s.roll} onHold={(roll) => sb.set({ roll })}>Hold with a pad</Hold>
      <Action label="Surprise" onClick={() => sb.deal()}>Deal a beat</Action>
      {s.undo ? <Action label="Clear" onClick={() => sb.setGrid(s.undo!)}>Undo</Action> : <Action label="Clear" onClick={wipe}>Wipe</Action>}
    </>
  );
}
