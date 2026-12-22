import { useEffect, useRef, useState } from "react";
import { ACCEPT, sb, useSideB, type Track } from "../engine/engine";
import { BIN, type Shape } from "../engine/song";
import { Action, Canvas, Choice, Row, Slide, Toggle, useCalm, useCompact, type Scene } from "../kit";

/** From bass to treble, the same sunrise as the headings. */
const TONES = (() => {
  const stops = [[247, 155, 52], [250, 230, 93], [234, 250, 66], [252, 252, 252]];
  return Array.from({ length: 24 }, (_, i) => {
    const at = (i / 23) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(at)), f = at - k;
    return `rgb(${stops[k].map((v, c) => Math.round(v + (stops[k + 1][c] - v) * f)).join(",")})`;
  });
})();
const toneOf = (v: number) => TONES[Math.max(0, Math.min(23, Math.round(v * 23)))];
export const clock = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0")}`;

/** Where the needle is in the song, in samples. */
function here(t: number) { const d = sb.deckAt(t); return d && sb.s.track ? d.place(d.posAt(t)) : 0; }
/** How many samples one pixel of the close-up stands for. */
const scale = (w: number) => ((w < 600 ? 3.6 : 6) * (sb.deck?.buffer.sampleRate ?? 44100)) / w;

function closeUp({ ctx, w, h, u }: Scene, heard: number) {
  const tr = sb.s.track, d = sb.deckAt(heard);
  if (!tr || !d) return;
  const pos = here(heard), mid = Math.round(w / 2), per = scale(w), { peak, tone, top } = tr.shape, foot = Math.max(16, 22 * u), H = h - foot, c = H / 2;
  if (d.loop) {
    const a = mid + (d.loop.a - pos) / per, b = a + d.loop.len / per;
    ctx.fillStyle = "rgba(234,250,66,0.09)"; ctx.fillRect(a, 0, b - a, H);
    ctx.fillStyle = "#eafa42"; for (const x of [a, b]) ctx.fillRect(Math.round(x) - 1, 0, 2, H);
  }
  if (tr.bpm) {
    const beat = d.step * 4, from = Math.ceil((pos - mid * per - tr.first) / beat);
    ctx.font = `${Math.max(13, 14 * u)}px "Geist Variable", sans-serif`; ctx.textBaseline = "bottom";
    for (let i = from; ; i++) {
      const at = tr.first + i * beat, x = Math.round(mid + (at - pos) / per);
      if (x > w || at > d.length) break;
      if (at < 0) continue;
      const one = ((i % 4) + 4) % 4 === 0;
      ctx.fillStyle = one ? "rgba(252,252,252,0.3)" : "rgba(252,252,252,0.09)"; ctx.fillRect(x, 0, 1, one ? h : H);
      if (one) { ctx.fillStyle = "#a3a3ad"; ctx.fillText(String(Math.floor(i / 4) + 1), x + 6, h + 1); }
    }
  }
  const gap = Math.max(3, 4 * u), step = (gap * per) / BIN, bar = Math.max(2, gap * 0.62), at = pos / BIN;
  for (let i = Math.ceil((at - (mid / gap) * step) / step); ; i++) {
    const k = i * step, x = mid + ((k - at) / step) * gap;
    if (x > w || k >= peak.length) break;
    if (k < 0) continue;
    let v = 0, n = 0, tn = 0;
    for (let j = Math.floor(k); j < k + step && j < peak.length; j++) { v = Math.max(v, peak[j]); tn += tone[j]; n++; }
    const y = Math.max(1.5, (v / top) ** 0.8 * H * 0.94);
    ctx.globalAlpha = x < mid ? 0.42 : 1; ctx.fillStyle = toneOf(tn / (n || 1)); ctx.fillRect(x, c - y / 2, bar, y);
  }
  ctx.globalAlpha = 1; ctx.fillStyle = "#fcfcfc";
  ctx.fillRect(mid - 1, 0, 2, H); ctx.fillRect(mid - 4, 0, 8, 8); ctx.fillRect(mid - 4, H - 8, 8, 8);
}

const columns = new WeakMap<Shape, { n: number; v: Float32Array; t: Float32Array }>();
function columnsOf(s: Shape, n: number) {
  let c = columns.get(s);
  if (c?.n !== n) {
    c = { n, v: new Float32Array(n), t: new Float32Array(n) };
    for (let i = 0; i < n; i++) {
      const a = Math.floor((i / n) * s.peak.length), b = Math.max(a + 1, Math.floor(((i + 1) / n) * s.peak.length));
      let sum = 0; for (let j = a; j < b; j++) { sum += s.peak[j] ** 2; c.t[i] += s.tone[j] / (b - a); }
      c.v[i] = Math.sqrt(sum / (b - a)) / s.top;
    }
    columns.set(s, c);
  }
  return c;
}
function whole({ ctx, w, h }: Scene, heard: number) {
  const tr = sb.s.track, d = sb.deckAt(heard);
  if (!tr || !d) return;
  const n = Math.floor(w / 4), { v, t } = columnsOf(tr.shape, n), x0 = (here(heard) / d.length) * w;
  if (d.loop) { ctx.fillStyle = "rgba(234,250,66,0.22)"; ctx.fillRect((d.loop.a / d.length) * w, 0, Math.max(3, (d.loop.len / d.length) * w), h); }
  for (let i = 0; i < n; i++) { const x = (i / n) * w, y = Math.max(2, v[i] ** 0.8 * h); ctx.fillStyle = x < x0 ? toneOf(t[i]) : "#55555e"; ctx.fillRect(x, h - y, 2.5, y); }
  ctx.fillStyle = "#fcfcfc"; ctx.fillRect(Math.min(w - 2, Math.max(0, x0 - 1)), 0, 2, h);
}

/** A choose button and the file input behind it. */
function Pick({ className = "btn", children }: { className?: string; children: string }) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} onClick={() => file.current?.click()}>{children}</button>
      <input ref={file} type="file" accept={ACCEPT} hidden aria-label="Song file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void sb.load(f); e.target.value = ""; }} />
    </>
  );
}

export function SongStage() {
  const s = useSideB();
  return s.track && !s.loading ? <Desk track={s.track} /> : <Door />;
}

/** Before there is a song: one large place to put it. */
function Door() {
  const s = useSideB(), calm = useCalm(), t = useRef(0);
  const idle = ({ ctx, w, h, u }: Scene, _: number, dt: number) => {
    t.current += calm ? 0 : dt * (s.loading ? 2.4 : 0.5);
    const gap = Math.max(5, 8 * u), n = Math.ceil(w / gap), k = t.current;
    for (let i = 0; i < n; i++) {
      const x = i / n, v = Math.abs(Math.sin(x * 9 + k) * 0.5 + Math.sin(x * 23 - k * 1.7) * 0.3 + Math.sin(x * 51 + k * 0.6) * 0.2) * Math.sin(Math.PI * x) ** 0.6, y = Math.max(2, v * h * 0.9);
      ctx.fillStyle = toneOf(x); ctx.globalAlpha = s.loading ? 0.95 : 0.8; ctx.fillRect(i * gap, (h - y) / 2, gap * 0.6, y);
    }
    ctx.globalAlpha = 1;
  };
  return (
    <div className="sb-door" data-busy={!!s.loading || undefined}>
      <Canvas draw={idle} className="sb-door-wave" />
      {s.loading ? <p className="sb-door-title" role="status">{s.loading}</p> : (
        <>
          <p className="sb-door-title">Bring your own song</p>
          <Pick>Choose a file</Pick>
          {s.trackError ? <p className="sb-door-error" role="alert">{s.trackError}</p>
            : <p>MP3, WAV, M4A or FLAC, or the sound from an MP4 video. It stays on this device.</p>}
        </>
      )}
    </div>
  );
}

function Desk({ track }: { track: Track }) {
  const s = useSideB(), compact = useCompact(), time = useRef<HTMLSpanElement>(null), left = useRef<HTMLSpanElement>(null), bar = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; from: number } | null>(null), sr = sb.deck?.buffer.sampleRate ?? 44100, all = track.seconds;
  useEffect(() => {
    let last = -1;
    return sb.onFrame((t) => {
      const now = Math.max(0, Math.min(all, here(t) / sr)), k = Math.floor(now);
      if (k === last || !time.current) return;
      last = k; time.current.textContent = clock(k); left.current!.textContent = `-${clock(all - k)}`;
      bar.current!.setAttribute("aria-valuenow", String(k)); bar.current!.setAttribute("aria-valuetext", `${clock(k)} of ${clock(all)}`);
    });
  }, [all, sr]);
  // Held while it plays, the wave scratches like the record. Paused, it moves the place.
  const down = (e: React.PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, from: here(sb.heard()) }; if (sb.on) sb.grab("song"); };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const by = -(e.clientX - d.x) * scale(e.currentTarget.clientWidth);
    if (sb.on) sb.move(by); else sb.seek(d.from += by, true);
    d.x = e.clientX;
  };
  const up = () => { if (drag.current) { drag.current = null; sb.drop(); } };
  const jumped = useRef(0);
  const jump = (e: React.PointerEvent) => {
    if (e.type === "pointermove" && (!e.currentTarget.hasPointerCapture(e.pointerId) || e.timeStamp - jumped.current < 90)) return;
    if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId);
    jumped.current = e.timeStamp;
    const r = e.currentTarget.getBoundingClientRect(); sb.seek(((e.clientX - r.left) / r.width) * all * sr);
  };
  const key = (e: React.KeyboardEvent) => {
    const go: Record<string, () => void> = { ArrowRight: () => sb.skipBars(1), ArrowLeft: () => sb.skipBars(-1), PageUp: () => sb.skipBars(4), PageDown: () => sb.skipBars(-4), Home: () => sb.seek(0), End: () => sb.seek((all - 10) * sr) };
    if (go[e.key]) { e.preventDefault(); e.stopPropagation(); go[e.key](); }
  };
  const k = sb.key;
  return (
    <div className="sb-song">
      <div className="sb-song-top">
        <span className="sb-song-time sunrise" ref={time} aria-hidden="true">0:00</span>
        <dl>
          <div><dt>Tempo</dt><dd>{track.bpm ? `${+sb.bpm.toFixed(compact ? 0 : 1)} BPM` : "Not found"}</dd></div>
          <div><dt>Key</dt><dd>{k ? k.name : "None"}</dd></div>
          <div><dt>Left</dt><dd><span ref={left}>-{clock(all)}</span></dd></div>
        </dl>
      </div>
      <div className="sb-wave" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}><Canvas draw={closeUp} className="sb-fill" /></div>
      <div className="sb-whole" ref={bar} data-play="" role="slider" tabIndex={0} aria-label="Place in the song" aria-valuemin={0} aria-valuemax={Math.floor(all)} aria-valuenow={0} onPointerDown={jump} onPointerMove={jump} onKeyDown={key}><Canvas draw={whole} className="sb-fill" /></div>
      {s.trackError ? <p className="sb-door-error" role="alert">{s.trackError}</p> : track.cut ? <p className="quiet">This is a long one, so only its first {track.cut} minutes are here.</p> : null}
    </div>
  );
}

const db = (v: number) => `${v > 0 ? "+" : ""}${v} dB`;
export function SongControls() {
  const s = useSideB(), { track, fx } = s, [tone, setTone] = useState(false);
  if (!track || s.loading) return <Action label="Other records" onClick={() => sb.go("crates")}>Open</Action>;
  return (
    <>
      <Slide label="Speed" value={s.speed} min={60} max={140} step={1} stop={100} reset={100} text={`${s.speed}%`} onChange={(v) => sb.setSongSpeed(v)} />
      <Slide label="Filter" value={fx.filter} min={-1} max={1} step={0.02} stop={0} reset={0} text={fx.filter ? (fx.filter < 0 ? "Bass" : "Treble") : "Off"} onChange={(filter) => sb.setFx({ filter })} />
      <Slide label="Reverb" value={fx.room} min={0} max={1} step={0.05} reset={0} text={fx.room ? `${Math.round(fx.room * 100)}%` : "Off"} onChange={(room) => sb.setFx({ room })} />
      {track.wide && <Choice label="Vocals" value={fx.voice ? "on" : "low"} options={[["on", "On"], ["low", "Lower"]]} onPick={(v) => sb.setFx({ voice: v === "on" })} />}
      {track.bpm && <Choice label="Loop" value={s.loop} options={[[0, "Off"], [1, "1"], [2, "2"], [4, "4"], [8, "8"]]} onPick={(v) => sb.setLoop(v)} />}
      {track.bpm ? <Toggle label="Drums" on={s.beat} onChange={(beat) => sb.set({ beat })} /> : <Taps />}
      <Action label="Bass and treble" expanded={tone} onClick={() => setTone(!tone)}>{tone ? "Close" : "Open"}</Action>
      {tone && ([["low", "Low"], ["mid", "Mid"], ["high", "High"]] as const).map(([k, name]) => <Slide key={k} label={name} value={fx[k]} min={-18} max={12} step={1} stop={0} reset={0} text={db(fx[k])} onChange={(v) => sb.setFx({ [k]: v })} />)}
      <Action label="Whole song" disabled={s.busy || s.rec.phase !== "idle"} onClick={() => void sb.wholeSong()}>{s.busy ? "Making it" : "Make a file"}</Action>
      <Row label="Song"><Pick className="sb-act">Change</Pick><button type="button" className="sb-act" onClick={() => sb.eject()}>Remove</button></Row>
    </>
  );
}

function Taps() {
  const [n, setN] = useState(0), tap = (stamp: number) => setN(sb.tapTempo(stamp) % 4);
  return <Row label="Tempo"><button type="button" className="sb-act" onPointerDown={(e) => tap(e.timeStamp)} onKeyDown={(e) => { if (e.key === "Enter" && !e.repeat) tap(e.timeStamp); }}>{n ? `${4 - n} more` : "Tap 4 beats"}</button></Row>;
}
/** For when the beat that was found is not the beat you hear. Sits with the mixer. */
export function BeatFix({ track }: { track: Track }) {
  if (!track.bpm) return null;
  const bpm = track.bpm, beat = ((sb.deck?.buffer.sampleRate ?? 44100) * 60) / bpm;
  return (
    <>
      <Row label="Tempo is"><button type="button" className="sb-act" disabled={bpm / 2 < 40} onClick={() => sb.retime(bpm / 2)}>Half</button><button type="button" className="sb-act" disabled={bpm * 2 > 240} onClick={() => sb.retime(bpm * 2)}>Double</button></Row>
      <Row label="Bar starts"><button type="button" className="sb-act" onClick={() => sb.retime(bpm, track.first - beat)}>Earlier</button><button type="button" className="sb-act" onClick={() => sb.retime(bpm, track.first + beat)}>Later</button></Row>
      <Taps />
    </>
  );
}
