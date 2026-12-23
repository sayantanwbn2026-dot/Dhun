import type { CSSProperties } from "react";

/* What each tool does, drawn from the things it works with. */
export const HUES = ["#f2fb56", "#fca272", "#9b7bff", "#f79b34", "#fcfcfc", "#b9b4cc"];
const wave = (seed: number, x0: number, x1: number, y: number, tall: number, n = 26) => Array.from({ length: n }, (_, i) => { const x = x0 + ((x1 - x0) * i) / (n - 1), v = Math.abs(Math.sin(i * (0.7 + seed * 0.31) + seed * 2) * Math.cos(i * 0.23 + seed)), h = Math.max(1, v * tall); return `M${x.toFixed(1)} ${(y - h).toFixed(1)}V${(y + h).toFixed(1)}`; }).join("");

/** One song on the left becomes six lines of its own on the right. */
export const SplitArt = ({ className = "sp-art" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 480 168" aria-hidden="true">
    <path d={wave(9, 6, 160, 84, 58)} stroke="#fcfcfc" />
    {HUES.map((c, i) => { const y = 14 + i * 28; return <g key={c} style={{ "--i": i } as CSSProperties}><path className="sp-art-way" d={`M176 84C230 84 220 ${y} 268 ${y}`} stroke={c} /><path d={wave(i + 1, 282, 474, y, 10)} stroke={c} /></g>; })}
  </svg>
);
/** Four pedals on one cable. */
export const PedalArt = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 480 168" aria-hidden="true">
    <path d="M0 112C24 112 18 84 40 84M136 84h24M256 84h24M376 84h24M440 84c22 0 16 28 40 28" stroke="#fcfcfc" />
    {[[40, "#fca272", 3], [160, "#f2fb56", 3], [280, "#9b7bff", 2], [400, "#f79b34", 1]].map(([x, c, n], k) => { const X = +x, W = k === 3 ? 40 : 96, m = +n; return <g key={k}><rect x={X} y="14" width={W} height="140" fill={String(c)} stroke="none" />{Array.from({ length: m }, (_, i) => { const cx = X + (W / m) * (i + 0.5), a = (-120 + ((k * 67 + i * 95) % 240)) * (Math.PI / 180); return <g key={i}><circle cx={cx} cy="46" r="11" fill="#0d0d0f" stroke="none" /><path d={`M${cx} 46L${(cx + Math.sin(a) * 9).toFixed(1)} ${(46 - Math.cos(a) * 9).toFixed(1)}`} stroke="#fcfcfc" /></g>; })}<circle cx={X + W / 2} cy="122" r="12" fill="#0d0d0f" stroke="none" /></g>; })}
  </svg>
);
/** The needle just before it reaches the middle. */
export const TuneArt = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 480 168" aria-hidden="true">
    {Array.from({ length: 25 }, (_, i) => { const x = 12 + i * 19, mid = i === 12, big = i % 6 === 0; return <path key={i} d={`M${x} 154V${mid ? 14 : big ? 78 : 108}`} stroke={mid ? "#fcfcfc" : big ? "#8a8a92" : "#4a4a50"} strokeWidth={mid ? 5 : 3} />; })}
    <path d="M207 154V14" stroke="#f2fb56" strokeWidth="9" />
  </svg>
);
