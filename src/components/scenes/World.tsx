import { useEffect, useRef, type CSSProperties } from "react";
import { CountryPick } from "@/components/ui/CountryPick";
import { Frame } from "@/components/ui/Frame";
import { between, useProgress } from "@/components/ui/useProgress";
import { useHeading } from "@/content/look";
import { useSay } from "@/content/say";
import type { Values } from "@/content/types";
import { INDIA } from "@/lib/pricing";
import { useShop } from "@/lib/shop";
import type { World as Map, Place } from "./worldMap";

/** Where the journey is, on the way from 0 to 1. */
const GO = 0.2, THERE = 0.5, BACK = 0.62, HOME = 0.9;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), mix = (a: number, b: number, t: number) => a + (b - a) * t;
type View = { x: number; y: number; z: number };
type Tag = { w: number; h: number };
type Stamp = { c: HTMLCanvasElement; half: number } | null;

/** A dot is drawn once in each size and then stamped, which is many times quicker than drawing thousands of circles. */
const stamps = new globalThis.Map<string, Stamp>();
function stamp(colour: string, radius: number, dpr: number): Stamp {
  const r = Math.round(radius * dpr * 4) / 4, key = `${colour} ${r} ${dpr}`, had = stamps.get(key);
  if (r < 0.4) return null;
  if (had) return had;
  const c = document.createElement("canvas"), side = Math.ceil(r) * 2 + 2, g = c.getContext("2d")!;
  c.width = c.height = side; g.fillStyle = colour; g.beginPath(); g.arc(side / 2, side / 2, r, 0, Math.PI * 2); g.fill();
  if (stamps.size > 400) stamps.clear();
  const made = { c, half: side / dpr / 2 };
  stamps.set(key, made);
  return made;
}

/** Why it costs less: from your country to India and back, on a map of dots. A record is as large as the price in that place. */
export function World({ v }: { v: Values }) {
  const H = useHeading(), say = useSay(), { region, setRegion, quote: q } = useShop();
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), tags = useRef<HTMLDivElement>(null);
  const map = useRef<Map | null>(null), words = useRef<HTMLDivElement>(null), drawn = useRef(""), size = useRef({ w: 0, h: 0, wide: true, top: 0, foot: 0, taken: [] as DOMRect[], ink: {} as Record<string, string>, tags: [] as Tag[] }), from = useRef<{ home: Place; view: View; since: number } | null>(null);
  const costs = { home: region.usd, india: INDIA.usd, here: q.plan.usd / q.plan.months };

  const draw = (p: number) => {
    const c = canvas.current, m = map.current, { w: W, h: Hh, wide, top, foot, taken, ink } = size.current;
    if (!c || !m || !W || !tags.current) return;
    const g = c.getContext("2d")!, large = W >= 768, home = m.place(region.code), india = m.place("IN")!, dpr = c.width / W;
    // On a phone it has the space between the words and the country list.
    const fx = W * (wide ? 0.72 : 0.5), fy = wide ? Hh * 0.47 : mix(top, foot, 0.56), room = { w: W * (wide ? 0.42 : 0.72), h: wide ? Hh * 0.56 : (foot - top) * 0.66 };
    const close = (at: Place): View => ({ x: at.x, y: at.y, z: Math.min(large ? 21 : 13, Math.max(large ? 11 : 7, Math.min(room.w / at.w, room.h / at.h))) });
    const start = home ?? { ...india, x: 10, y: 20 }, a = home ? close(home) : { x: 10, y: 20, z: W / 200 }, b = close(india);
    const both: View = { x: (start.x + india.x) / 2, y: (start.y + india.y) / 2, z: Math.min(b.z, Math.max(Math.min(room.w / (Math.abs(start.x - india.x) + 8), room.h / (Math.abs(start.y - india.y) + 8)), W / 420)) };
    // There, by way of a height from which both can be seen. Then back up.
    const go = ease(between(p, GO, THERE)), up = ease(between(p, BACK, HOME)), dip = Math.sin(Math.PI * go);
    let view: View = up > 0
      ? { x: mix(b.x, both.x, up), y: mix(b.y, both.y, up), z: Math.exp(mix(Math.log(b.z), Math.log(both.z), up)) }
      : { x: mix(a.x, b.x, go), y: mix(a.y, b.y, go), z: Math.exp(mix(mix(Math.log(a.z), Math.log(b.z), go), Math.min(Math.log(both.z), Math.log(a.z), Math.log(b.z)), dip * 0.8)) };
    // Another country was picked: the map travels there instead of jumping.
    const was = from.current;
    if (was) {
      const t = ease(Math.min(1, (performance.now() - was.since) / 700));
      if (t < 1) { view = { x: mix(was.view.x, view.x, t), y: mix(was.view.y, view.y, t), z: Math.exp(mix(Math.log(was.view.z), Math.log(view.z), t)) }; requestAnimationFrame(() => again()); } else from.current = null;
    }
    shown.current = view;
    // While the view rests there is nothing to draw again.
    const seen = between(p, GO + 0.12, THERE), line = between(p, BACK + 0.08, HOME), landed = between(p, HOME - 0.03, HOME + 0.05), now = [view.x, view.y, view.z, seen, line, landed, region.code].join();
    if (now === drawn.current) return;
    drawn.current = now;
    const px = (x: number) => fx + (x - view.x) * view.z, py = (y: number) => fy - (y - view.y) * view.z;

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, Hh);
    // From far away one dot in four stays, and grows to fill the others' room.
    const gap = view.z * m.step, fine = between(gap, large ? 7 : 5, large ? 11 : 7.6), r = gap * 0.29, big = r * (1 + (1 - fine) * 0.85), small = r * fine;
    // The words keep their side of the picture, so what would lie under them isn't drawn at all.
    const edge = taken[0]?.right ?? W * 0.43, [x0, y0, y1] = wide ? [edge - W * 0.1, 0, Hh] : [0, top, foot], land = [stamp(ink.track, big, dpr), stamp(ink.track, small, dpr)], own = [stamp(ink.lilac, big, dpr), stamp(ink.lilac, small, dpr)];
    const dot = (d: Map["dots"][number], [far, near]: Stamp[]) => {
      const s = d.far ? far : near, x = px(d.x), y = py(d.y);
      if (s && x > x0 - s.half && x < W + s.half && y > y0 - s.half && y < y1 + s.half) g.drawImage(s.c, x - s.half, y - s.half, s.half * 2, s.half * 2);
    };
    for (const d of m.dots) dot(d, d.code === region.code ? own : land);
    if (seen > 0) { const lit = [stamp(ink.yellow, big, dpr), stamp(ink.yellow, small, dpr)]; g.globalAlpha = seen; for (const d of m.dots) if (d.code === "IN") dot(d, lit); g.globalAlpha = 1; }
    // They fade out towards the words. What stands on the map doesn't.
    g.globalCompositeOperation = "destination-out";
    const fade = (from: number, to: number, box: [number, number, number, number]) => { const q = wide ? g.createLinearGradient(from, 0, to, 0) : g.createLinearGradient(0, from, 0, to); q.addColorStop(0, "#000"); q.addColorStop(1, "transparent"); g.fillStyle = q; g.fillRect(...box); };
    if (wide) fade(x0, edge + W * 0.16, [0, 0, edge + W * 0.16, Hh]);
    else { const tall = foot - top; fade(top, top + tall * 0.3, [0, 0, W, top + tall * 0.3]); fade(foot, foot - tall * 0.16, [0, foot - tall * 0.16, W, tall]); }
    g.globalCompositeOperation = "source-over";

    // The way back, drawn from India to you.
    const way = (at: View) => {
      const hx = fx + (start.x - at.x) * at.z, hy = fy - (start.y - at.y) * at.z, ix = fx + (india.x - at.x) * at.z, iy = fy - (india.y - at.y) * at.z, mx = (hx + ix) / 2, my = (hy + iy) / 2 - Math.hypot(hx - ix, hy - iy) * 0.24;
      return { hx, hy, ix, iy, on: (t: number) => [(1 - t) ** 2 * ix + 2 * t * (1 - t) * mx + t * t * hx, (1 - t) ** 2 * iy + 2 * t * (1 - t) * my + t * t * hy] as const };
    };
    const { hx, hy, ix, iy, on } = way(view);
    if (home && line > 0) {
      g.strokeStyle = ink.yellow; g.lineWidth = 2; g.beginPath(); g.moveTo(ix, iy);
      for (let t = 0.02; t < line; t += 0.02) g.lineTo(...on(t));
      g.lineTo(...on(line)); g.stroke();
    }
    // Records: their surface, not their width, is the price.
    const k = Math.min(large ? 13 : 10, W / 34, wide ? 99 : (foot - top) / 22), radius = (usd: number) => k * Math.sqrt(usd);
    const record = (x: number, y: number, R: number, colour: string) => {
      if (R < 0.5) return;
      g.fillStyle = ink.ink; g.beginPath(); g.arc(x, y, R + 3, 0, Math.PI * 2); g.fill();
      g.fillStyle = colour; g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "rgb(13 13 15 / 0.34)"; g.lineWidth = 1;
      for (let s = R - 4; s > Math.max(5, R * 0.42); s -= 4) { g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.stroke(); }
      g.fillStyle = ink.ink; g.beginPath(); g.arc(x, y, Math.max(1.6, R * 0.09), 0, Math.PI * 2); g.fill();
    };
    // Yours goes out of sight on the way to India, before it can pass behind the words.
    const r1 = radius(costs.home), r2 = radius(costs.india), side = (d: number) => between(d, r1 * 0.5, r1 * 1.1);
    const words = taken.filter((q) => hy + r1 + 40 > q.top && hy - r1 - 40 < q.bottom).reduce((far, q) => Math.max(far, q.right), 0), here = home ? Math.min(side(hx), side(W - hx), wide ? between(hx - r1 - words, 0, 24) : between(hy - r1, top - r1, top - 4)) : 0;
    g.globalAlpha = here; record(hx, hy, r1, ink.lilac); g.globalAlpha = 1;
    record(ix, iy, r2 * ease(seen), ink.yellow);
    if (home) record(hx, hy, radius(costs.here) * ease(landed), ink.yellow);

    // The prices beside them are text, so they stay sharp. Each keeps to the side that is free once everything is in view.
    const [one, two] = [...tags.current.children] as HTMLElement[], end = way(both), points = Array.from({ length: 41 }, (_, i) => end.on(i / 40));
    const spot = (side: string, box: Tag, x: number, y: number, R: number) => side === "right" ? [x + R + 6, y - box.h / 2] : side === "left" ? [x - R - 6 - box.w, y - box.h / 2] : [Math.min(W - 12 - box.w, Math.max(12, x - box.w / 2)), side === "above" ? y - R - 6 - box.h : y + R + 6];
    const free = (box: Tag, x: number, y: number, R: number, other: readonly [number, number], sides: string[]) => sides.find((side) => {
      const [l, t] = spot(side, box, x, y, R), r = l + box.w, b = t + box.h, hit = (px: number, py: number, air: number) => px > l - air && px < r + air && py > t - air && py < b + air;
      return l >= 12 && r <= W - 12 && t > (wide ? 0 : top) && b < (wide ? Hh - 76 : foot) && !taken.some((q) => l < q.right + 10 && r > q.left - 10 && t < q.bottom + 6 && b > q.top - 6) && !(r > W - 90 && b > Hh - 130) && !points.some(([a, c]) => hit(a, c, 3)) && !hit(other[0], other[1], 18);
    }) ?? sides[0];
    const put = (el: HTMLElement, box: Tag, side: string, x: number, y: number, R: number, o: number, second: number) => {
      const [l, t] = spot(side, box, x, y, R), lower = side === "below" ? 0 : (1 - second) * box.h * (side === "above" ? 0.5 : 0.25);
      el.dataset.side = side; el.style.opacity = String(o); el.style.transform = `translate(${l.toFixed(1)}px, ${(t + lower).toFixed(1)}px)`;
    };
    const [t1, t2] = size.current.tags;
    if (t1 && t2) {
      put(one, t1, free(t1, end.hx, end.hy, r1, [end.ix, end.iy], ["above", "right", "left", "below"]), hx, hy, r1, here, landed);
      put(two, t2, free(t2, end.ix, end.iy, r2, [end.hx, end.hy], ["right", "below", "left", "above"]), ix, iy, r2, seen, 1);
      (one.lastElementChild as HTMLElement).style.opacity = String(landed);
    }
  };
  const shown = useRef<View>({ x: 0, y: 0, z: 1 }), again = useProgress(box, { draw }), last = useRef(region.code);
  const measure = () => {
    drawn.current = "";
    // Where the words really are: the heading, and the sentence that stays at the end.
    const box = words.current!, [head, steps, pick] = [...box.children] as HTMLElement[], o = box.getBoundingClientRect(), range = document.createRange();
    size.current.taken = [head, matchMedia("(prefers-reduced-motion: reduce)").matches ? steps : steps.lastElementChild!].map((el) => { range.selectNodeContents(el); const r = range.getBoundingClientRect(); return new DOMRect(r.x - o.x, r.y - o.y, r.width, r.height); });
    size.current.wide = box.offsetWidth < size.current.w * 0.9;
    size.current.top = steps.offsetTop + steps.offsetHeight + 8; size.current.foot = pick.offsetTop - 8;
    size.current.tags = ([...tags.current!.children] as HTMLElement[]).map((t) => ({ w: t.offsetWidth, h: t.offsetHeight }));
  };
  useEffect(() => {
    const m = map.current;
    measure();
    if (last.current !== region.code && m && !matchMedia("(prefers-reduced-motion: reduce)").matches) from.current = { home: m.place(region.code)!, view: shown.current, since: performance.now() };
    last.current = region.code;
    again();
  });
  useEffect(() => {
    const c = canvas.current!, css = getComputedStyle(c);
    let here = true;
    const fit = () => {
      const W = c.clientWidth, Hh = c.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
      size.current = { ...size.current, w: W, h: Hh, ink: Object.fromEntries(["ink", "track", "lilac", "yellow"].map((n) => [n, css.getPropertyValue(`--${n}`).trim()])) };
      c.width = Math.round(W * dpr); c.height = Math.round(Hh * dpr);
      measure(); redraw.current();
    };
    const watch = new ResizeObserver(fit);
    watch.observe(c);
    void import("./worldMap").then(({ world }) => { if (here) { map.current = world(); redraw.current(); } });
    return () => { here = false; watch.disconnect(); };
  }, []);
  const redraw = useRef(again);
  redraw.current = again;
  return (
    <Frame label={say(v.title)} rules="" className="world">
      <div ref={box} className="scene world-in">
        <div className="scene-stage world-stage">
          <canvas ref={canvas} aria-hidden="true" />
          <div ref={tags} className="world-tags" aria-hidden="true">
            <p><b>{say("{home_month}")}</b><span>{say("{here_month}")}</span></p>
            <p><b>{say("{india}")}</b></p>
          </div>
          <div ref={words} className="world-say">
            <H className="head">{say(v.title)}</H>
            <ol className="world-steps title">{[v.one, v.two, v.three].map((s: string, i) => <li key={i} style={{ "--i": i } as CSSProperties}>{say(s)}</li>)}</ol>
            <div className="world-pick"><span id="world-country" className="quiet">{say(v.pick)}</span><CountryPick className="select" labelledBy="world-country" value={region.code} onChange={setRegion} /></div>
          </div>
        </div>
      </div>
    </Frame>
  );
}
