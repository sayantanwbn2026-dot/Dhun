import { sb, useSideB } from "../engine/engine";
import { stepPos } from "../engine/synth";
import { Action, Canvas, Choice, Hold, Slide, Toggle, type Scene } from "../kit";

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
    const { p, top } = peaksOf(deck.buffer), n = p.length, pos = deck.place(deck.posAt(heard)) / BIN, own = !!sb.s.track;
    const gap = Math.max(3, 4 * u), per = (gap / w) * 340, bar = Math.max(1.5, gap * 0.55);
    const step = deck.step / BIN, sung = (k: number) => {
      const s = (((k % n) + n) % n) / step;
      return !own && [4, 11].some((v) => { const d = (s % 16) - stepPos(v, 1, sb.s.swing); return d > -0.2 && d < 1.8; });
    };
    const first = Math.ceil((pos - (mid / gap) * per) / per);
    for (let i = first; ; i++) {
      const k = i * per, x = mid + ((k - pos) / per) * gap;
      if (x > w) break;
      if (own && (k < 0 || k >= n)) continue;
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

export const VinylStage = () => <div className="sb-deck"><Canvas draw={strip} className="sb-strip" /></div>;

export function VinylControls() {
  const s = useSideB();
  return (
    <>
      <Choice label="Speed" value={s.fast ? 45 : 33} options={[[33, "33"], [45, "45"]]} onPick={(v) => sb.setSpeed(v === 45)} />
      <Slide label="Pitch" value={s.pitch} min={-8} max={8} step={0.1} stop={0} reset={0} text={`${s.pitch > 0 ? "+" : ""}${s.pitch.toFixed(1)}%`} onChange={(v) => sb.setPitch(v)} />
      <Hold label="Cut" on={s.cut} onHold={(v) => { if (v && !sb.on) sb.power(); sb.setCut(v); }}>Hold</Hold>
      <Action label="Brake" onClick={() => sb.brake()}>{s.braked ? "Start" : "Stop"}</Action>
      {sb.timed && <Toggle label="Beat" on={s.beat} onChange={(beat) => sb.set({ beat })} />}
      <Action label="Your song" onClick={() => (s.track ? sb.eject() : sb.go("song"))}>{s.track ? "Remove" : "Bring one"}</Action>
    </>
  );
}
