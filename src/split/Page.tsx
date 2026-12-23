import { useEffect, useState, type CSSProperties } from "react";
import { w } from "@/content/say";
import { HUES } from "@/side/art";
import { End, Mark, Switch } from "@/side/Top";
import { Btn, FileButton, Icon, Menu, Seg, Sheet, Tips, pct, saveFile, typing, under, usePhone, type IconName } from "@/sideb/view/parts";
import { MIXES, PARTS, desk, most, useDesk, type State } from "./desk";
import { Empty, FILES } from "./view/Empty";
import { Head, Place, Wave, mmss } from "./view/Waves";

const PICS: IconName[] = ["mic", "drums", "bass", "strings", "keys", "song"];
const clean = (n: string) => n.replace(/[\\/:*?"<>|]/g, "");

/** Any song, taken apart in the browser: one line for each instrument, one player for all of them. */
export default function Splitter() {
  const s = useDesk(), phone = usePhone(), [over, setOver] = useState(false), [help, setHelp] = useState(false), open = s.stage === "open";
  useEffect(() => { desk.arrive(); return () => desk.leave(); }, []);
  useKeys();
  useEffect(() => { if (!s.note) return; const t = setTimeout(() => desk.set({ note: "" }), 9000); return () => clearTimeout(t); }, [s.note]);
  useEffect(() => { // A half-finished split is lost with the page.
    const stay = (e: BeforeUnloadEvent) => { if (desk.s.stage === "open" && desk.s.done < desk.s.of) e.preventDefault(); }; addEventListener("beforeunload", stay); return () => removeEventListener("beforeunload", stay);
  }, []);
  useEffect(() => {
    let off = 0; const drag = (e: DragEvent) => { if (!e.dataTransfer?.types.includes("Files")) return; e.preventDefault(); setOver(true); clearTimeout(off); off = window.setTimeout(() => setOver(false), 180); }, drop = (e: DragEvent) => { const f = e.dataTransfer?.files[0]; if (!f) return; e.preventDefault(); setOver(false); desk.open(f); };
    addEventListener("dragover", drag); addEventListener("drop", drop); return () => { clearTimeout(off); removeEventListener("dragover", drag); removeEventListener("drop", drop); };
  }, []);
  return (
    <div className="st sp" data-over={over || undefined} data-song={open || undefined}>
      <header className="st-head sb-head">
        <div className="st-left"><Mark /><Switch here="splitter" /></div>
        <div className="st-right">{open && <FileButton words={w("New song")} pick={(f) => desk.open(f)} accept={FILES} className="btn-line sp-new" />}<Btn icon="help" label={w("How it works")} words={phone ? undefined : w("Help")} onClick={() => setHelp(true)} /><End here="splitter" /></div>
      </header>
      <main className="sp-main">{open ? <Song /> : <Empty />}</main>
      {s.note && <div className="st-note"><p role="status"><span>{s.note}</span><Btn icon="close" label={w("Close this message")} onClick={() => desk.set({ note: "" })} /></p></div>}
      {over && <div className="sp-drop" aria-hidden="true"><p>{w("Drop your song")}</p></div>}
      {help && <Help close={() => setHelp(false)} />}
      <Tips />
    </div>
  );
}

function Status() {
  const s = useDesk(), left = s.of - s.done, sec = s.pace ? (left * 5.85) / s.pace : 0;
  if (s.wrong) return <p className="sp-status" role="alert"><span>{s.wrong}</span><button type="button" className="btn-line" onClick={() => desk.again()}>{w("Try again")}</button></p>;
  if (!left) return <p className="sp-status">{s.cut ? w("The first {n} minutes of this song, which is as much as this device can hold.", { n: most() }) : w("Split into {n} parts", { n: s.faint.filter((f) => !f).length })}</p>;
  return (
    <div className="sp-status" role="status">
      <span>{s.net !== null && !s.done ? w("Getting the splitter ready, {n}. It only loads once.", { n: pct(s.net) }) : !s.done ? w("Splitting the first seconds. You can already press play.") : sec > 0 ? w(sec > 90 ? "Splitting, about {m} min left. You can already listen and mute." : "Splitting, almost done. You can already listen and mute.", { m: Math.ceil(sec / 60) }) : w("Splitting")}</span>
      <div className="sp-bar"><i style={{ transform: `scaleX(${s.done ? s.done / s.of : (s.net ?? 0) * 0.1})` }} /></div>
    </div>
  );
}

const mixOf = (s: State) => MIXES.find(([, , on]) => !s.solo.some(Boolean) && s.level.every((v) => v === 1) && on.every((v, i) => !s.mute[i] === !!v))?.[0] ?? "";
function Song() {
  const s = useDesk(), phone = usePhone(), [take, setTake] = useState<ReturnType<typeof under> | null>(null), any = s.solo.some(Boolean), whole = desk.whole, name = clean(s.name);
  const all = async () => { const b = await desk.all().catch(() => null); if (b) saveFile(b, `${name} - ${w("all parts")}.zip`); };
  const now = async () => { desk.set({ busy: 0 }); await new Promise((ok) => setTimeout(ok, 30)); try { saveFile(desk.now(), `${name} - ${w("my mix")}.wav`); } finally { desk.set({ busy: null }); } };
  return (
    <>
      <div className="sp-top">
        <div className="sp-title"><h2>{s.name}</h2>{s.artist && <p>{s.artist}</p>}</div>
        <Status />
        {!phone && <button type="button" className="btn-line sp-to" disabled={!whole || s.busy !== null} data-tip={whole ? w("Each part becomes a track you can mix and add to") : w("Ready when the whole song is split")} onClick={() => void desk.studio()}>{w("Open in the studio")}</button>}
        <button type="button" className="btn sp-take" disabled={!whole || s.busy !== null} data-tip={whole ? undefined : w("Ready when the whole song is split")} aria-haspopup="menu" onClick={(e) => setTake(under(e.currentTarget))}><span>{s.busy !== null ? w("Making your files") : w("Download")}</span></button>
        {take && <Menu at={take} label={w("Download")} close={() => setTake(null)} acts={[{ name: w("All parts in one zip file"), run: () => void all() }, { name: w("What I hear now, as one WAV"), run: () => void now() }]} />}
      </div>
      <Seg className="sp-mixes" label={w("Quick mixes")} value={mixOf(s)} options={MIXES.map(([id, n]) => [id, w(n)] as const)} onPick={(id) => desk.pick(MIXES.find((m) => m[0] === id)![2])} />
      <div className="sp-parts">
        {PARTS.map(([id, n], i) => { const on = any ? s.solo[i] : !s.mute[i]; return (
          <section key={id} className="sp-part" data-off={!on || undefined} data-faint={s.faint[i] || undefined} style={{ "--h": HUES[i] } as CSSProperties} aria-label={w(n)}>
            <div className="sp-ctl">
              <Icon name={PICS[i]} />
              <h3>{w(n)}{s.faint[i] && <small>{w("Almost silent")}</small>}</h3>
              <button type="button" className="sp-m" aria-pressed={s.mute[i]} aria-label={w("Mute {name}", { name: w(n) })} data-tip={w("Mute")} data-keys={String(i + 1)} onClick={() => desk.toggle("mute", i)}>M</button>
              <button type="button" className="sp-s" aria-pressed={s.solo[i]} aria-label={w("Only {name}", { name: w(n) })} data-tip={w("Solo: hear only this")} data-keys={`Shift ${i + 1}`} onClick={() => desk.toggle("solo", i)}>S</button>
              <input type="range" min={0} max={1.5} step={0.01} value={s.level[i]} aria-label={w("Level of {name}", { name: w(n) })} aria-valuetext={pct(s.level[i])} data-tip={w("Level {n}. Press twice for 100%.", { n: pct(s.level[i]) })} style={{ "--p": s.level[i] / 1.5 } as CSSProperties} onChange={(e) => desk.setLevel(i, Math.abs(+e.target.value - 1) < 0.03 ? 1 : +e.target.value)} onDoubleClick={() => desk.setLevel(i, 1)} onPointerUp={(e) => e.currentTarget.blur()} />
              {!phone && <Btn icon="out" label={whole ? w("Download {name} as WAV", { name: w(n) }) : w("Ready when the whole song is split")} disabled={!whole} onClick={() => saveFile(desk.file(i), `${name} - ${w(n)}.wav`)} />}
            </div>
            <div className="sp-wave"><Wave i={i} on={on} /></div>
          </section>); })}
        <Head />
      </div>
      <footer className="sp-play">
        <div className="sp-go"><Btn icon="start" label={w("Back to the start")} keys="Home" onClick={() => desk.seek(0)} /><button type="button" className="sp-big" aria-label={s.playing ? w("Stop") : w("Play")} data-tip={s.playing ? w("Stop") : w("Play")} data-keys="Space" onClick={() => void desk.play()}><Icon name={s.playing ? "stop" : "play"} /></button><Loop /></div>
        <Place />
        <p className="sp-waits" role="status">{s.waits ? w("Splitting this part first, one moment") : ""}</p>
      </footer>
    </>
  );
}

/** One press sets where the loop starts, the next where it ends, and a third lets it go. */
function Loop() {
  const s = useDesk(), l = s.loop, half = l && !l.on;
  const press = () => { const at = desk.at; if (!l) desk.setLoop({ a: at, b: s.seconds, on: false }); else if (half) desk.setLoop(at - l.a > 0.5 ? { a: l.a, b: at, on: true } : null); else desk.setLoop(null); };
  useEffect(() => { const f = () => press(); addEventListener("split-loop", f); return () => removeEventListener("split-loop", f); });
  return <Btn icon="loop" className="sp-loopgo" keys="L" on={!!l} label={!l ? w("Loop: press where it starts") : half ? w("Now press where it ends") : w("Stop the loop")} words={!l ? w("Loop") : half ? w("Set the end") : `${mmss(l.a)} - ${mmss(l.b)}`} onClick={press} />;
}

function Help({ close }: { close: () => void }) {
  return (
    <Sheet title={w("How it works")} close={close}>
      <div className="sp-help">
        <p>{w("The splitter listens to the song in your browser and works out what each instrument played. Nothing is uploaded.")}</p>
        <h3>{w("What to expect")}</h3>
        <p>{w("Vocals, drums and bass come out cleanest. Guitar and piano are harder, so you may hear a little of one in the other. No splitter gets every song perfect.")}</p>
        <p>{w("With everything on, you hear exactly your file.")}</p>
        <h3>{w("How long it takes")}</h3>
        <p>{w("From well under a minute to about as long as the song, depending on your computer. You can listen and mute from the first seconds. Keep this page open until it's done.")}</p>
        <h3>{w("Keys")}</h3>
        <dl><div><dt>{w("Space")}</dt><dd>{w("Play or stop")}</dd></div><div><dt>1-6</dt><dd>{w("Mute a part")}</dd></div><div><dt>Shift 1-6</dt><dd>{w("Hear only that part")}</dd></div><div><dt>← →</dt><dd>{w("Five seconds back or on")}</dd></div><div><dt>L</dt><dd>{w("Loop: start, end, off")}</dd></div><div><dt>0</dt><dd>{w("Everything back on")}</dd></div></dl>
        <p className="sp-small">{w("Only split songs you're allowed to use.")} <a className="link" href="/split/licences.txt" target="_blank" rel="noreferrer">{w("Open source used here")}</a></p>
      </div>
    </Sheet>
  );
}

function useKeys() {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (typing() || e.ctrlKey || e.metaKey || e.altKey || desk.s.stage !== "open" || document.querySelector("dialog[open]")) return;
      const n = /^Digit([1-6])$/.exec(e.code), on = e.target instanceof Element && e.target.closest("button, a, [role]");
      if (n) { e.preventDefault(); if (!e.repeat) desk.toggle(e.shiftKey ? "solo" : "mute", +n[1] - 1); }
      else if (e.code === "Space") { if (on && e.target !== document.body && (e.target as Element).matches("a")) return; e.preventDefault(); if (!e.repeat) void desk.play(); }
      else if (e.code === "Digit0") desk.pick([1, 1, 1, 1, 1, 1]);
      else if (e.code === "Home" && !(e.target as Element).matches?.("input")) desk.seek(0);
      else if ((e.code === "ArrowLeft" || e.code === "ArrowRight") && !(e.target as Element).matches?.("input, [role='radio']")) { e.preventDefault(); desk.seek(desk.at + (e.code === "ArrowLeft" ? -5 : 5)); }
      else if (e.code === "KeyL" && !e.repeat) dispatchEvent(new Event("split-loop"));
    };
    // The space bar also presses the button it stands on when it comes up. Here it only plays.
    const up = (e: KeyboardEvent) => { if (e.code === "Space" && !typing() && desk.s.stage === "open" && !document.querySelector("dialog[open]") && !(e.target as Element).matches?.("a")) e.preventDefault(); };
    addEventListener("keydown", down); addEventListener("keyup", up); return () => { removeEventListener("keydown", down); removeEventListener("keyup", up); };
  }, []);
}
