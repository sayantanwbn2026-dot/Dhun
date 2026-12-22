import { useEffect, useRef, useState } from "react";
import { sb, useSideB } from "../engine/engine";
import { stepPos } from "../engine/synth";
import { Action, Canvas, Choice, Hold, Row, Slide, Toggle, type Scene } from "../kit";

const peaks = new WeakMap<AudioBuffer, { p: Float32Array; top: number }>();
const BIN = 512;
function peaksOf(b: AudioBuffer) {
  let found = peaks.get(b);
  if (!found) {
    const d = b.getChannelData(0);
    const p = new Float32Array(Math.ceil(d.length / BIN));
    for (let i = 0; i < d.length; i++) { const k = (i / BIN) | 0, v = Math.abs(d[i]); if (v > p[k]) p[k] = v; }
    peaks.set(b, (found = { p, top: Math.max(0.05, p.reduce((a, v) => Math.max(a, v), 0)) }));
  }
  return found;
}

/** The record itself is the page's one 3D scene. This is the groove it is playing. */
function strip({ ctx, w, h, u }: Scene, heard: number) {
  const mid = Math.round(w / 2), deck = sb.deckAt(heard);
  if (deck) {
    const { p, top } = peaksOf(deck.buffer), n = p.length, pos = deck.posAt(heard) / BIN;
    const gap = Math.max(3, 4 * u), per = (gap / w) * 340, bar = Math.max(1.5, gap * 0.55);
    const own = !!sb.s.track, step = deck.step / BIN, sung = (k: number) => {
      const s = (((k % n) + n) % n) / step;
      return !own && [4, 11].some((v) => { const d = (s % 16) - stepPos(v, 1, sb.s.swing); return d > -0.2 && d < 1.8; });
    };
    const first = Math.ceil((pos - (mid / gap) * per) / per);
    for (let i = first; ; i++) {
      const k = i * per, x = mid + ((k - pos) / per) * gap;
      if (x > w) break;
      let v = 0;
      for (let j = 0; j < per; j++) v = Math.max(v, p[(((Math.round(k + j)) % n) + n) % n]);
      ctx.fillStyle = sung(k) ? "#f79b34" : "#8d923a";
      const y = Math.max(1, (v / top) ** 0.7 * h);
      ctx.fillRect(x, (h - y) / 2, bar, y);
    }
  }
  ctx.fillStyle = "#eafa42";
  ctx.fillRect(mid - 1, 0, 2, h);
}

export function VinylStage() {
  const s = useSideB();
  // A track can be dropped anywhere on the page while the record is up.
  useEffect(() => {
    const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes("Files")) e.preventDefault(); };
    const drop = (e: DragEvent) => { const f = e.dataTransfer?.files[0]; if (f) { e.preventDefault(); void sb.load(f); } };
    addEventListener("dragover", over); addEventListener("drop", drop);
    return () => { removeEventListener("dragover", over); removeEventListener("drop", drop); };
  }, []);
  return (
    <div className="sb-deck">
      <Canvas draw={strip} className="sb-strip" />
      {s.trackError && <p className="sb-note" role="alert">{s.trackError}</p>}
    </div>
  );
}

export function VinylControls() {
  const s = useSideB(), file = useRef<HTMLInputElement>(null), [taps, setTaps] = useState(0);
  return (
    <>
      <Choice label="Speed" value={s.fast ? 45 : 33} options={[[33, "33"], [45, "45"]]} onPick={(v) => sb.setSpeed(v === 45)} />
      <Slide label="Pitch" value={s.pitch} min={-8} max={8} step={0.1} stop={0} reset={0} text={`${s.pitch > 0 ? "+" : ""}${s.pitch.toFixed(1)}%`} onChange={(v) => sb.setPitch(v)} />
      <Hold label="Cut" on={s.cut} onHold={(v) => { if (v && !sb.on) sb.power(); sb.setCut(v); }}>Hold</Hold>
      <Action label="Brake" onClick={() => sb.brake()}>{s.braked ? "Start" : "Stop"}</Action>
      {s.track && !s.track.bpm
        ? <Row label="Tap tempo"><button type="button" className="sb-act" onPointerDown={(e) => setTaps(sb.tapTempo(e.timeStamp) % 4)} onKeyDown={(e) => { if (e.key === "Enter" && !e.repeat) setTaps(sb.tapTempo(e.timeStamp) % 4); }}>{taps ? `${4 - taps} more` : "Tap 4 times"}</button></Row>
        : <Toggle label="Beat" on={s.beat} onChange={(beat) => sb.set({ beat })} />}
      {s.track ? <Action label="Your track" onClick={() => { setTaps(0); sb.eject(); }}>Eject</Action> : <Action label="Your track" onClick={() => file.current?.click()}>Load</Action>}
      <input ref={file} type="file" accept="audio/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void sb.load(f); e.target.value = ""; }} />
    </>
  );
}
