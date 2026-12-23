import { useEffect, useRef, useState, type ReactNode } from "react";
import { BuyLink } from "@/components/ui/BuyButton";
import { SHOP } from "@/config";
import { barsOf, clock, keyName, tickSeconds, BAR } from "../model";
import { midi, mixdown, stems } from "../bounce";
import { canM4a, encodeM4a } from "../engine/m4a";
import { headroom, wavBytes } from "../engine/wav";
import { zip } from "../engine/zip";
import { LONGEST, encode, makeLink } from "../recipe";
import { KITS } from "../sound/drums";
import { TONES } from "../sound/tones";
import { STARTERS } from "../starters";
import { nameOf, studio, useStudio } from "../studio";
import { KeyPick, SwingPick, Tempo, useKeep, type Panel } from "./Bar";
import { File as FileButton } from "./Editor";
import { Btn, saveFile } from "./ui";
import { w } from "@/content/say";

/* Things that need a decision open on their own, over everything else, and close when it is made. */
function Sheet({ title, close, children, wide }: { title: string; close: () => void; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = box.current!; if (!d.open) d.showModal(); }, []);
  return (
    <dialog ref={box} className="sh" data-wide={wide || undefined} aria-label={title} data-lenis-prevent="" onClose={close} onCancel={close} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="sh-in"><div className="sh-top"><h2>{title}</h2><Btn icon="close" label={w("Close")} onClick={close} /></div>{children}</div>
    </dialog>
  );
}
export function Dialogs({ panel, open }: { panel: Panel | null; open: (p: Panel | null) => void }) {
  const close = () => open(null);
  return panel === "new" ? <New close={close} /> : panel === "add" ? <Add close={close} /> : panel === "export" ? <Export close={close} /> : panel === "piece" ? <PieceSheet open={open} close={close} /> : null;
}

function New({ close }: { close: () => void }) {
  const go = (i: number | null) => { studio.start(i); close(); };
  return (
    <Sheet title={w("New piece")} close={close}>
      <button type="button" className="sh-big" onClick={() => go(null)}><span>{w("Empty piece")}</span><small>{w("One layer of drums, and nothing in it yet.")}</small></button>
      <h3>{w("Or start from a finished one")}</h3>
      <ul className="sh-list">{STARTERS.map((g) => <li key={g.i}><button type="button" onClick={() => go(g.i)}><span>{w(g.name)}</span><small>{w("{bpm} BPM, {key}", { bpm: g.bpm, key: keyName(g) })}</small></button></li>)}</ul>
      <p className="sh-note">{w("This takes the place of the piece you have open. Undo brings it back.")}</p>
    </Sheet>
  );
}
function Add({ close }: { close: () => void }) {
  const add = (kind: "drums" | "tone", id: string) => { studio.addLayer(kind, id); close(); }, groups = [...new Set(TONES.map((t) => t.group))];
  return (
    <Sheet title={w("Add a layer")} close={close} wide>
      <div className="sh-own"><p><b>{w("Your own song")}</b><small>{w("MP3, WAV, M4A or MP4. It stays on your device.")}</small></p><FileButton words={w("Choose a file")} className="btn-line" pick={(f) => { close(); void studio.bringSong(f); }} /></div>
      <div className="sh-groups">
        <fieldset><legend>{w("Drums")}</legend>{KITS.map((k) => <button key={k.id} type="button" onClick={() => add("drums", k.id)}>{w(k.name)}</button>)}</fieldset>
        {groups.map((g) => <fieldset key={g}><legend>{w(g)}</legend>{TONES.filter((t) => t.group === g).map((t) => <button key={t.id} type="button" onClick={() => add("tone", t.id)}>{w(t.name)}</button>)}</fieldset>)}
      </div>
    </Sheet>
  );
}

const slug = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "side-b";
type Kind = "wav" | "m4a" | "stems" | "midi";
function Export({ close }: { close: () => void }) {
  const s = useStudio(), { piece } = s, bars = barsOf(piece), seconds = bars * BAR * tickSeconds(piece.bpm), [kind, setKind] = useState<Kind>("wav"), [small, setSmall] = useState(false), [part, setPart] = useState<number | null>(null), [wrong, setWrong] = useState(""), [link, setLink] = useState<{ url: string; copied: boolean } | null>(null), alive = useRef(true);
  const filled = piece.layers.filter((l) => l.parts.some((x) => x.notes.length || l.song)), notes = filled.some((l) => !l.song), missing = piece.layers.some((l) => l.song && s.gone.includes(l.song.file)), mb = (perSecond: number, n = 1) => { const v = ((seconds + 2) * perSecond * n) / 1e6; return v < 10 ? `${v.toFixed(1)} MB` : `${Math.round(v)} MB`; };
  useEffect(() => { alive.current = true; void canM4a(48000).then(setSmall); return () => { alive.current = false; }; }, []);
  const LIST: { id: Kind; name: string; about: string; size: string; off?: boolean }[] = [
    { id: "wav", name: w("Best quality"), about: w("WAV, 24 bit. For publishing, or for more work in a studio."), size: mb(288000) },
    ...(small ? [{ id: "m4a" as const, name: w("Small file"), about: "M4A. For sending to people and posting.", size: mb(24000) }] : []),
    { id: "stems", name: w("Each layer on its own"), about: w("A ZIP of WAV files that line up in any music software."), size: mb(288000, Math.max(1, filled.length)) },
    { id: "midi", name: w("Just the notes"), about: w("MIDI, to play with other instruments."), size: w("Tiny"), off: !notes },
  ];
  const go = async () => {
    if (part !== null) return;
    setPart(0); setWrong(""); await new Promise((ok) => setTimeout(ok, 40));
    const name = slug(piece.name), tick = (v: number) => { if (alive.current) setPart(v); };
    try {
      if (kind === "midi") saveFile(new Blob([midi(piece, nameOf)], { type: "audio/midi" }), `${name}.mid`);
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
        <div className="sh-kinds" role="radiogroup" aria-label={w("Kind of file")}>{LIST.map((k) => <label key={k.id} data-off={k.off || undefined}><input type="radio" name="kind" checked={kind === k.id} disabled={k.off || part !== null} onChange={() => setKind(k.id)} /><span><b>{k.name}</b><small>{k.about}</small></span><em>{k.size}</em></label>)}</div>
        {missing && <p className="sh-note">{w("A song in this piece is missing on this device, so it won't be in the file.")}</p>}
        {wrong && <p className="sh-note" role="alert">{wrong}</p>}
        <button type="button" className="btn sh-go" disabled={part !== null} aria-live="polite" style={part !== null ? { backgroundSize: `${part * 100}% 100%` } : undefined} onClick={() => void go()}>{part === null ? w("Download") : w("Making your file, {n}%", { n: Math.round(part * 100) })}</button>
      </>}
      <div className="sh-link"><span>{w("Link to this piece")}<small>{piece.layers.some((l) => l.song) ? w("Anyone can open and change a copy. Your own song isn't in it.") : w("Anyone can open it and change a copy.")}</small></span><button type="button" onClick={() => void copy()}>{link?.copied ? w("Copied") : w("Copy link")}</button></div>
      {link && !link.copied && <input className="sh-url" readOnly aria-label={w("Link")} value={link.url} ref={(el) => el?.select()} />}
    </Sheet>
  );
}

/** Phones: everything about the whole piece in one place. */
function PieceSheet({ open, close }: { open: (p: Panel | null) => void; close: () => void }) {
  const s = useStudio(), { keep, text, said } = useKeep();
  return (
    <Sheet title={w("This piece")} close={close}>
      <label className="sh-name"><span>{w("Name")}</span><input value={s.piece.name} maxLength={40} spellCheck={false} onChange={(e) => studio.setName(e.target.value)} /></label>
      <div className="sh-facts"><div><span>{w("Tempo")}</span><Tempo /></div><KeyPick /><SwingPick /></div>
      <ul className="sh-list">
        {s.redo > 0 && <li><button type="button" onClick={() => studio.redo()}><span>{w("Redo")}</span><small>{w("Do again what was undone")}</small></button></li>}
        <li><button type="button" onClick={() => open("new")}><span>{w("New piece")}</span><small>{w("Empty, or from a finished one")}</small></button></li>
        <li><button type="button" onClick={keep}><span>{said ? text : w("Save to your account")}</span><small>{w("Open it later on any device")}</small></button></li>
        <li><button type="button" onClick={() => { close(); dispatchEvent(new Event("sideb-guide")); }}><span>{w("Guide")}</span><small>{w("How this works, in four steps")}</small></button></li>
      </ul>
      <p className="sh-note"><BuyLink plan={SHOP.defaultPlan} className="link">{w("Get Premium")}</BuyLink></p>
    </Sheet>
  );
}
