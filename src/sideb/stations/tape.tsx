import { useEffect, useRef, useState } from "react";
import { CONFIG } from "@/config";
import { STATIONS } from "../data";
import { sb, useSideB } from "../engine/engine";
import { canM4a } from "../engine/m4a";
import { Action, Canvas, Choice, Row, save, store, type Scene } from "../kit";
import { clock } from "./song";
import { makeLink, recipe } from "../share";
import { loadMe, useMe } from "@/lib/me";
import { send } from "@/shop/api";

const TAU = Math.PI * 2;
/** 560 by 356 units, drawn from its top left corner. */
function cassette(c: CanvasRenderingContext2D, take: typeof sb.s.take, pos: number, spin: number, full: boolean) {
  const shell = c.createLinearGradient(0, 0, 560, 356);
  shell.addColorStop(0, "#3a3a42"); shell.addColorStop(0.35, "#1c1c20"); shell.addColorStop(1, "#111114");
  c.fillStyle = shell; c.fillRect(0, 0, 560, 356);
  c.strokeStyle = "#66666f"; c.lineWidth = 1; c.strokeRect(0.5, 0.5, 559, 355);
  c.fillStyle = "#0d0d0f"; for (const [x, y] of [[16, 16], [544, 16], [16, 340], [544, 340]]) { c.beginPath(); c.arc(x, y, 5, 0, TAU); c.fill(); }
  c.strokeStyle = "#45454c"; c.beginPath(); c.moveTo(90, 356); c.lineTo(116, 292); c.lineTo(444, 292); c.lineTo(470, 356); c.stroke();
  for (const x of [150, 220, 340, 410]) { c.fillStyle = "#0d0d0f"; c.beginPath(); c.arc(x, 328, 7, 0, TAU); c.fill(); }
  // Label
  c.fillStyle = "#eafa42"; c.fillRect(34, 30, 492, 236);
  c.fillStyle = "#0d0d0f"; c.fillRect(54, 84, 452, 1.5);
  // Window with both spools
  c.fillStyle = "#17171a"; c.fillRect(112, 112, 336, 96);
  c.save(); c.beginPath(); c.rect(112, 112, 336, 96); c.clip();
  const done = take ? pos / take.seconds : 0;
  [[190, 1 - done], [370, done]].forEach(([x, part]) => { c.fillStyle = "#2b211a"; c.beginPath(); c.arc(x, 160, Math.sqrt(30 ** 2 + (take ? part : 0) * (72 ** 2 - 30 ** 2)), 0, TAU); c.fill(); c.strokeStyle = "#4a3a2e"; c.lineWidth = 1; c.stroke(); });
  c.restore();
  const shine = c.createLinearGradient(180, 208, 320, 112); shine.addColorStop(0, "rgba(234,250,66,0)"); shine.addColorStop(0.5, "rgba(250,230,93,0.55)"); shine.addColorStop(1, "rgba(234,250,66,0)");
  c.strokeStyle = shine; c.lineWidth = 5; c.beginPath(); c.moveTo(196, 208); c.lineTo(310, 112); c.stroke();
  for (const x of [190, 370]) {
    c.save(); c.translate(x, 160); c.rotate(spin); c.fillStyle = "#fcfcfc"; c.beginPath(); c.arc(0, 0, 25, 0, TAU); c.fill();
    c.fillStyle = "#17171a"; c.beginPath(); c.arc(0, 0, 16, 0, TAU); c.fill(); c.fillStyle = "#fcfcfc";
    for (let k = 0; k < 6; k++) { c.rotate(TAU / 6); c.fillRect(-2.5, 9, 5, 9); } c.restore();
  }
  // The recording, printed along the foot of the label
  if (take) { c.fillStyle = "#0d0d0f"; const n = 113; for (let k = 0; k < n; k++) { const v = Math.max(take.peaks[Math.floor((k / n) * take.peaks.length)], 0.03); c.fillRect(54 + k * 4, 252 - v * 26, 2.5, v * 26); } }
  c.fillStyle = "#0d0d0f"; c.font = '500 13px "Geist Variable", sans-serif'; c.textAlign = "right"; if (full) c.fillText("Full side", 506, 104);
}

export function TapeStage() {
  const s = useSideB(), { take } = s, spin = useRef(0), last = useRef(0), held = useRef<{ a: number; hub: number } | null>(null);
  const full = STATIONS.every((x) => s.played[x.id] || x.id === "tape" || x.id === "song");
  const draw = ({ ctx, w }: Scene) => {
    spin.current += (sb.tapePos - last.current) * 2.6; last.current = sb.tapePos;
    ctx.save(); ctx.scale(w / 560, w / 560); cassette(ctx, sb.s.take, sb.tapePos, spin.current, full && !!take); ctx.restore();
  };
  const angle = (e: React.PointerEvent, hub: number) => { const r = e.currentTarget.getBoundingClientRect(), k = r.width / 560; return Math.atan2(e.clientY - r.top - 160 * k, e.clientX - r.left - hub * k); };
  const down = (e: React.PointerEvent) => {
    if (!take || (e.target as Element).tagName === "INPUT") return;
    const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 560, y = ((e.clientY - r.top) / r.width) * 560, hub = [190, 370].find((h) => Math.hypot(x - h, y - 160) < 56);
    if (!hub) return;
    e.currentTarget.setPointerCapture(e.pointerId); held.current = { hub, a: angle(e, hub) };
  };
  const move = (e: React.PointerEvent) => {
    const h = held.current;
    if (!h) return;
    const a = angle(e, h.hub); let d = a - h.a; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU;
    h.a = a; sb.wind(d * 0.6);
  };
  const up = () => { held.current = null; };
  useEffect(() => () => sb.stopTape(), []);
  return (<>
    <div className="sb-cassette" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
      <Canvas draw={draw} className="sb-fill" />
      {take ? <input className="sb-label" aria-label="Name of this tape" maxLength={28} value={take.name} spellCheck={false} onChange={(e) => sb.nameTake(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
        : <p className="sb-label">Nothing on this yet</p>}
      {!take && <button type="button" className="btn" disabled={s.rec.phase !== "idle"} onClick={() => (sb.on ? sb.record() : sb.power())}>{s.rec.phase !== "idle" ? "Rolling. Go and play." : sb.on ? "Record" : "Power on"}</button>}
    </div>
    {take && <Reel />}
  </>);
}

/** The recording laid flat: press anywhere to hear it from there. */
function Reel() {
  const { take, tapePlaying } = useSideB(), now = useRef<HTMLSpanElement>(null), bar = useRef<HTMLDivElement>(null), all = take!.seconds;
  useEffect(() => {
    let last = -1;
    return sb.onFrame(() => {
      const k = Math.floor(sb.tapePos);
      if (k === last || !now.current) return;
      last = k; now.current.textContent = clock(k); bar.current!.setAttribute("aria-valuenow", String(k)); bar.current!.setAttribute("aria-valuetext", `${clock(k)} of ${clock(all)}`);
    });
  }, [all]);
  const draw = ({ ctx, w, h }: Scene) => {
    const t = sb.s.take;
    if (!t) return;
    const n = Math.floor(w / 5), x0 = (sb.tapePos / t.seconds) * w, top = Math.max(0.05, ...t.peaks);
    for (let i = 0; i < n; i++) { const x = (i / n) * w, y = Math.max(2, (t.peaks[Math.floor((i / n) * t.peaks.length)] / top) * h); ctx.fillStyle = x < x0 ? "#eafa42" : "#6b6b75"; ctx.fillRect(x, (h - y) / 2, 3, y); }
    ctx.fillStyle = "#fcfcfc"; ctx.fillRect(Math.min(w - 2, x0), 0, 2, h);
  };
  const to = (e: React.PointerEvent) => {
    if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId); else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = e.currentTarget.getBoundingClientRect(); sb.tapeTo(((e.clientX - r.left) / r.width) * all);
  };
  const key = (e: React.KeyboardEvent) => { const d = { ArrowRight: 2, ArrowLeft: -2, Home: -1e9, End: 1e9 }[e.key]; if (d) { e.preventDefault(); sb.tapeTo(sb.tapePos + d); } };
  return (
    <div className="sb-reel">
      <button type="button" className="sb-play" data-play="" aria-label={tapePlaying ? "Stop the recording" : "Play the recording"} onClick={() => sb.playTape()}><i data-on={tapePlaying || undefined} /></button>
      <span ref={now} aria-hidden="true">0:00</span>
      <div ref={bar} data-play="" role="slider" tabIndex={0} aria-label="Place in the recording" aria-valuemin={0} aria-valuemax={Math.ceil(all)} aria-valuenow={0} onPointerDown={to} onPointerMove={to} onKeyDown={key}><Canvas draw={draw} className="sb-fill" /></div>
      <span>{clock(all)}</span>
    </div>
  );
}

const file = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
function saveCard() {
  const { take } = sb.s;
  if (!take) return;
  const c = document.createElement("canvas"); c.width = 1080; c.height = 1920;
  const x = c.getContext("2d")!, bg = x.createLinearGradient(0, 0, 1080, 1920);
  bg.addColorStop(0, "#4a1fa8"); bg.addColorStop(0.5, "#1c1130"); bg.addColorStop(1, "#0d0d0f");
  x.fillStyle = bg; x.fillRect(0, 0, 1080, 1920);
  x.fillStyle = "#fcfcfc"; x.font = '600 64px "Geist Mono Variable"'; x.fillText("Side B", 80, 150);
  x.save(); x.translate(80, 560); x.scale(920 / 560, 920 / 560); cassette(x, take, take.seconds * 0.35, 0.4, false); x.fillStyle = "#0d0d0f"; x.textAlign = "left"; x.font = '500 22px "Geist Variable"'; x.fillText(take.name, 54, 70); x.restore();
  x.fillStyle = "#eafa42"; take.peaks.filter((_, i) => i % 2 === 0).forEach((v, i, all) => x.fillRect(80 + (i * 920) / all.length, 1400 - v * 110, 2.5, Math.max(3, v * 220)));
  x.textAlign = "left"; x.fillStyle = "#fcfcfc"; x.font = '400 52px "Geist Variable"'; x.fillText(take.name, 80, 1640);
  x.fillStyle = "#b9b4cc"; x.font = '400 40px "Geist Variable"'; x.fillText(`Played on ${CONFIG.brand}`, 80, 1710);
  c.toBlob((b) => b && save(b, "side-b-tape.png"));
}

/** Keeps the beat in the account. Someone signed out signs in, and finds it waiting. */
function Keep() {
  const s = useSideB(), { status, me } = useMe(), [said, setSaid] = useState<"" | "busy" | "saved" | "full" | "failed">("");
  const now = `${s.groove}${s.tempo}${s.swing}${s.kit}${s.tone}${s.lead}${s.pitch}${s.fast}${s.octave}${s.echo}${s.follow}${s.lines.length}${s.paths.length}${s.grid}`;
  useEffect(() => setSaid(""), [now, s.take]);
  const away = (to: string) => { store.set("draft", recipe()); location.href = to; };
  const keep = async () => {
    if (status !== "in") return away("/sign-in?next=/side-b");
    if (!me?.complete) return away("/welcome?next=/side-b");
    if (said === "busy" || said === "saved") return;
    setSaid("busy");
    const r = await send<{ error?: string }>("/api/beats", { name: s.take?.name.trim() || sb.groove.name, recipe: recipe() }).catch(() => null);
    if (r?.status === 401) { await loadMe(); return away("/sign-in?next=/side-b"); }
    setSaid(r?.status === 200 ? "saved" : r?.status === 409 ? "full" : "failed");
    if (r?.status === 200) sb.set({ say: "Beat saved to your account" });
  };
  return (
    <>
      <Action label="Your account" onClick={() => void keep()}>{said === "busy" ? "Saving" : said === "saved" ? "Saved" : "Save beat"}</Action>
      {said === "full" && <p className="sb-small" role="alert">You have 100 beats saved. Delete one in your account first.</p>}
      {said === "failed" && <p className="sb-small" role="alert">That didn't save. Try again.</p>}
    </>
  );
}

const size = (bytes: number) => (bytes < 1e7 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.round(bytes / 1e6)} MB`);
export function TapeControls() {
  const s = useSideB(), { take, takes, format, rec } = s, [link, setLink] = useState<{ url: string; copied: boolean } | null>(null);
  const [m4a, setM4a] = useState(false), [busy, setBusy] = useState<"" | "audio" | "parts">(""), [failed, setFailed] = useState(false);
  const sr = take?.sr ?? 44100;
  useEffect(() => { void canM4a(sr).then((ok) => { setM4a(ok); if (!ok && sb.s.format === "m4a") sb.set({ format: "wav24" }); }); }, [sr]);
  const copy = async () => {
    const url = makeLink();
    try { await navigator.clipboard.writeText(url); setLink({ url, copied: true }); } catch { setLink({ url, copied: false }); }
    sb.set({ say: s.track ? "Link copied. Your own song is not in it." : "Link copied" });
  };
  const download = async (what: "audio" | "parts") => {
    if (!take || busy) return;
    setBusy(what); setFailed(false);
    await new Promise((ok) => setTimeout(ok, 30)); // let the button say so first
    try {
      const b = what === "parts" ? sb.pack() : await sb.file();
      if (b) save(b, `${file(take.name) || "side-b"}${what === "parts" ? "-parts.zip" : format === "m4a" ? ".m4a" : ".wav"}`);
    } catch { setFailed(true); }
    setBusy("");
  };
  const bytes = take ? (format === "m4a" ? take.seconds * 32000 : take.l.length * (format === "wav16" ? 4 : 6)) : 0;
  return (
    <>
      {sb.timed ? <Choice label="Bars" value={rec.bars} options={[[8, "8"], [16, "16"], [32, "32"], [0, "Free"]]} onPick={(bars) => { if (rec.phase === "idle") sb.set({ rec: { ...rec, bars } }); }} /> : <Row label="Length">Until you stop</Row>}
      {takes.length > 1 && <Choice label="Take" value={take?.id ?? 0} options={takes.map((t, i) => [t.id, String(takes.length - i)] as const).reverse()} onPick={(id) => sb.pickTake(id)} />}
      <Action label={take ? `Audio, ${size(bytes)}` : "Audio"} disabled={!take || !!busy} onClick={() => void download("audio")}>{busy === "audio" ? "Making it" : "Download"}</Action>
      {failed && <p className="sb-small" role="alert">That file didn't save. Try the other kind.</p>}
      {m4a && <Choice label="File" value={format === "m4a" ? "m4a" : "wav"} options={[["wav", "WAV"], ["m4a", "M4A"]]} onPick={(v) => sb.set({ format: v === "m4a" ? "m4a" : "wav24" })} />}
      {format !== "m4a" && <Choice label="Quality" value={format} options={[["wav24", "24 bit"], ["wav16", "16 bit"]]} onPick={(v) => sb.set({ format: v })} />}
      <Choice label="Level" value={s.loud ? "full" : "raw"} options={[["full", "Full"], ["raw", "As played"]]} onPick={(v) => sb.set({ loud: v === "full" })} />
      {(!take || take.pack) && <Action label="Every part" disabled={!take || !!busy} onClick={() => void download("parts")}>{busy === "parts" ? "Making it" : "Download"}</Action>}
      <Action label="MIDI notes" onClick={() => save(new Blob([sb.midi()], { type: "audio/midi" }), `side-b-${file(sb.groove.name)}-${Math.round(sb.bpm)}bpm.mid`)}>Download</Action>
      <Keep />
      <Action label="Link" onClick={copy}>{link?.copied ? "Copied" : "Copy"}</Action>
      <Action label="Picture" disabled={!take} onClick={saveCard}>Save</Action>
      {link && (link.copied ? <p className="sb-small">{s.track ? "Your own song is not in the link." : "It opens this beat, not the audio."}</p>
        : <input className="sb-link" readOnly aria-label="Link to this tape" value={link.url} ref={(el) => el?.select()} />)}
    </>
  );
}
