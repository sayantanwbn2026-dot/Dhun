import { useEffect, useRef, useState } from "react";
import { sb } from "../engine/engine";
import { Action, Canvas, Choice, Row, save, store, useCompact, type Scene } from "../kit";
import { CONFIG } from "@/config";

type Phase = "idle" | "listen" | "dark" | "result";
type Result = { avg: number; drift: number; errs: (number | null)[]; bars: number };
const BARS = [2, 4, 8];
const LINE = (ms: number) => ms < 12 ? "You are the click." : ms < 25 ? "Hire this drummer." : ms < 45 ? "Solid. People would dance." : ms < 80 ? "Loose, in a charming way." : "Free jazz. We respect it.";
const DRIFT = (d: number) => Math.abs(d) < 1 ? "No drift" : `${d < 0 ? "Rushed" : "Dragged"} by ${Math.round(Math.abs(d))} ms per bar`;

/** Kept outside React: the clock runs whether or not anything is drawn. */
const game = { phase: "idle" as Phase, round: 0, open: 0, t0: 0, t1: 0, t2: 0, beat: 0.5, taps: [] as number[], result: null as Result | null, shown: 0, best: null as number | null };
const watchers = new Set<() => void>();
const say = () => watchers.forEach((f) => f());
function useGame() { const [, go] = useState(0); useEffect(() => { const f = () => go((n) => n + 1); watchers.add(f); return () => { watchers.delete(f); }; }, []); return game; }

export function score(taps: number[], t0: number, t1: number, t2: number, beat: number): Result {
  const nearest = (from: number, to: number) => {
    const n = Math.round((to - from) / beat), out: (number | null)[] = Array(n).fill(null);
    for (const t of taps) { const i = Math.round((t - from) / beat); if (i < 0 || i >= n) continue; const e = (t - from - i * beat) * 1000; if (out[i] === null || Math.abs(e) < Math.abs(out[i]!)) out[i] = e; }
    return out;
  };
  const heard = nearest(t0, t1).filter((v): v is number => v !== null).sort((a, b) => a - b);
  // Their own delay, including the headphones', measured while they could still hear.
  const own = heard.length ? (heard[(heard.length - 1) >> 1] + heard[heard.length >> 1]) / 2 : 0;
  const errs = nearest(t1, t2).map((v) => (v === null ? null : v - own));
  const avg = errs.reduce<number>((a, v) => a + (v === null ? 120 : Math.min(120, Math.abs(v))), 0) / errs.length;
  const pts = errs.map((v, i) => [i, v] as const).filter((p): p is readonly [number, number] => p[1] !== null);
  const mx = pts.reduce((a, p) => a + p[0], 0) / (pts.length || 1), my = pts.reduce((a, p) => a + p[1], 0) / (pts.length || 1);
  const den = pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0);
  return { avg, drift: den ? (pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / den) * 4 : 0, errs, bars: errs.length / 4 };
}

function begin() {
  if (!sb.on || !sb.deck) return;
  sb.touch("tempo");
  game.beat = sb.stepDur * 4;
  game.t0 = sb.nextBar(0.1); game.t1 = game.t0 + game.beat * 8; game.t2 = game.t1 + game.beat * 4 * BARS[game.round];
  game.taps = []; game.result = null; game.phase = "listen";
  sb.setBlack(true, game.t1 - 0.06); sb.setBlack(false, game.t2);
  sb.set({ say: "Tap every beat. The music will stop in two bars." });
  say();
}
function stop() { if (game.phase === "listen" || game.phase === "dark") { sb.setBlack(false); game.phase = "idle"; say(); } }
function tap(stamp: number) {
  if (!sb.on) { sb.power(); return; }
  if (game.phase === "idle") begin();
  if (game.phase === "listen" || game.phase === "dark") game.taps.push(sb.heardAtEvent(stamp));
}

export function TempoStage() {
  const g = useGame(), compact = useCompact(), root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (game.best === null) { const b = Number(store.get("tempo")); if (b > 0) game.best = b; }
    const key = (e: Event) => tap((e as CustomEvent<number>).detail);
    addEventListener("sideb-tap", key);
    const off = sb.onFrame((t) => {
      if (game.phase === "listen" && t >= game.t1) { game.phase = "dark"; document.documentElement.dataset.dark = ""; say(); }
      if (game.phase === "dark" && t >= game.t2 + game.beat * 0.5) {
        const r = score(game.taps, game.t0, game.t1, game.t2, game.beat);
        game.result = r; game.phase = "result"; game.shown = t; game.open = Math.max(game.open, Math.min(2, game.round + 1));
        if (game.best === null || r.avg < game.best) { game.best = r.avg; store.set("tempo", String(Math.round(r.avg * 10) / 10)); }
        sb.set({ say: `${Math.round(r.avg)} milliseconds off on average. ${LINE(r.avg)} ${DRIFT(r.drift)}.` });
        say();
      }
      if (game.phase !== "dark" || t >= game.t2) delete document.documentElement.dataset.dark;
      if (!sb.on) stop();
    });
    return () => { removeEventListener("sideb-tap", key); off(); stop(); delete document.documentElement.dataset.dark; };
  }, []);

  const draw = (s: Scene, t: number) => {
    if (game.phase === "result" && game.result) return signature(s, game.result, (t - game.shown) / game.beat, 0.5);
    const { ctx, w, h, u } = s, y = Math.round(h * 0.5) + 0.5;
    ctx.fillStyle = "rgba(255,255,255,0.4)"; ctx.fillRect(0, y, w, 1);
    if (game.phase !== "listen") return;
    for (let i = 0; i < 8; i++) { const x = ((i + 0.5) / 8) * w, on = t >= game.t0 + i * game.beat, k = (on ? 5 : 3) * u; ctx.fillStyle = on ? "#eafa42" : "#fcfcfc"; ctx.fillRect(x - k, y - k, k * 2, k * 2); }
  };
  const r = g.result;
  return (
    <div className="sb-tempo" ref={root} data-phase={g.phase} onPointerDown={(e) => { if (e.isPrimary && game.phase !== "result") tap(e.timeStamp); }}>
      <Canvas draw={draw} className="sb-fill" />
      {g.phase === "result" && r ? (
        <div className="sb-score"><p className="sunrise">{Math.round(r.avg)} ms</p><p className="title">{LINE(r.avg)}</p></div>
      ) : g.phase === "dark" ? null : (
        <p className="sb-score title">{g.phase === "listen" ? "Tap every beat." : `Tap ${compact ? "here" : "here or press Space"} to start. ${BARS[g.round]} silent bars.`}</p>
      )}
      {g.phase === "result" && r && <p className="sb-drift">{DRIFT(r.drift)}</p>}
    </div>
  );
}

/** Early taps fall left of their beat, late ones right. A steady hand draws a straight line. */
function signature({ ctx, w, h, u }: Scene, r: Result, beats: number, at: number) {
  const n = r.errs.length, y = Math.round(h * at) + 0.5, gap = w / n, rise = Math.min(h * 0.16, 90 * u);
  ctx.fillStyle = "rgba(255,255,255,0.4)"; ctx.fillRect(0, y, w, 1);
  const seen = Math.min(n, Math.floor((beats / 4) * n) + 1), pts: [number, number][] = [];
  r.errs.forEach((e, i) => {
    const x = (i + 0.5) * gap;
    ctx.fillStyle = "#fcfcfc"; ctx.fillRect(x - 3 * u, y - 3 * u, 6 * u, 6 * u);
    if (i >= seen || e === null) return;
    const off = Math.max(-1, Math.min(1, e / 60));
    ctx.fillStyle = "#eafa42"; ctx.fillRect(x + off * gap * 0.5 - 1, y - 18 * u, 2, 36 * u);
    pts.push([x, y - off * rise]);
  });
  if (pts.length < 2) return;
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, "#fca272"); g.addColorStop(0.3, "#f2fb56"); g.addColorStop(0.8, "#f2fb56"); g.addColorStop(1, "#b9b4cc");
  ctx.strokeStyle = g; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(...pts[0]);
  for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], m = (a[0] + b[0]) / 2; ctx.bezierCurveTo(m, a[1], m, b[1], b[0], b[1]); }
  ctx.stroke();
}

function card(r: Result) {
  const c = document.createElement("canvas"); c.width = 1080; c.height = 1920;
  const x = c.getContext("2d")!;
  x.fillStyle = "#0d0d0f"; x.fillRect(0, 0, 1080, 1920);
  x.fillStyle = "#fcfcfc"; x.font = '600 64px "Geist Mono Variable"'; x.fillText(CONFIG.brand, 80, 150);
  const g = x.createLinearGradient(0, 760, 0, 500); g.addColorStop(0, "#fca272"); g.addColorStop(0.4, "#f2fb56"); g.addColorStop(1, "#b9b4cc");
  x.fillStyle = g; x.font = '700 240px "Geist Mono Variable"'; x.fillText(`${Math.round(r.avg)} ms`, 70, 740);
  x.fillStyle = "#fcfcfc"; x.font = '400 56px "Geist Variable"'; x.fillText(LINE(r.avg), 80, 850);
  x.save(); x.translate(80, 960); signature({ ctx: x, w: 920, h: 520, u: 1.6 }, r, 99, 0.5); x.restore();
  x.fillStyle = "#a3a3a8"; x.font = '400 40px "Geist Variable"'; x.fillText(`${r.bars} silent bars. ${DRIFT(r.drift)}.`, 80, 1600);
  c.toBlob((b) => b && save(b, "side-b-tempo.png"));
}

export function TempoControls() {
  const g = useGame();
  return (
    <>
      <Choice label="Silent bars" value={g.round} options={BARS.slice(0, g.open + 1).map((b, i) => [i, String(b)] as const)} onPick={(i) => { stop(); game.round = i; game.phase = "idle"; say(); }} />
      <Row label="Best">{g.best === null ? "None yet" : `${Math.round(g.best)} ms`}</Row>
      {g.phase === "result" && <Action label="Another go" onClick={() => { game.phase = "idle"; say(); }}>Again</Action>}
      {g.phase === "result" && g.open > g.round && <Action label={`${BARS[g.round + 1]} bars`} onClick={() => { game.round++; game.phase = "idle"; say(); }}>Next round</Action>}
      {g.result && <Action label="Card" onClick={() => card(g.result!)}>Save image</Action>}
    </>
  );
}
