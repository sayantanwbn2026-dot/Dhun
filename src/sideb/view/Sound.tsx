import { useLayoutEffect, useRef, useState } from "react";
import { MOST_PADS, isTake, noteName, type Layer, type Own } from "../model";
import { loaded } from "../files";
import { SYNTHS, dialsOf, semiText } from "../sound/dials";
import { KITS, kitOf } from "../sound/drums";
import { TONES, toneOf } from "../sound/tones";
import { padName, padsOf, studio, useStudio } from "../studio";
import { Gone } from "./Editor";
import { Btn, Check, FileButton, Icon, Knob, Pick, Sheet, Slider, drawSound, follow, gesture, pct, usePhone } from "./ui";
import { w } from "@/content/say";

/* What a layer sounds like: which instrument it is, how that is made, and how it sits among the others. */
export function Groups({ kind, now, pick }: { kind: "drums" | "tone" | "all"; now?: string; pick: (kind: "drums" | "tone", id: string) => void }) {
  const tones = kind === "all" ? TONES.filter((t) => t.id !== "own") : TONES, groups = [...new Set(tones.map((t) => t.group))];
  return <>
    {kind !== "tone" && <fieldset><legend>{w("Drums")}</legend>{KITS.map((x) => <button key={x.id} type="button" data-tip={w(x.about)} aria-pressed={kind === "all" ? undefined : now === x.id} onClick={() => pick("drums", x.id)}>{w(x.name)}</button>)}</fieldset>}
    {kind !== "drums" && groups.map((g) => <fieldset key={g}><legend>{w(g)}</legend>{tones.filter((t) => t.group === g).map((t) => <button key={t.id} type="button" aria-pressed={kind === "all" ? undefined : now === t.id} onClick={() => pick("tone", t.id)}>{w(t.name)}</button>)}</fieldset>)}
  </>;
}
const signed = (v: number) => (Math.abs(v) < 0.03 ? 0 : v);
export const sideText = (v: number) => (v ? w(v < 0 ? "{n} left" : "{n} right", { n: pct(Math.abs(v)) }) : w("Middle")), toneText = (v: number) => (v ? w(v < 0 ? "{n} darker" : "{n} thinner", { n: pct(Math.abs(v)) }) : w("As it is"));

/** What makes the sound: an instrument, a set of drums, or a song. */
export function Maker({ l }: { l: Layer }) {
  const phone = usePhone(), [all, setAll] = useState(false);
  const choose = (_: "drums" | "tone", id: string) => { studio.setSound(l.id, id); setAll(false); const now = studio.layer; if (now) studio.player.sample(now, now.kind === "drums" ? 1 : toneOf(id).home, 104); };
  const which = l.kind === "drums" ? KITS.map((x) => [x.id, w(x.name)] as const) : TONES.map((t) => [t.id, w(t.name), w(t.group)] as const);
  return (
    <div className="snd-make" data-kind={l.kind} data-lenis-prevent="">
      {l.kind !== "song" && <div className="snd-now">
        {phone ? <button type="button" className="snd-which" aria-haspopup="dialog" onClick={() => setAll(true)}><span>{which.find(([id]) => id === l.sound)?.[1]}</span><Icon name="down" /></button>
          : <Pick className="snd-which" label={l.kind === "drums" ? w("Drum kit") : w("Instrument")} value={l.sound} options={which} onPick={(id) => choose(l.kind as "tone", id)} />}
        {l.kind === "tone" && <DialActs l={l} />}
        {all && <Sheet title={l.kind === "drums" ? w("Drum kits") : w("Instruments")} close={() => setAll(false)}><div className="sh-groups"><Groups kind={l.kind} now={l.sound} pick={choose} /></div></Sheet>}</div>}
      {l.kind === "song" ? <SongSound l={l} /> : l.kind === "drums" ? <div className="snd-pads"><Pads l={l} /></div> : <Dials l={l} />}
    </div>
  );
}
/** How the layer sits among the others. */
export function Place({ l }: { l: Layer }) {
  const set = (key: "vol" | "pan" | "tone" | "room" | "echo") => (v: number) => studio.setLayer(l.id, { [key]: key === "pan" || key === "tone" ? signed(v) : v }, key);
  return <>
    <Slider label={w("Volume")} value={l.vol} text={pct(l.vol)} rest={0.75} onChange={set("vol")} />
    <Slider label={w("Left and right")} min={-1} value={l.pan} text={sideText(l.pan)} rest={0} onChange={set("pan")} />
    <Slider label={w("Tone")} min={-1} value={l.tone} text={toneText(l.tone)} rest={0} onChange={set("tone")} />
    <Slider label={w("Room")} value={l.room} text={pct(l.room)} rest={0} onChange={set("room")} />
    <Slider label={w("Echo")} value={l.echo} text={pct(l.echo)} rest={0} onChange={set("echo")} />
  </>;
}

/* ---------- an instrument ---------- */
/** Beside the name of the instrument: where to start from, and the way back. */
function DialActs({ l }: { l: Layer }) {
  const tone = toneOf(l.sound), patch = l.patch ?? {}, preset = SYNTHS.find((x) => JSON.stringify(x.patch) === JSON.stringify(patch))?.id ?? "";
  if (l.sound === "own" && !l.own) return null;
  return <>
    <Btn icon="play" label={w("Play one note")} words={w("Hear it")} onClick={() => { const now = studio.layer; if (now) studio.player.sample(now, tone.home, 104); }} />
    {l.sound === "synth" && <Pick label={w("Start from")} value={preset} options={[...(preset ? [] : [["", w("My own")] as const]), ...SYNTHS.map((x) => [x.id, w(x.name)] as const)]} onPick={(id) => { const x = SYNTHS.find((q) => q.id === id); if (x) { studio.setLayer(l.id, { patch: Object.keys(x.patch).length ? { ...x.patch } : undefined }); const now = studio.layer; if (now) studio.player.sample(now, tone.home, 104); } }} />}
    {l.own && <FileButton className="tb" words={w("Another file")} pick={(f) => void studio.bringOwn(f, l.id)} />}
    <Btn icon="plain" label={w("Every dial back as it came")} words={w("Reset")} disabled={!l.patch} onClick={() => studio.setLayer(l.id, { patch: undefined })} />
  </>;
}
function Dials({ l }: { l: Layer }) {
  const tone = toneOf(l.sound), list = dialsOf(tone), groups = [...new Set(list.map((d) => d.group))], patch = l.patch ?? {};
  if (l.sound === "own" && !l.own) return <div className="ed-empty"><p>{w("Any sound can be an instrument: a voice, a bottle, a door. Pick one short sound, and the keys play it at every pitch.")}</p><FileButton words={w("Choose a sound")} pick={(f) => void studio.bringOwn(f, l.id)} /></div>;
  if (l.own && studio.s.gone.includes(l.own.file)) return <Gone name={l.own.name} pick={(f) => void studio.returnSound(l.own!.file, f)} />;
  return <>
    {l.own && <>
      <Trim own={l.own} set={(o, tag) => studio.setLayer(l.id, { own: { ...l.own!, ...o } }, tag)} />
      <div className="snd-own"><Pick label={w("It was recorded at")} value={l.own.key} options={Array.from({ length: 61 }, (_, i) => [84 - i, noteName(84 - i)] as const)} onPick={(key) => studio.setLayer(l.id, { own: { ...l.own!, key } })} /><Btn icon="loop" label={w("Goes round for as long as a key is held")} words={w("Goes round")} on={l.own.loop} onClick={() => studio.setLayer(l.id, { own: { ...l.own!, loop: !l.own!.loop } })} /></div>
    </>}
    <div className="dls">{groups.map((g) => <fieldset key={g}><legend>{w(g)}</legend><div>{list.filter((d) => d.group === g).map((d) => {
      const v = patch[d.id] ?? d.from(tone), n = d.pick?.length ?? 0;
      return d.pick ? <Pick key={d.id} className="dl-pick" label={w(d.name)} value={Math.round(v * (n - 1))} options={d.pick.map((name, i) => [i, w(name)] as const)} onPick={(i) => studio.setDial(l.id, d.id, i / (n - 1))} /> : <Knob key={d.id} label={w(d.name)} value={v} text={d.show(v)} mid={["tune", "fine", "p2"].includes(d.id)} rest={d.from(tone)} onChange={(x) => studio.setDial(l.id, d.id, x)} />;
    })}</div></fieldset>)}</div>
  </>;
}
/** Where a sound starts and ends. */
function Trim({ own, set }: { own: Own; set: (o: Partial<Own>, tag: string) => void }) {
  const box = useRef<HTMLDivElement>(null), pic = useRef<HTMLCanvasElement>(null), { changed } = useStudio(), f = loaded(own.file), long = f?.buffer.duration ?? 1, at = useRef(own); at.current = own;
  useLayoutEffect(() => { const c = pic.current; if (!c || !f) return; const draw = () => drawSound(c, f.buffer, 0, long, f.gain, "#fcfcfc"); draw(); const o = new ResizeObserver(draw); o.observe(c); return () => o.disconnect(); }, [f, changed > 0]);
  const put = (side: "from" | "to", v: number, tag: string) => set({ [side]: Math.round((side === "from" ? Math.max(0, Math.min(at.current.to - 0.01, v)) : Math.min(long, Math.max(at.current.from + 0.01, v))) * 1e4) / 1e4 }, tag);
  const hold = (side: "from" | "to") => <b role="slider" tabIndex={0} aria-label={side === "from" ? w("Start of the sound") : w("End of the sound")} aria-valuemin={0} aria-valuemax={Math.round(long * 1000)} aria-valuenow={Math.round(own[side] * 1000)} aria-valuetext={w("{n} seconds", { n: own[side].toFixed(2) })} style={{ left: `${(own[side] / long) * 100}%` }}
    onPointerDown={(e) => { if (e.button) return; const tag = gesture(); follow(e, box.current!, (x) => put(side, (x / box.current!.clientWidth) * long, tag)); }} onKeyDown={(e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); put(side, at.current[side] + (d * long) / 200, "trim"); } }} />;
  return <div className="trim" ref={box}><canvas ref={pic} /><i style={{ left: 0, width: `${(own.from / long) * 100}%` }} /><i style={{ left: `${(own.to / long) * 100}%`, right: 0 }} />{hold("from")}{hold("to")}</div>;
}

/* ---------- drums, pad by pad ---------- */
function Pads({ l }: { l: Layer }) {
  const s = useStudio(), full = padsOf(l), pad = s.pad, x = l.pads?.[pad] ?? {}, there = full.includes(pad), set = (patch: Parameters<typeof studio.setPad>[2], tag = "") => studio.setPad(l.id, pad, patch, tag), hear = (p = pad) => { const now = studio.layer; if (now) studio.player.sample(now, p, 104); };
  const from = x.own ? "own" : `${x.kit ?? l.sound}:${x.kit ? x.pad ?? 0 : pad}`, sounds = KITS.flatMap((q) => q.pads.map((p, i) => [`${q.id}:${i}`, w(p[0]), w(q.name)] as const));
  const turn = (key: "vol" | "pan" | "tune" | "len", rest: number) => (v: number, tag: string) => set({ [key]: Math.abs(v - rest) < 0.012 ? undefined : v }, tag || key);
  return <>
    <div className="pds" role="group" aria-label={w("Pads")}>{Array.from({ length: MOST_PADS }, (_, p) => { const on = full.includes(p); return <button key={p} type="button" aria-pressed={p === pad} data-empty={!on || undefined} data-mute={l.pads?.[p]?.mute || undefined} onClick={() => { studio.set({ pad: p }); if (on) hear(p); }}>{on ? padName(l, p) : "+"}</button>; })}</div>
    <div className="pd">
      <div className="snd-head"><h3>{there ? padName(l, pad) : w("An empty pad")}</h3>{there && l.pads?.[pad] && <Btn icon="plain" label={pad < 10 ? w("This pad back as it came") : w("Empty this pad")} words={pad < 10 ? w("Reset") : w("Empty it")} onClick={() => set(null)} />}</div>
      {x.own && s.gone.includes(x.own.file) ? <Gone name={x.own.name} pick={(f) => void studio.returnSound(x.own!.file, f)} /> : <>
        <div className="pd-from"><Pick label={w("Sound")} value={there ? from : ""} options={[...(there ? [] : [["", w("Choose")] as const]), ...(x.own ? [["own", x.own.name] as const] : []), ...sounds]} onPick={(v) => { if (v === "own" || !v) return; const [kit, i] = v.split(":"); set(kit === l.sound && +i === pad && pad < 10 ? { kit: undefined, pad: undefined, own: undefined, name: undefined } : { kit, pad: +i, own: undefined, name: undefined }); hear(); }} /><FileButton className="tb" words={w("From your device")} pick={(f) => void studio.bringPad(f, l.id, pad)} /></div>
        {there && <>
          {x.own && <Trim own={x.own} set={(o, tag) => set({ own: { ...x.own!, ...o } }, tag)} />}
          <div className="dl-row"><Knob label={w("Volume")} mid value={x.vol ?? 0.5} rest={0.5} text={pct((x.vol ?? 0.5) * 2)} onChange={turn("vol", 0.5)} /><Knob label={w("Left and right")} mid value={x.pan ?? 0.5} rest={0.5} text={sideText(((x.pan ?? 0.5) - 0.5) * 2)} onChange={turn("pan", 0.5)} /><Knob label={w("Tune")} mid value={x.tune ?? 0.5} rest={0.5} text={semiText(Math.round(((x.tune ?? 0.5) - 0.5) * 24))} onChange={turn("tune", 0.5)} /><Knob label={w("Length")} value={x.len ?? 1} rest={1} text={pct(x.len ?? 1)} onChange={turn("len", 1)} /></div>
          <div className="pd-acts"><Btn icon="undo" label={w("Play it backwards")} words={w("Backwards")} on={!!x.rev} onClick={() => { set({ rev: !x.rev }); hear(); }} /><Btn icon="hush" label={w("Silence this pad")} words={w("Mute")} on={!!x.mute} onClick={() => set({ mute: !x.mute })} /></div>
        </>}
      </>}
    </div>
  </>;
}
/** What the first free pad would hold. */
export const nextPad = (l: Layer) => { const full = padsOf(l); for (let p = 10; p < MOST_PADS; p++) if (!full.includes(p)) return p; return null; };
export const addPad = (l: Layer) => { const p = nextPad(l); if (p === null) return; const other = KITS[(KITS.indexOf(kitOf(l.sound)) + 1) % KITS.length]; studio.setPad(l.id, p, { kit: other.id, pad: (p - 10) % 10 }); studio.set({ pad: p, tab: "sound" }); };

/* ---------- a song ---------- */
function SongSound({ l }: { l: Layer }) {
  const s = useStudio(), song = l.song!, mine = isTake(l);
  return <>
    <div className="snd-head"><h3>{song.name}</h3></div>
    <div className="snd-rows">
      {song.bpm ? <>
        <Check on={song.fit} set={(fit) => studio.setSong(l.id, { fit })} label={w("Match the piece, {bpm} BPM", { bpm: s.piece.bpm })} note={w("Changes the speed, not the pitch.")} />
        {!mine && <div className="snd-row"><span>{w("Speed of the song")}<small>{w("Wrong? Try half or double.")}</small></span><span className="snd-half"><b>{w("{bpm} BPM", { bpm: Math.round(song.bpm * 10) / 10 })}</b><button type="button" onClick={() => studio.setSong(l.id, { bpm: song.bpm! / 2 })} disabled={song.bpm < 60}>{w("Half")}</button><button type="button" onClick={() => studio.setSong(l.id, { bpm: song.bpm! * 2 })} disabled={song.bpm > 190}>{w("Double")}</button></span></div>}
      </> : <p>{w("No steady beat was found, so it plays at its own speed.")}</p>}
      <div className="snd-row"><span>{w("Pitch")}<small>{w("Changes the pitch, not the speed.")}</small></span><span className="snd-half"><b>{semiText(song.pitch ?? 0)}</b><button type="button" aria-label={w("Half a step lower")} disabled={(song.pitch ?? 0) <= -12} onClick={() => studio.setSong(l.id, { pitch: (song.pitch ?? 0) - 1 || undefined })}>−</button><button type="button" aria-label={w("Half a step higher")} disabled={(song.pitch ?? 0) >= 12} onClick={() => studio.setSong(l.id, { pitch: (song.pitch ?? 0) + 1 || undefined })}>+</button></span></div>
      <Check on={!!song.back} set={(v) => studio.setSong(l.id, { back: v || undefined })} label={w("Play it backwards")} />
      {!mine && <Check on={!song.voice} set={(v) => studio.setSong(l.id, { voice: !v })} label={w("Take out the singer")} note={w("Works when the voice is in the middle of a stereo song.")} />}
      <div className="snd-row"><span>{w("Chop it onto pads")}<small>{w("Cuts the start of this block into 16 pieces you can play like drums.")}</small></span><button type="button" className="btn-line" onClick={() => studio.chop()}>{w("Chop")}</button></div>
    </div>
  </>;
}
