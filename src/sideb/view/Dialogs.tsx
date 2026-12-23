import { useEffect, useRef, useState } from "react";
import { BuyLink } from "@/components/ui/BuyButton";
import { SHOP } from "@/config";
import { barOf, barsOf, clamp, clock, filesOf, keyName, tickSeconds } from "../model";
import { midi, mixdown, stems } from "../bounce";
import { canM4a, encodeM4a } from "../engine/m4a";
import { headroom, wavBytes } from "../engine/wav";
import { zip } from "../engine/zip";
import { kept } from "../files";
import { saveProject } from "../project";
import { LONGEST, encode, makeLink } from "../recipe";
import { PLANS, STYLES, planBars } from "../make";
import { STARTERS } from "../starters";
import { nameOf, studio, useStudio } from "../studio";
import { MeterPick, RootPick, ScalePick, SwingPick, Tempo, useKeep, type Panel } from "./Bar";
import { Help } from "./Guide";
import { KEY_SETS, TABLE, keysOf, native, type KeySet } from "../keys";
import { keyText } from "./acts";
import { Raga } from "./Raga";
import { Lib } from "./Lib";
import { Groups } from "./Sound";
import { Btn, CMD, Check, FileButton, Icon, MIDI_FILES, PIECE_FILES, SOUND_FILES, Seg, Sheet, saveFile, usePhone } from "./ui";
import { k, w } from "@/content/say";

/* Things that need a decision open on their own, over everything else, and close when it is made. */
export function Dialogs({ panel, open }: { panel: Panel | null; open: (p: Panel | null) => void }) {
  const close = () => open(null);
  return panel === "new" ? <New close={close} /> : panel === "add" ? <Add close={close} /> : panel === "export" ? <Export close={close} /> : panel === "piece" ? <PieceSheet open={open} close={close} /> : panel === "marks" ? <Marks close={close} /> : panel === "keys" ? <Keys close={close} /> : panel === "help" ? <Help open={open} close={close} /> : panel === "plan" ? <Plan close={close} /> : panel === "raga" ? <Raga close={close} /> : null;
}

function New({ close }: { close: () => void }) {
  const go = (i: number | null) => { studio.start(i); close(); }, make = (id?: string) => { close(); studio.surprise(id); };
  return (
    <Sheet title={w("New project")} close={close} wide>
      <div className="nw">
        <div className="nw-first"><button type="button" className="sh-card" data-hot="" onClick={() => make()}><b>{w("Surprise me")}</b><small>{w("A beat, a bass, chords and a tune that fit together")}</small></button>
          <button type="button" className="sh-card" onClick={() => go(null)}><b>{w("Empty project")}</b><small>{w("One track of drums, and nothing in it yet")}</small></button>
          <FileButton className="sh-card" accept={PIECE_FILES} words={<><b>{w("Open a project file")}</b><small>{w("One you saved with Export")}</small></>} pick={(f) => { close(); void studio.bringProject(f); }} /></div>
        <section><h3>{w("Make something in a style")}</h3><div className="nw-styles">{STYLES.map((x) => <button key={x.id} type="button" onClick={() => make(x.id)}><b>{w(x.name)}</b><small>{w("{bpm} BPM", { bpm: `${x.bpm[0]}–${x.bpm[1]}` })}</small></button>)}</div></section>
        <section><h3>{w("Or start from a finished one")}</h3><div className="nw-styles">{STARTERS.map((g) => <button key={g.i} type="button" onClick={() => go(g.i)}><b>{w(g.name)}</b><small>{w("{bpm} BPM, {key}", { bpm: g.bpm, key: keyName(g) })}</small></button>)}</div></section>
      </div>
      <p className="sh-note">{w("The one you have open stays in your projects, on the start page.")}</p>
    </Sheet>
  );
}
/** A loop becomes a song: who plays where, laid out in one press. */
function Plan({ close }: { close: () => void }) {
  const { piece } = useStudio(), some = piece.layers.some((l) => l.kind !== "song" && l.parts.some((x) => x.notes.length)), B = barOf(piece);
  return (
    <Sheet title={w("Song layout")} close={close}>
      <p className="sh-fact">{some ? w("Your tracks come in and drop out the way they do in a song, with a drum fill before each change. Every clip can still be moved.") : w("Add some notes first. Then this lays them out along a whole song.")}</p>
      {some && <ul className="pl">{PLANS.map((p) => { const all = planBars(p.id); return <li key={p.id}><button type="button" onClick={() => { close(); studio.arrange(p.id); }}><span><b>{w(p.name)}</b><small>{w(p.about)}</small></span><em>{clock(all * B * tickSeconds(piece.bpm))}</em><i aria-hidden="true">{p.shape.map(([name, n], i) => <s key={i} data-loud={name === "Chorus" || undefined} style={{ flexGrow: n }}>{w(name)}</s>)}</i></button></li>; })}</ul>}
      <p className="sh-note">{w("This takes the place of the clips that are there. Undo brings them back.")}</p>
    </Sheet>
  );
}
function Add({ close }: { close: () => void }) {
  const phone = usePhone(); if (phone) return <Sheet title={w("Add a track")} close={close}><Lib done={close} /></Sheet>;
  const OWN = [[w("Your own song"), w("MP3, WAV, M4A or MP4. It stays on your device."), SOUND_FILES, (f: File) => studio.bringSong(f)], [w("One sound"), w("A voice, a bottle, a door. Play it from the keys."), SOUND_FILES, (f: File) => studio.bringOwn(f, null)], [w("Notes"), w("A MIDI file from any other music software."), MIDI_FILES, (f: File) => studio.bringMidi(f)]] as const;
  return (
    <Sheet title={w("Add a track")} close={close} wide>
      <ul className="sh-own"><li><button type="button" className="sh-card" onClick={() => { close(); studio.set({ mix: "tape", open: true }); }}><b>{w("Your voice or instrument")}</b><small>{w("Recorded through a microphone or a sound card.")}</small></button></li>{OWN.map(([name, about, accept, bring]) => <li key={name}><FileButton className="sh-card" accept={accept} words={<><b>{name}</b><small>{about}</small></>} pick={(f) => { close(); void bring(f); }} /></li>)}</ul>
      <div className="sh-groups"><Groups kind="all" pick={(kind, id) => { studio.addLayer(kind, id); close(); }} /></div>
    </Sheet>
  );
}

/** Verse, chorus and the rest: names along the top of the bars. */
const NAMES = [k("Intro"), k("Verse"), k("Chorus"), k("Bridge"), k("Drop"), k("Outro")] as const;
function Marks({ close }: { close: () => void }) {
  const { piece } = useStudio(), B = barOf(piece), marks = piece.marks ?? [], last = Math.max(1, barsOf(piece)), [bar, setBar] = useState(() => clamp(Math.floor(studio.player.tick() / B), 0, 255));
  return (
    <Sheet title={w("Sections")} close={close}>
      <p className="sh-fact">{w("Names above the bars show where each part of the piece starts. Press one to go there. Press it twice to play only that part.")}</p>
      <div className="sh-mark"><div className="st-tempo" role="group" aria-label={w("Bar")}><Btn icon="less" label={w("One bar earlier")} disabled={bar <= 0} onClick={() => setBar(bar - 1)} /><label><span>{w("Bar")}</span><b>{bar + 1}</b></label><Btn icon="add" label={w("One bar later")} disabled={bar >= last} onClick={() => setBar(bar + 1)} /></div>
        <div>{NAMES.map((n) => <button key={n} type="button" onClick={() => { studio.setMark(bar * B, w(n)); setBar(Math.min(last, bar + 8)); }}>{w(n)}</button>)}</div></div>
      {marks.length > 0 && <ul className="sh-marks">{marks.map((m) => <li key={m.t}><span>{w("Bar {n}", { n: Math.floor(m.t / B) + 1 })}</span><input aria-label={w("Name of the section at bar {n}", { n: Math.floor(m.t / B) + 1 })} value={m.name} maxLength={24} spellCheck={false} onChange={(e) => studio.setMark(m.t, e.target.value)} /><Btn icon="bin" label={w("Delete {name}", { name: m.name })} onClick={() => studio.setMark(m.t, null)} /></li>)}</ul>}
    </Sheet>
  );
}

/** What the mouse does. It is the same whichever keys are picked. */
const MOUSE = (): readonly (readonly [string, string])[] => { const alt = CMD === "⌘" ? "⌥" : "Ctrl"; return [[w("{key} + drag", { key: alt }), w("Drag a copy")], [w("{key} + click", { key: "Shift" }), w("Pick one more")], [w("{key} + wheel", { key: CMD }), w("Zoom")], [w("Double-click"), w("New clip, or open one")], [w("Drag on empty ground"), w("Pick several")]]; };
function Keys({ close }: { close: () => void }) {
  const { keys } = useStudio();
  return (
    <Sheet title={w("Shortcuts")} close={close} wide>
      <div className="ks-top"><Seg<KeySet> label={w("Use the keys of")} value={keys} options={KEY_SETS} onPick={(v) => studio.setKeys(v)} /><p>{w("Pick the software you know, and Side B answers to its keys.")} <span>{w("Keys with a dot are Side B's own.")}</span></p></div>
      <div className="sh-keys">
        {TABLE.map(([name, rows]) => <section key={name}><h3>{w(name)}</h3><dl>{rows.map(([id, what]) => <div key={id} data-own={!native(id, keys) || undefined}><dt>{keyText(keysOf(id, keys)[0])}</dt><dd>{w(what)}</dd></div>)}</dl></section>)}
        <section><h3>{w("With the mouse")}</h3><dl>{MOUSE().map(([key, what]) => <div key={what}><dt>{key}</dt><dd>{what}</dd></div>)}</dl></section>
      </div>
    </Sheet>
  );
}

const slug = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "side-b";
type Kind = "wav" | "m4a" | "stems" | "midi" | "sideb";
function Export({ close }: { close: () => void }) {
  const s = useStudio(), { piece } = s, bars = barsOf(piece), seconds = bars * barOf(piece) * tickSeconds(piece.bpm), [kind, setKind] = useState<Kind>("wav"), [small, setSmall] = useState(false), [part, setPart] = useState<number | null>(null), [wrong, setWrong] = useState(""), [link, setLink] = useState<{ url: string; copied: boolean } | null>(null), [inside, setInside] = useState(0), alive = useRef(true);
  const filled = piece.layers.filter((l) => l.parts.some((x) => x.notes.length || l.song)), notes = filled.some((l) => !l.song), missing = piece.layers.some((l) => l.song && s.gone.includes(l.song.file)), mb = (perSecond: number, n = 1) => { const v = ((seconds + 2) * perSecond * n) / 1e6; return v < 10 ? `${v.toFixed(1)} MB` : `${Math.round(v)} MB`; };
  useEffect(() => { alive.current = true; void canM4a(48000).then(setSmall); void Promise.all([...new Set(piece.layers.flatMap(filesOf))].map((id) => kept(id).catch(() => null))).then((all) => setInside(all.reduce((a, f) => a + (f?.size ?? 0), 0))); return () => { alive.current = false; }; }, []);
  const LIST: { id: Kind; name: string; about: string; size: string; off?: boolean }[] = [
    { id: "wav", name: w("Best quality"), about: w("WAV, 24 bit. For publishing, or for more work in a studio."), size: mb(288000) },
    ...(small ? [{ id: "m4a" as const, name: w("Small file"), about: w("M4A. For sending to people and posting."), size: mb(24000) }] : []),
    { id: "stems", name: w("Each track on its own"), about: w("A ZIP of WAV files that line up in any music software."), size: mb(288000, Math.max(1, filled.length)) },
    { id: "midi", name: w("Just the notes"), about: w("MIDI, to play with other instruments."), size: w("Tiny"), off: !notes },
    { id: "sideb", name: w("Project file"), about: w("Opens here again on any device, with your own sounds inside."), size: inside > 1e5 ? `${(inside / 1e6).toFixed(inside < 1e7 ? 1 : 0)} MB` : w("Tiny") },
  ];
  const go = async () => {
    if (part !== null) return;
    setPart(0); setWrong(""); await new Promise((ok) => setTimeout(ok, 40));
    const name = slug(piece.name), tick = (v: number) => { if (alive.current) setPart(v); };
    try {
      if (kind === "midi") saveFile(new Blob([midi(piece, nameOf)], { type: "audio/midi" }), `${name}.mid`);
      else if (kind === "sideb") saveFile(await saveProject(piece), `${name}.sideb`);
      else if (kind === "stems") {
        const list = await stems(piece, 48000, tick), top = Math.min(...list.map((x) => headroom(x.sheet)));
        saveFile(zip([...list.map(({ layer, sheet }, i) => ({ name: `${String(i + 1).padStart(2, "0")} ${nameOf(layer).replace(/[\\/:*?"<>|]/g, "")}.wav`, data: wavBytes(sheet.l, sheet.r, sheet.sr, 24, Math.min(1, top)) })), ...(notes ? [{ name: "Notes.mid", data: midi(piece, nameOf) }] : []), { name: "About.txt", data: new TextEncoder().encode(`${piece.name}\r\n${piece.bpm} BPM\r\n${w("All files start together at bar 1.")}\r\n`) }]), `${name}-layers.zip`);
      } else {
        const m = await mixdown(piece, 48000, tick), gain = headroom(m);
        saveFile(kind === "m4a" ? await encodeM4a(m.l, m.r, m.sr, gain) : new Blob([wavBytes(m.l, m.r, m.sr, 24, gain)], { type: "audio/wav" }), `${name}.${kind}`);
      }
      studio.set({ say: w("Your file is saved") });
    } catch { if (alive.current) setWrong(w("That file couldn't be made. Close other tabs to free some memory, then try again.")); }
    if (alive.current) setPart(null);
  };
  const copy = async () => { if (encode(piece).length > LONGEST) { setWrong(w("This piece is too full for a link. Download it instead.")); return; } const url = makeLink(piece); let copied = true; try { await navigator.clipboard.writeText(url); } catch { copied = false; } setLink({ url, copied }); };
  return (
    <Sheet title={w("Export")} close={close}>
      <p className="sh-fact">{piece.name}, {clock(seconds)}</p>
      {!filled.length ? <p className="sh-note">{w("There's nothing to export yet. Add some notes first.")}</p> : <>
        <div className="sh-kinds" role="radiogroup" aria-label={w("Kind of file")}>{LIST.map((x) => <label key={x.id} data-off={x.off || undefined}><input type="radio" name="kind" checked={kind === x.id} disabled={x.off || part !== null} onChange={() => setKind(x.id)} /><span><b>{x.name}</b><small>{x.about}</small></span><em>{x.size}</em></label>)}</div>
        {missing && <p className="sh-note">{w("A song in this piece is missing on this device, so it won't be in the file.")}</p>}
        {wrong && <p className="sh-note" role="alert">{wrong}</p>}
        <button type="button" className="btn sh-go" disabled={part !== null} aria-live="polite" style={part !== null ? { backgroundSize: `${part * 100}% 100%` } : undefined} onClick={() => void go()}>{part === null ? w("Download") : w("Making your file, {n}%", { n: Math.round(part * 100) })}</button>
      </>}
      <div className="sh-link"><span>{w("Link to this piece")}<small>{piece.layers.some((l) => filesOf(l).length) ? w("Anyone can open and change a copy. Your own songs and sounds aren't in it.") : w("Anyone can open it and change a copy.")}</small></span><button type="button" onClick={() => void copy()}>{link?.copied ? w("Copied") : w("Copy link")}</button></div>
      {link && !link.copied && <input className="sh-url" readOnly aria-label={w("Link")} value={link.url} ref={(el) => el?.select()} />}
    </Sheet>
  );
}

/** Everything about the whole piece in one place. A phone has the rest of the top bar in here too. */
function PieceSheet({ open, close }: { open: (p: Panel | null) => void; close: () => void }) {
  const s = useStudio(), phone = usePhone(), { keep, text, said } = useKeep();
  return (
    <Sheet title={w("This piece")} close={close}>
      {phone && <a className="sh-big" href="/guitar"><span>{w("Play your guitar through amps and pedals")}</span><Icon name="play" /></a>}
      {phone && <label className="sh-name"><span>{w("Name")}</span><input value={s.piece.name} maxLength={40} spellCheck={false} onChange={(e) => studio.setName(e.target.value)} /></label>}
      <div className="sh-facts">
        <div><span>{w("Tempo")}</span><button type="button" className="sh-tap" data-tip={w("Press along with the beat")} onClick={() => studio.tap()}>{w("Tap")}</button><Tempo /></div>
        <RootPick /><ScalePick /><MeterPick /><SwingPick />
        {phone && <Check on={s.click} set={(click) => studio.set({ click })} label={w("Metronome")} />}
      </div>
      {phone && <ul className="sh-list">
        {s.redo > 0 && <li><button type="button" onClick={() => studio.redo()}><span>{w("Redo")}</span><small>{w("Do again what was undone")}</small></button></li>}
        <li><button type="button" onClick={() => open("new")}><span>{w("New project")}</span><small>{w("Empty, in a style, or from a finished one")}</small></button></li>
        <li><a href="/side-b"><span>{w("Your projects")}</span><small>{w("Everything you made, on the start page")}</small></a></li>
        <li><button type="button" onClick={keep}><span>{said ? text : w("Save to your account")}</span><small>{w("Open it later on any device")}</small></button></li>
        <li><button type="button" onClick={() => open("help")}><span>{w("Guide")}</span><small>{w("A walk around, and help on every part")}</small></button></li>
      </ul>}
      {phone && <><h3>{w("Only in Side B")}</h3><ul className="sh-list">
        <li><button type="button" onClick={() => { close(); studio.set({ make: "sound" }); studio.hum(); }}><span>{w("Hum it")}</span><small>{w("Your voice becomes notes or drums")}</small></button></li>
        <li><button type="button" onClick={() => open("raga")}><span>{w("Raga and taal")}</span><small>{w("Indian scales, tabla cycles and a tanpura")}</small></button></li>
        <li><button type="button" onClick={() => { close(); studio.close(); studio.setEnergyLine(!s.energy); }}><span>{s.energy ? w("Hide the energy line") : w("Energy line")}</span><small>{w("Pull one line to shape the song")}</small></button></li>
        <li><button type="button" onClick={() => { close(); if (!(s.checking && s.mix === "levels")) studio.checkMix(); }}><span>{w("Mix check")}</span><small>{w("Listens for you, and fixes what it finds")}</small></button></li>
        <li><button type="button" onClick={() => open("plan")}><span>{w("Song layout")}</span><small>{w("Intro, verses and choruses in one press")}</small></button></li>
        <li><button type="button" onClick={() => open("marks")}><span>{w("Sections")}</span><small>{w("Verse, chorus and the rest")}</small></button></li>
      </ul></>}
      <p className="sh-note">{phone ? <BuyLink plan={SHOP.defaultPlan} className="link">{w("Get Premium")}</BuyLink> : w("A new key or scale moves every tune with it, so the tracks still fit together.")}</p>
    </Sheet>
  );
}
