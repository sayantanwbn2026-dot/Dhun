import type { CSSProperties } from "react";
import { w } from "@/content/say";
import { Btn, FileButton } from "@/sideb/view/parts";
import { desk, useDesk } from "../desk";
import { mmss } from "./Waves";

export const FILES = "audio/*,video/*,.mp3,.wav,.flac,.m4a,.aac,.ogg,.opus,.wma,.aiff,.aif,.alac,.ape,.wv,.amr,.ac3,.dts,.mka,.caf,.mp4,.mov,.mkv,.webm,.avi,.wmv,.flv,.3gp,.m4v,.ts,.mpg,.mpeg";
export const HUES = ["#f2fb56", "#fca272", "#9b7bff", "#f79b34", "#fcfcfc", "#b9b4cc"];

/** One song on the left becomes six lines of its own on the right. */
export function Art() {
  const N = 26, wave = (seed: number, x0: number, x1: number, y: number, tall: number) => Array.from({ length: N }, (_, i) => { const x = x0 + ((x1 - x0) * i) / (N - 1), v = Math.abs(Math.sin(i * (0.7 + seed * 0.31) + seed * 2) * Math.cos(i * 0.23 + seed)), h = Math.max(1, v * tall); return `M${x.toFixed(1)} ${(y - h).toFixed(1)}V${(y + h).toFixed(1)}`; }).join("");
  return (
    <svg className="sp-art" viewBox="0 0 480 168" aria-hidden="true">
      <path d={wave(9, 6, 160, 84, 58)} stroke="var(--paper)" />
      {HUES.map((c, i) => { const y = 14 + i * 28; return <g key={c} style={{ "--i": i } as CSSProperties}><path className="sp-art-way" d={`M176 84C230 84 220 ${y} 268 ${y}`} stroke={c} /><path d={wave(i + 1, 282, 474, y, 10)} stroke={c} /></g>; })}
    </svg>
  );
}

export function Empty() {
  const s = useDesk();
  if (s.stage === "reading") return <section className="sp-empty"><h2>{s.name}</h2><p role="status">{w("Opening your song")}</p><div className="sp-bar" data-go={s.share ? undefined : ""}><i style={{ transform: `scaleX(${s.share})` }} /></div></section>;
  return (
    <section className="sp-empty">
      <Art />
      <h2>{w("Take any song apart")}</h2>
      <p>{w("Get the vocals, drums, bass, guitar and piano on their own. Mute any of them while the rest keeps playing.")}</p>
      {s.wrong && <p className="sp-wrong" role="alert">{s.wrong}</p>}
      {desk.able && <FileButton words={w("Choose a song")} pick={(f) => desk.open(f)} accept={FILES} className="btn sp-choose" />}
      <p className="sp-small">{w("Or drop it anywhere here. MP3, WAV, FLAC, M4A, MP4, MOV and most others work. Your song stays on your device.")}</p>
      {s.kept.length > 0 && <div className="sp-kept"><h3>{w("Songs you split")}</h3><ul>{s.kept.map((c) => <li key={c.id}><button type="button" onClick={() => void desk.back(c.id)}><b>{c.name}</b><span>{[c.artist, mmss(c.frames / 44100)].filter(Boolean).join(", ")}</span></button><Btn icon="bin" label={w("Delete {name} from this browser", { name: c.name })} onClick={() => void desk.forget(c.id)} /></li>)}</ul></div>}
    </section>
  );
}
