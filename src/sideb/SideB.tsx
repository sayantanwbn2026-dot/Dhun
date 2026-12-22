import { useEffect, useRef, useState } from "react";
import { AnimatePresence, animate, motion } from "framer-motion";
import ColorField from "@/components/hero/ColorField";
import { director } from "@/components/hero/director";
import { Record } from "@/components/hero/Record";
import { GROOVES, LAYERS, STATIONS, VOICES, type StationId } from "./data";
import { LONGEST, sb, useSideB } from "./engine/engine";
import { Guide, guideSeen } from "./Guide";
import { Action, Meter, Slide, Toggle, aim, focusFree, store, unit, useCalm, useCompact } from "./kit";
import { STAGES } from "./stations";
import { PAD_KEYS } from "./stations/drums";
import { BeatFix, clock } from "./stations/song";
import { readLink } from "./share";

const LAYER = { record: "Record", drums: "Drums", lines: "Lines", waves: "Waves" };
const LINE_KEYS = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon"];
const HINT: Partial<Record<StationId, string>> = {
  song: "Arrows jump a bar, O loops four", drums: "Z to N hit the pads", lines: "A to L pluck strings", tempo: "Space taps", crates: "Arrows flip, Enter plays", india: "Arrows tune",
};
const EASE_OUT = [0.16, 1, 0.3, 1] as const, EASE_IN = [0.7, 0, 0.84, 0] as const;

/**
 * One instrument at a time. Tabs above it, its name on the left, its controls
 * on the right, the player underneath. The mixer stays folded until asked for.
 */
export default function SideB() {
  const s = useSideB(), calm = useCalm(), compact = useCompact();
  const root = useRef<HTMLDivElement>(null), list = useRef<HTMLElement>(null);
  const [sent, setSent] = useState(false), [mix, setMix] = useState(false), [guide, setGuide] = useState<number | null>(null), asked = useRef(false);
  const station = STATIONS.find((x) => x.id === s.station)!, { Stage, Controls } = STAGES[s.station];
  const groove = GROOVES[s.groove], key = sb.key, off = key && Math.abs(key.cents) > 2 ? ` ${key.cents > 0 ? "+" : "−"}${Math.abs(key.cents)}` : "";
  const facts = [sb.timed && `${Math.round(sb.bpm)} BPM`, key && `${key.name}${off}`].filter(Boolean).join(", ") || "Your song";

  useEffect(() => {
    // A beat put aside to sign in comes back first. A link from someone else comes next.
    const mine = store.get("draft");
    if (mine) store.set("draft", "");
    if (mine && readLink(`#tape=${mine}`)) sb.set({ station: "tape" });
    else if (readLink(location.hash)) setSent(true);
    else if (!guideSeen()) setGuide(0);
    if (window.OfflineAudioContext) { sb.prepare(); void sb.press(sb.s.groove, sb.s.tempo); }
    const show = () => { asked.current = true; setGuide(0); };
    addEventListener("sideb-guide", show);
    // Leaving the page puts the record away.
    return () => { removeEventListener("sideb-guide", show); sb.pause(); director.p = 0; director.vinyl = true; };
  }, []);
  // The record arrives as Side A and turns over once.
  useEffect(() => {
    if (calm) { director.p = 1; return; }
    director.p = 0.2;
    const turn = animate(0.2, 1, { duration: 1.5, delay: 0.35, ease: "linear", onUpdate: (v) => (director.p = v) });
    return () => turn.stop();
  }, [calm]);
  useEffect(() => { director.compact = compact; }, [compact]);
  useEffect(() => { director.vinyl = s.station === "vinyl"; }, [s.station]);
  useKeys();
  // A song can be dropped anywhere on the page.
  const [over, setOver] = useState(false);
  useEffect(() => {
    let off = 0;
    const drag = (e: DragEvent) => { if (!e.dataTransfer?.types.includes("Files")) return; e.preventDefault(); setOver(true); clearTimeout(off); off = window.setTimeout(() => setOver(false), 180); };
    const drop = (e: DragEvent) => { const f = e.dataTransfer?.files[0]; if (!f) return; e.preventDefault(); setOver(false); setGuide(null); void sb.load(f); };
    addEventListener("dragover", drag); addEventListener("drop", drop);
    return () => { clearTimeout(off); removeEventListener("dragover", drag); removeEventListener("drop", drop); };
  }, []);
  // The left-hand light breathes with the middle of the music, and jumps a little on a snare.
  useEffect(() => {
    const field = root.current!.querySelector<HTMLElement>(".color-field");
    let flash = 0;
    const offS = sb.onSound((e) => { if (e.kind === "drum" && e.voice === "snare") flash = 0.1; });
    const offF = sb.onFrame((_, dt) => {
      if (!field) return;
      flash *= Math.exp(-dt / 0.09);
      field.style.filter = `brightness(${((1 + (sb.light.power - 1) * 0.5) * (1 + 0.12 * sb.light.mid + flash)).toFixed(3)})`;
      field.style.translate = `${(sb.light.mid * 6).toFixed(1)}px 0`;
    });
    return () => { offS(); offF(); };
  }, []);
  useEffect(() => {
    if (!compact) return;
    const el = list.current, on = el?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (el && on) el.scrollTo({ left: on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2, behavior: calm ? "auto" : "smooth" });
  }, [s.station, compact, calm]);

  const help = s.status === "unsupported" ? ["This browser can't play Side B.", ""]
    : s.track && s.station === "song" ? (s.track.bpm ? ["Drag the wave to scratch.", "Press the song below it to jump."] : ["No steady beat in this one.", "Tap along and drums can join."])
    : sent && s.status === "asleep" ? ["Someone sent you a tape.", "Turn the power on to hear it."] : s.status === "asleep" && s.station === "vinyl" ? ["A beat studio you play by hand.", "Turn the power on to start."] : station.help;
  const fold = calm ? {} : { initial: { clipPath: "inset(-4% 50% -4% 50%)" }, animate: { clipPath: "inset(-4% -6% -4% -6%)", transition: { duration: 0.32, ease: EASE_OUT } }, exit: { clipPath: "inset(-4% 50% -4% 50%)", transition: { duration: 0.18, ease: EASE_IN } } };
  const word = calm ? {} : { initial: { y: "110%" }, animate: { y: 0, transition: { duration: 0.42, ease: EASE_OUT, delay: 0.08 } }, exit: { y: "-110%", transition: { duration: 0.18, ease: EASE_IN } } };

  return (
    <div className="sb" ref={root} data-station={s.station} data-on={s.status === "playing" || undefined} data-guide={guide !== null || undefined} data-over={over || undefined}>
      <ColorField reduced={calm} />
      <div className="sb-rules" aria-hidden="true"><i className="vline v1" /><i className="vline v3" /></div>

      <nav className="sb-list" ref={list} aria-label="Instruments">
        {STATIONS.map((x) => <button key={x.id} type="button" aria-pressed={x.id === s.station} onClick={() => sb.go(x.id)}>{x.name}</button>)}
      </nav>

      <div className="record-slot" data-away={s.station !== "vinyl" || undefined}><Record reduced={calm} still={!calm && s.station === "vinyl"} /></div>
      <div className="sb-stage" data-stage="">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={s.station} className="sb-in" {...fold}><Stage /></motion.div>
        </AnimatePresence>
        <Brackets />
      </div>

      {guide !== null && <Guide at={guide} set={setGuide} asked={asked.current} />}
      <div className="sb-head-block">
        <h2 className="sr-only">{station.verb} {station.name}</h2>
        <div className="sb-word" aria-hidden="true">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={s.station} {...word}><span className="sb-verb">{station.verb}</span><span className="sb-name sunrise">{station.name}</span></motion.div>
          </AnimatePresence>
        </div>
        <p className="sb-help">{help[0]} <br />{help[1]}</p>
      </div>

      <TapeButton />
      <div className="sb-controls" role="group" aria-label={`${station.name} controls`}>
        <Controls />
        <Action label="Tempo and mix" expanded={mix} onClick={() => setMix(!mix)}>{mix ? "Close" : "Open"}</Action>
        {mix && !s.track && s.rec.phase === "idle" && <Slide label="BPM" min={60} max={180} step={1} value={s.asked ?? s.tempo ?? groove.bpm} text={String(s.asked ?? s.tempo ?? groove.bpm)} reset={groove.bpm} onChange={(v) => sb.setTempo(v)} />}
        {mix && s.track && s.station === "song" && !s.loading && <BeatFix track={s.track} />}
        {mix && sb.timed && <Toggle label="Metronome" on={s.click} onChange={(click) => sb.set({ click })} />}
        {mix && LAYERS.map((l) => (
          <div key={l} className="sb-row sb-layer" data-muted={s.mutes[l] || undefined}>
            <span className="sb-row-label">{l === "record" && s.track ? "Song" : LAYER[l]}</span>
            <span className="sb-row-value"><Meter n={16} read={() => Math.min(1, Math.sqrt(sb.levels[l]) * 1.6)} />
              <button type="button" aria-pressed={s.mutes[l]} aria-label={`Mute ${LAYER[l].toLowerCase()}`} onClick={() => sb.mute(l)}>{s.mutes[l] ? "Muted" : "Mute"}</button></span>
          </div>
        ))}
        {mix && <p className="sb-small sb-keys">Space plays. 1 to 9 change instrument. R records. {HINT[s.station] ? `${HINT[s.station]}.` : ""}</p>}
      </div>

      <div className="sb-player">
        <button type="button" className="sb-play" onClick={() => sb.toggle()} aria-label={s.status === "playing" ? "Pause" : "Play"}><i data-on={s.status === "playing" || undefined} /></button>
        <p className="sb-groove"><span>{s.track?.name ?? groove.name}</span><small>{facts}</small></p>
        <Meter n={compact ? 32 : 64} className="sb-loop" read={(t) => { const r = sb.s.rec; return r.phase === "rolling" && r.t1 - r.t0 < LONGEST ? (t - r.t0) / (r.t1 - r.t0) : sb.deck && sb.s.track ? sb.deck.place(sb.deck.slipAt(t)) / sb.deck.length : sb.deck ? (((sb.stepAt(t) % 64) + 64) % 64) / 64 : 0; }} />
        <label className="sb-volume"><span>Volume</span>
          <input type="range" min={0} max={1} step={1 / 22} value={s.muteAll ? 0 : s.volume} aria-valuetext={`${Math.round((s.muteAll ? 0 : s.volume) * 100)} percent`} style={{ "--v": s.muteAll ? 0 : Math.round(s.volume * 22) / 22 } as React.CSSProperties} onChange={(e) => sb.setVolume(+e.target.value)} />
        </label>
      </div>
      <p className="sr-only" role="status">{s.say}</p>
    </div>
  );
}

/** Power, then record. Always in the same place, always the next thing to do. */
function TapeButton() {
  const s = useSideB(), text = useRef<HTMLSpanElement>(null), woke = useRef(false), { rec } = s;
  const label = s.status === "asleep" ? "Power on" : s.status === "starting" ? "Warming up" : s.status === "blocked" ? "Tap again for sound" : s.status === "paused" ? "Play" : s.status === "unsupported" ? "No sound here" : "Record";
  useEffect(() => {
    if (rec.phase === "idle") return;
    let last = "";
    return sb.onFrame((t) => {
      const beat = sb.stepDur * 4, left = Math.ceil((sb.s.rec.t0 - t) / beat);
      const now = left === Infinity ? "Getting ready" : left > 0 ? `Starts in ${left}` : sb.s.rec.t1 - sb.s.rec.t0 === LONGEST ? `Stop, ${clock(t - sb.s.rec.t0)}` : `Stop, ${Math.max(0, Math.ceil(sb.s.rec.t1 - t))}s left`;
      if (now !== last && text.current) text.current.textContent = last = now;
    });
  }, [rec.phase]);
  return (
    <button type="button" className="sb-power" data-rec={rec.phase === "idle" ? undefined : rec.phase} disabled={s.status === "unsupported"}
      // A mouse can start the sound on the way down, which is a tenth of a second sooner.
      onPointerDown={(e) => { woke.current = e.pointerType === "mouse" && e.button === 0 && s.status !== "playing"; if (woke.current) sb.power(); }}
      onClick={() => { if (woke.current) woke.current = false; else if (s.status === "playing") sb.record(); else sb.power(); }}>
      <i aria-hidden="true" /><span ref={text} key={rec.phase === "idle" ? label : "rec"}>{label}</span></button>
  );
}

/** Yellow brackets that stand in for the mouse pointer. */
function Brackets() {
  const ref = useRef<HTMLDivElement>(null), again = useRef<(() => void) | null>(null);
  const { station, status, take, rec } = useSideB();
  // What was under the mouse may have just gone.
  useEffect(() => again.current?.(), [station, status, take, rec.phase]);
  useEffect(() => {
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const el = ref.current!, stage = el.parentElement!;
    let px = 0, py = 0, press = 0, box = [0, 0, 0, 0];
    const place = () => {
      const r = stage.getBoundingClientRect(), x = px - r.left, y = py - r.top, half = 13 * unit();
      const hit = document.elementFromPoint(px, py)?.closest("[data-play]")?.getBoundingClientRect();
      const a = hit ? { x: hit.left - r.left, y: hit.top - r.top, w: hit.width, h: hit.height } : aim.at?.(x, y);
      const pad = 5, t = a ? [a.x - pad, a.y - pad, a.w + pad * 2, a.h + pad * 2] : [x - half, y - half, half * 2, half * 2];
      el.dataset.snap = a ? "" : "free"; box = [t[0] + press, t[1] + press, t[2] - press * 2, t[3] - press * 2];
      el.style.transform = `translate(${box[0]}px,${box[1]}px)`; el.style.width = `${box[2]}px`; el.style.height = `${box[3]}px`;
    };
    const move = (e: PointerEvent) => { px = e.clientX; py = e.clientY; const r = stage.getBoundingClientRect(); if (e.pointerType !== "mouse" || px < r.left || px > r.right || py < r.top || py > r.bottom) { el.style.opacity = "0"; return; } el.style.opacity = "1"; place(); };
    const down = () => { press = 3; place(); }, up = () => { press = 0; place(); }, leave = () => (el.style.opacity = "0");
    addEventListener("pointermove", move); addEventListener("pointerdown", down, true); addEventListener("pointerup", up); document.documentElement.addEventListener("pointerleave", leave);
    stage.dataset.fine = ""; again.current = place;
    return () => { again.current = null; removeEventListener("pointermove", move); removeEventListener("pointerdown", down, true); removeEventListener("pointerup", up); document.documentElement.removeEventListener("pointerleave", leave); };
  }, []);
  return <div className="sb-brackets" ref={ref} aria-hidden="true"><i /><i /><i /><i /></div>;
}

/** Physical keys, so every keyboard layout works. Browser shortcuts are left alone. */
function useKeys() {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
      if (e.code === "Escape") { if (sb.s.rec.phase !== "idle") sb.record(); (document.activeElement as HTMLElement | null)?.blur(); return; }
      if (!focusFree()) return;
      const st = sb.s.station, on = document.activeElement as HTMLElement | null;
      if (e.code === "Space") {
        // Someone moving by keyboard presses the focused button. Anyone else means play.
        if (on?.matches("button:focus-visible, a:focus-visible, summary:focus-visible") && st !== "tempo") return;
        e.preventDefault();
        if (e.repeat) return;
        if (st === "tempo") dispatchEvent(new CustomEvent("sideb-tap", { detail: e.timeStamp })); else sb.toggle();
        return;
      }
      if (e.repeat) return;
      const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      if (digit) return sb.go(STATIONS[+digit[1] - 1].id);
      if (st === "song" && sb.s.track && !on?.matches("input, [role=slider]")) {
        if (e.code === "ArrowRight") return sb.skipBars(1); if (e.code === "ArrowLeft") return sb.skipBars(-1);
        if (e.code === "KeyO") return sb.setLoop(sb.s.loop ? 0 : 4);
      }
      if (st === "drums") { const i = PAD_KEYS.findIndex((k) => e.code === `Key${k}`); if (i >= 0) return sb.pad(VOICES[i], 0.9); }
      if (st === "lines") { const i = LINE_KEYS.indexOf(e.code); if (i >= 0) return sb.pluckString(i, 0.7, 0.3); }
      if (e.code === "KeyX") return sb.setCut(true);
      if (e.code === "KeyR") return sb.on ? sb.record() : sb.power();
      if (e.code === "KeyM") return sb.muteAll();
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "KeyX") sb.setCut(false);
      const i = PAD_KEYS.findIndex((k) => e.code === `Key${k}`);
      if (i >= 0) sb.padUp(VOICES[i]);
    };
    addEventListener("keydown", down); addEventListener("keyup", up);
    return () => { removeEventListener("keydown", down); removeEventListener("keyup", up); };
  }, []);
}
