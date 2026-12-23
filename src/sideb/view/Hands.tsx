import { useEffect, useRef, useState } from "react";
import { chordOn, clamp, inKey, noteName, type Layer } from "../model";
import { toneOf } from "../sound/tones";
import { padName, padsOf, studio, useStudio, type Strum, type Surf, type Way } from "../studio";
import { Strings, Waves, useChords } from "./Surface";
import { Btn, Pick, Seg, typing, usePhone } from "./ui";
import { k, w } from "@/content/say";

/* Playing by hand: on keys or pads, on water, on strings, with the computer's keys, or on a real keyboard on a cable. */
const WHITE = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK"], BLACK: Record<string, number> = { KeyW: 1, KeyE: 3, KeyT: 6, KeyY: 8, KeyU: 10, KeyO: 13 }, STEPS = [0, 2, 4, 5, 7, 9, 11, 12], PADS = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyQ", "KeyW", "KeyE", "KeyT", "KeyY", "KeyU"];

/* ---------- a keyboard on a cable ---------- */
let access: MIDIAccess | null = null; const light = new Set<(p: number, on: boolean) => void>();
const plugged = () => (access ? [...access.inputs.values()].map((i) => i.name ?? w("Keyboard")) : []);
/** It plays whichever layer is open, on every tab. */
function heard(e: MIDIMessageEvent) {
  const l = studio.layer; if (!e.data || !l || l.kind === "song") return;
  const [a, n, v] = e.data, kind = a & 0xf0, p = l.kind === "drums" ? (n >= 36 && n < 52 ? n - 36 : n % 10) : clamp(n, 21, 108);
  if (kind === 0x90 && v > 0) { studio.player.down(`midi${n}`, l, p, v); light.forEach((f) => f(p, true)); } else if (kind === 0x80 || kind === 0x90) { studio.player.up(`midi${n}`); light.forEach((f) => f(p, false)); }
}
function Cable() {
  const [has, setHas] = useState(false), [names, setNames] = useState(plugged), [no, setNo] = useState(false);
  useEffect(() => { setHas(typeof navigator.requestMIDIAccess === "function"); if (access) access.onstatechange = tie; }, []);
  const tie = () => { for (const i of access!.inputs.values()) i.onmidimessage = heard; setNames(plugged()); };
  const plug = async () => { try { studio.player.wake(); access = await navigator.requestMIDIAccess(); access.onstatechange = tie; tie(); setNo(false); } catch { setNo(true); } };
  if (!has) return null;
  return <Btn icon="link" label={access ? (names.length ? w("Playing from {name}", { name: names.join(", ") }) : w("No keyboard found. Plug one in.")) : no ? w("The browser said no. Allow MIDI for this page in its settings.") : w("Play from a MIDI keyboard on a cable")} words={access ? (names.length ? names[0].slice(0, 20) : w("Plug one in")) : no ? w("Not allowed") : w("MIDI keyboard")} on={names.length > 0} onClick={() => void plug()} />;
}

const RHYTHMS: readonly (readonly [number, string])[] = [[0, k("Follow my finger")], [96, "1/4"], [48, "1/8"], [32, k("1/8 triplet")], [24, "1/16"]], SIDES: readonly (readonly [Surf["side"], string])[] = [["tone", k("Brightness")], ["loud", k("Velocity")], ["room", k("Reverb")], ["echo", k("Delay")]], STRUMS: readonly (readonly [Strum, string])[] = [["once", k("Once")], ["beat", k("On the beat")], ["folk", k("Down and up")], ["off", k("Between the beats")]];
const baseOf = (l: Layer, octave: number) => clamp(Math.floor(toneOf(l.sound).home / 12) + octave, 2, 7) * 12;
export function Hands({ l }: { l: Layer }) {
  const s = useStudio(), phone = usePhone(), area = useRef<HTMLDivElement>(null), fingers = useRef(new Map<string, number[]>()), drums = l.kind === "drums", base = baseOf(l, s.octave), wide = !phone || innerWidth > innerHeight, pads = drums ? padsOf(l) : [];
  const glow = (p: number, on: boolean) => { const el = area.current?.querySelector<HTMLElement>(`[data-p="${p}"]`); if (el) { if (on) el.dataset.held = ""; else delete el.dataset.held; } };
  const down = (who: string, p: number) => { up(who); const ps = !drums && s.chords ? chordOn(p, s.piece) : [p]; fingers.current.set(who, ps); ps.forEach((q) => { studio.player.down(`${who}:${q}`, l, q, 104); glow(q, true); }); };
  const up = (who: string) => { const ps = fingers.current.get(who); if (!ps) return; fingers.current.delete(who); ps.forEach((q) => { studio.player.up(`${who}:${q}`); if (![...fingers.current.values()].some((o) => o.includes(q))) glow(q, false); }); };
  const now = useRef({ down, up }); now.current = { down, up };
  useEffect(() => { light.add(glow); return () => { light.delete(glow); }; }, []);
  useEffect(() => {
    const at = (code: string) => { if (drums) { const i = PADS.indexOf(code); return i < 0 || !padsOf(l).includes(i) ? null : i; } const j = WHITE.indexOf(code); return j >= 0 ? base + STEPS[j] : code in BLACK ? base + BLACK[code] : null; };
    const kd = (e: KeyboardEvent) => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || typing() || document.querySelector("dialog[open], .pop")) return; if (!drums && (e.code === "KeyZ" || e.code === "KeyX")) { studio.set({ octave: clamp(studio.s.octave + (e.code === "KeyX" ? 1 : -1), -3, 3) }); return; } const p = at(e.code); if (p !== null) { e.preventDefault(); now.current.down(e.code, p); } };
    const ku = (e: KeyboardEvent) => now.current.up(e.code), off = () => { for (const q of [...fingers.current.keys()]) now.current.up(q); };
    addEventListener("keydown", kd); addEventListener("keyup", ku); addEventListener("blur", off);
    return () => { removeEventListener("keydown", kd); removeEventListener("keyup", ku); removeEventListener("blur", off); off(); };
  }, [drums, base, l.id, pads.length]);
  const pOf = (el: Element | null) => { const q = el?.closest<HTMLElement>("[data-p]"); return q && area.current?.contains(q) ? +q.dataset.p! : null; };
  const press = (e: React.PointerEvent) => { if (e.button) return; const p = pOf(e.target as Element); if (p === null) return; (e.target as Element).releasePointerCapture?.(e.pointerId); down(`p${e.pointerId}`, p); };
  // Sliding across the keys plays each one, as on a real keyboard.
  const slide = (e: React.PointerEvent) => { const who = `p${e.pointerId}`, has = fingers.current.get(who); if (!has || drums) return; const p = pOf(document.elementFromPoint(e.clientX, e.clientY)); if (p !== null && p !== has[0]) down(who, p); };
  const lift = (e: React.PointerEvent) => up(`p${e.pointerId}`);
  const click = (e: React.MouseEvent) => { if (e.detail) return; const p = pOf(e.target as Element); if (p === null) return; down("tap", p); setTimeout(() => now.current.up("tap"), 180); };
  const whites = Array.from({ length: wide ? 15 : 8 }, (_, i) => base + Math.floor(i / 7) * 12 + STEPS[i % 7]).filter((p) => p <= 108), black = (p: number) => [0, 2, 5, 7, 9].includes(p % 12);
  const way: Way = drums && s.way === "strings" ? "keys" : s.way, { surf } = s, fits = useChords(l), octave = !drums && <div className="st-tempo" role="group" aria-label={w("Octave")}><Btn icon="less" label={w("Lower")} disabled={s.octave <= -3 || base <= 24} onClick={() => studio.set({ octave: s.octave - 1 })} /><label><b>{noteName(base)}</b></label><Btn icon="add" label={w("Higher")} disabled={s.octave >= 3 || base >= 84} onClick={() => studio.set({ octave: s.octave + 1 })} /></div>;
  const chords = !drums && <Btn icon="chord" label={way === "strings" ? w("Four notes in every chord") : w("One note plays a whole chord")} words={way === "strings" ? w("Fuller") : w("Chords")} on={s.chords} onClick={() => studio.set({ chords: !s.chords })} />;
  const write = <><Btn icon="draw" className="hands-keep" label={surf.keep ? w("What you play is written into the clip") : w("Just playing. Nothing is written down.")} words={w("Write it down")} on={surf.keep} onClick={() => studio.setSurf({ keep: !surf.keep })} /><Btn icon="bin" label={w("Empty this clip")} disabled={!studio.part?.notes.length} onClick={() => studio.wipe()} /></>;
  return (
    <div className="hands" data-way={way}>
      <div className="hands-top" data-lenis-prevent="">
        <Seg<Way> label={w("Play it on")} value={way} options={drums ? [["keys", w("Pads"), "drums"], ["waves", w("Waves"), "waves"]] : [["keys", w("Keys"), "keys"], ["waves", w("Waves"), "waves"], ["strings", w("Strings"), "strings"]]} onPick={(q) => studio.set({ way: q })} />
        {way === "waves" ? <>
          <Pick label={w("Rhythm")} value={surf.every} options={RHYTHMS.map(([v, t]) => [v, w(t)] as const)} onPick={(every) => studio.setSurf({ every })} />
          <Pick label={w("Sideways")} value={surf.side} options={SIDES.map(([v, t]) => [v, w(t)] as const)} onPick={(side) => studio.setSurf({ side })} />
          {fits && !drums && <Btn icon="link" label={w("Lands on the chords the other tracks play")} words={w("Follow chords")} on={surf.follow} onClick={() => studio.setSurf({ follow: !surf.follow })} />}
          {chords}{write}{octave}
        </> : way === "strings" ? <>
          <Pick label={w("Hold a chord")} value={surf.strum} options={STRUMS.map(([v, t]) => [v, w(t)] as const)} onPick={(strum) => studio.setSurf({ strum })} />
          {chords}{write}{octave}
        </> : <>
          {octave}{chords}
          <Btn icon="tidy" label={w("Move what I record onto the beat")} words={w("Quantize")} on={s.tidy} onClick={() => studio.set({ tidy: !s.tidy })} />
          {!phone && <Cable />}
          <p>{s.rec === "off" ? w("Press Record, then play. What you play becomes notes.") : s.rec === "count" ? w("One bar of clicks, then play.") : w("Recording. Press Stop when you're done.")}</p>
        </>}
      </div>
      {way === "waves" ? <Waves key={l.id} l={l} base={base} /> : way === "strings" ? <Strings key={l.id} l={l} base={base} /> :
      <div ref={area} className={drums ? "pads" : "keys"} data-many={pads.length > 10 || undefined} onPointerDown={press} onPointerMove={slide} onPointerUp={lift} onPointerCancel={lift} onPointerLeave={(e) => { if (e.pointerType === "mouse") lift(e); }} onClick={click} onContextMenu={(e) => e.preventDefault()}>
        {drums ? pads.map((i) => <button key={i} type="button" data-p={i}><span>{padName(l, i)}</span><kbd>{PADS[i].slice(3)}</kbd></button>)
          : whites.map((p, i) => <div key={p}><button type="button" data-p={p} data-in={inKey(p, s.piece) || undefined} aria-label={noteName(p)}>{p % 12 === 0 && <span>{noteName(p)}</span>}{i < 8 && <kbd>{WHITE[i].slice(3)}</kbd>}</button>{black(p) && i < whites.length - 1 && <button type="button" data-black="" data-p={p + 1} data-in={inKey(p + 1, s.piece) || undefined} aria-label={noteName(p + 1)}>{i < 8 && <kbd>{Object.keys(BLACK).find((q) => BLACK[q] === p + 1 - base)?.slice(3)}</kbd>}</button>}</div>)}
      </div>}
    </div>
  );
}
