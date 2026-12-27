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

/* The start page's four drawings: one line weight, one size, and yellow only on the part that matters. */
const Line = ({ d, lit }: { d: string; lit: string }) => <svg className="sb-art" viewBox="0 0 96 64" aria-hidden="true"><path d={d} /><path d={lit} data-lit="" /></svg>;
/** Clips on three tracks. */
const StudioLine = <Line d="M2 24.5h40v15H2zM50 24.5h44v15H50zM26 45.5h52v15H26z" lit="M2 3.5h60v15H2z" />;
/** A pedal on its cable. */
const GuitarLine = <Line d="M28.5 4.5h39v55h-39zM2 32h26.5M67.5 32H94M42 44a6 6 0 1 0 12 0a6 6 0 1 0 -12 0" lit="M40 12v10M48 12v10M56 12v10" />;
/** One wave becomes three. */
const SplitterLine = <Line d="M3 26v12M9 18v28M15 8v48M21 20v24M27 27v10M36 32h10M46 32C54 32 52 54 60 54M46 32h14M66 28v8M72 25v14M78 29v6M84 24v16M90 29v6M66 51v6M72 47v14M78 50v8M84 52v4M90 49v10" lit="M46 32C54 32 52 10 60 10M66 7v6M72 3v14M78 6v8M84 4v12M90 8v4" />;
/** The needle in the middle. */
const TunerLine = <Line d="M4 36v24M15 46v14M26 46v14M37 46v14M59 46v14M70 46v14M81 46v14M92 36v24" lit="M48 4v56" />;
export const LINES = { studio: StudioLine, guitar: GuitarLine, splitter: SplitterLine, tuner: TunerLine };
