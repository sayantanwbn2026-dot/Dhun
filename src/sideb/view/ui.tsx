import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ButtonHTMLAttributes, type CSSProperties, type PointerEvent as Press, type ReactNode } from "react";
import { barOf, clamp, isTake, noteName, type Layer, type Note, type Part } from "../model";
import { studio } from "../studio";
import { soundOf } from "../files";
import { toneOf } from "../sound/tones";
import { sargam } from "../raga";
import { w } from "@/content/say";

/* Small shared pieces: colours, icons, buttons, the moving line, and one way to drag. */
export const HUES = ["#f2fb56", "#fca272", "#b9b4cc", "#9b7bff", "#f79b34", "#fcfcfc"];
export const hue = (l: Pick<Layer, "hue">) => ({ "--h": HUES[l.hue] }) as CSSProperties;

export const PHONE = "(max-width: 767px), (max-height: 540px)";
const watch = (f: () => void) => { const m = matchMedia(PHONE); m.addEventListener("change", f); return () => m.removeEventListener("change", f); };
export const usePhone = () => useSyncExternalStore(watch, () => matchMedia(PHONE).matches, () => false);

const PATHS = {
  start: "M5 4v12M16 4.5 7.5 10l8.5 5.5z", play: "M6 3.5 17 10 6 16.5z", stop: "M5 5h10v10H5z", rec: "M10 4.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11z",
  loop: "M4 9V7.5A2.5 2.5 0 0 1 6.5 5H15m-3-3 3 3-3 3M16 11v1.5a2.5 2.5 0 0 1-2.5 2.5H5m3 3-3-3 3-3", click: "M7 3.5h6l3 13H4zM10 13l5-8", undo: "M7 4 3.5 7.5 7 11M4 7.5h7.5a4 4 0 0 1 0 8H8", redo: "m13 4 3.5 3.5L13 11m3-3.5H8.5a4 4 0 0 0 0 8H12",
  add: "M10 4v12M4 10h12", less: "M4 10h12", copy: "M7.5 7.5h8.5v8.5H7.5zM12.5 7V4H4v8.5h3", bin: "M4 6h12M8 6V4h4v2M5.5 6l.8 10h7.4l.8-10", close: "m5 5 10 10M15 5 5 15", down: "m5 8 5 5 5-5", back: "m12 5-5 5 5 5",
  loud: "M4 16v-4M8 16V7M12 16v-6M16 16V4", chord: "M4 5h12M4 10h12M4 15h12", keyed: "M8 14.5V4.5L15.5 3v10M8 14.5a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0zM15.5 13a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0z", tidy: "M4.5 3.5v6.5a5.5 5.5 0 0 0 11 0V3.5H12V10a2 2 0 0 1-4 0V3.5zM4.5 6.5H8M12 6.5h3.5", split: "M10 3v14M7 7l-4 3 4 3M13 7l4 3-4 3", out: "M10 3v9m-3.5-3.5L10 12l3.5-3.5M4 16h12", up: "m5 12 5-5 5 5",
  mixer: "M5 3v7m0 4v3M10 3v2m0 4v8M15 3v8m0 4v2M3 10h4v4H3zM8 5h4v4H8zM13 11h4v4h-4z", more: "M3 9h2v2H3zM9 9h2v2H9zM15 9h2v2h-2z", draw: "m4 16 .8-3.6L13 4.200l2.800 2.800-8.200 8.200zM11 6.200 13.800 9", pick: "M3.500 7V3.500H7M13 3.500h3.500V7M16.500 13v3.500H13M7 16.500H3.500V13M9 3.500h2M9 16.500h2M3.500 9v2M16.500 9v2",
  cut: "M6 8.200a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400zM6 16.200a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400zM7.800 7.300 16.500 14M7.800 12.700 16.500 6", rub: "M8.500 16H16M3.500 11.500l7-7 5.500 5.500-6 6H8zM7 8l5.500 5.500", tools: "m4 16 7.500-7.500M13.500 3v3M13.500 9v3M9 7.500h3M15 7.500h3M6 3.500v2M5 4.500h2", power: "M10 3v7M6 5.500a6 6 0 1 0 8 0",
  link: "M8 12l4-4M9 6.500l1.500-1.500a3.200 3.200 0 0 1 4.500 4.500L13.500 11M11 13.500 9.500 15A3.200 3.200 0 0 1 5 10.500L6.500 9", flag: "M5 17V3.500h10.500L13 7l2.500 3.500H5", hush: "M3.500 8v4H7l4 3.500v-11L7 8zM14 8l4 4M18 8l-4 4", plain: "M4.500 4v4.500H9M5 8.500A6 6 0 1 1 4.500 12", ghost: "M4 16V9a6 6 0 0 1 12 0v7l-2-1.500L12 16l-2-1.500L8 16l-2-1.500zM8 8.500v1M12 8.500v1",
  lib: "M3.500 4h13v12h-13zM8 4v12M10.500 7.500h3.500M10.500 10.500h3.500", waves: "M3 7.500c2.300-3.500 4.700-3.500 7 0s4.700 3.500 7 0M3 13c2.300-3.500 4.700-3.500 7 0s4.700 3.500 7 0", strings: "M4.500 3v14M8.200 3v14M11.800 3v14M15.500 3v14M3 10.500h14", keys: "M3.500 4.500h13v11h-13zM7.800 10v5.500M12.200 10v5.500M6.800 4.500V10h2V4.500M11.200 4.500V10h2V4.500",
  drums: "M3.500 7a6.500 2.500 0 1 0 13 0 6.500 2.500 0 1 0-13 0zM3.500 7v6.500c0 1.400 2.900 2.500 6.500 2.500s6.500-1.100 6.500-2.500V7", bass: "M3 10q3.500-10 7 0t7 0", synth: "M3 13.500 7.500 6v7.500L12 6v7.500L16.500 6v7.500", wind: "M3 8h8.500a2 2 0 1 0-2-2M3 11h11.500a2 2 0 1 1-2 2M3 14h5", song: "M3.500 8.500v3M6.700 5.500v9M10 3.500v13M13.300 6.500v7M16.500 8.500v3",
  mic: "M10 3a2.500 2.500 0 0 1 2.500 2.500v4a2.500 2.500 0 0 1-5 0v-4A2.500 2.500 0 0 1 10 3zM5 9.500a5 5 0 0 0 10 0M10 14.500V17M7.500 17h5",
  dial: "M10 3.500a6.500 6.500 0 1 0 0 13a6.500 6.500 0 1 0 0-13M10 3.500v5.500",
  cycle: "M4.500 10a5.500 5.500 0 0 1 9.700-3.500M14.500 3.500v3.200h-3.200M15.500 10a5.500 5.500 0 0 1-9.700 3.500M5.500 16.500v-3.200h3.200",
  layers: "M3.500 4h9v3h-9zM6.500 8.500h10v3h-10zM3.500 13h7v3h-7z",
  tick: "m4 10.500 4 4L16 5.500", point: "M5.500 3.500l9 7-4.200.700L8 15.500z", window: "M4.500 5.500h11v9h-11zM4.500 8.500h11", dock: "M3.500 4h13v12h-13zM3.500 11.500h13", side: "M3.500 4h13v12h-13zM8 4v12", snap: "M5 4v6a5 5 0 0 0 10 0V4M5 7.500h3M12 7.500h3M8 4v6a2 2 0 0 0 4 0V4", energy: "M3 15l4-3 3-6 3 4 4-7", check: "M4 10.500l4 4 8-9", tour: "M10 3.500 16.500 7v6L10 16.500 3.500 13V7zM10 10v6M10 10 3.900 7.200M10 10l6.100-2.800",
  help: "M7.300 7.500a2.700 2.700 0 1 1 3.900 2.400c-.8.400-1.200 1-1.200 2M10 15v.300", save: "M4 4h9.500L16 6.500V16H4zM7 4v3.500h5V4M7 16v-4.500h6V16", search: "M9 4a5 5 0 1 1 0 10A5 5 0 0 1 9 4zM12.800 12.800 17 17", magic: "M10 3v4M10 13v4M3 10h4M13 10h4M5.500 5.500 7.300 7.300M12.700 12.700l1.800 1.800M14.500 5.500l-1.800 1.800M7.300 12.700l-1.800 1.800", song_plan: "M3 5h5.500v3H3zM7.500 8.500H13v3H7.500zM11.500 12H17v3h-5.500z", tap: "M10 3.500V12M6.500 8.500 10 12l3.500-3.500M5 16h10", files: "M3.500 5.500H8l1.500 2h7v8h-13z", fx: "M3 14c2.500 0 2.500-9 4.800-9s2.200 9 4.500 9 2-4.500 4.700-4.500", take: "M10 5.500a4.500 4.500 0 1 1 0 9 4.500 4.500 0 0 1 0-9zM10 2.500v1M10 16.500v1",
};
/** The picture beside a layer says what kind of thing it is. */
export const iconOf = (l: Pick<Layer, "kind" | "sound" | "song">): IconName => (l.kind === "drums" ? "drums" : l.kind === "song" ? (isTake(l) ? "mic" : "song") : ({ Bass: "bass", Strings: "strings", Synths: "synth", "Winds and voices": "wind" } as Record<string, IconName>)[toneOf(l.sound).group] ?? "keys");
export type IconName = keyof typeof PATHS;
export const Icon = ({ name }: { name: IconName }) => <svg className="ic" data-solid={/^(play|stop|rec|start|more)$/.test(name) || undefined} viewBox="0 0 20 20" aria-hidden="true"><path d={PATHS[name]} /></svg>;

type B = { icon: IconName; label: string; /** Show the words next to the picture. */ words?: ReactNode; on?: boolean; /** The key that does the same. */ keys?: string } & ButtonHTMLAttributes<HTMLButtonElement>;
export const Btn = ({ icon, label, words, on, keys, className = "", ...rest }: B) =>
  <button type="button" className={`tb ${className}`} data-tip={words === label ? undefined : label} data-keys={keys} aria-label={label} aria-pressed={on} {...rest}><Icon name={icon} />{words && <span>{words}</span>}</button>;

/** A few choices side by side, one of them on. */
export function Seg<T extends string | number>({ label, value, options, onPick, className = "" }: { label: string; value: T; options: readonly (readonly [value: T, name: string, icon?: IconName])[]; onPick: (v: T) => void; className?: string }) {
  const move = (e: React.KeyboardEvent) => { const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const i = (options.findIndex((o) => o[0] === value) + d + options.length) % options.length; onPick(options[i][0]); (e.currentTarget.children[i] as HTMLElement).focus(); };
  return <div className={`seg ${className}`} role="radiogroup" aria-label={label} onKeyDown={move}>{options.map(([v, name, icon]) => <button key={v} type="button" role="radio" aria-checked={v === value} aria-label={name} tabIndex={v === value ? 0 : -1} onClick={() => onPick(v)}>{icon && <Icon name={icon} />}<span>{name}</span></button>)}</div>;
}

/* ---------- what a control is called ---------- */
/** Rest on anything and its name appears beside it, with the key that does the same. One for the whole page, in the page's own style. */
export function Tips() {
  const box = useRef<HTMLDivElement>(null), [tip, setTip] = useState<{ text: string; keys?: string; at: DOMRect } | null>(null);
  useEffect(() => {
    let timer = 0, now: Element | null = null, last = 0;
    const hide = () => { clearTimeout(timer); if (now) last = performance.now(); now = null; setTip(null); };
    const show = (el: HTMLElement, wait: number) => { if (el === now) return; clearTimeout(timer); now = el; const go = () => { if (!el.isConnected) return; const text = el.dataset.tip!; setTip({ text, keys: el.dataset.keys, at: el.getBoundingClientRect() }); }; if (wait) { setTip(null); timer = window.setTimeout(go, wait); } else go(); };
    const over = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; const el = (e.target as Element).closest?.<HTMLElement>("[data-tip]"); if (!el || !el.closest(".st") || e.buttons) { if (now) hide(); return; } show(el, performance.now() - last < 250 || tipped.current ? 1 : 480); };
    const focus = (e: FocusEvent) => { const el = e.target as HTMLElement; if (el.matches?.("[data-tip]:focus-visible")) show(el, 1); else hide(); };
    addEventListener("pointerover", over); addEventListener("pointerdown", hide, true); addEventListener("keydown", hide, true); addEventListener("scroll", hide, true); addEventListener("focusin", focus);
    return () => { clearTimeout(timer); removeEventListener("pointerover", over); removeEventListener("pointerdown", hide, true); removeEventListener("keydown", hide, true); removeEventListener("scroll", hide, true); removeEventListener("focusin", focus); };
  }, []);
  const tipped = useRef(false); tipped.current = !!tip;
  useLayoutEffect(() => {
    const el = box.current; if (!el || !tip) return; const { at } = tip; el.showPopover?.(); const up = at.bottom + el.offsetHeight + 10 > innerHeight;
    el.style.left = `${clamp(at.left + at.width / 2 - el.offsetWidth / 2, 6, innerWidth - el.offsetWidth - 6)}px`; el.style.top = `${up ? at.top - el.offsetHeight - 6 : at.bottom + 6}px`;
  }, [tip]);
  return tip && <div ref={box} popover="manual" className="tip" aria-hidden="true">{tip.text}{tip.keys && <kbd>{tip.keys}</kbd>}</div>;
}

/* ---------- lists and menus, in the site's own style ---------- */
type Spot = { left: number; right: number; top: number; bottom: number; width: number };
/** Next to what opened it, on the side with room, and never past the edge of the screen. */
function place(el: HTMLElement, r: Spot) {
  el.style.maxHeight = ""; el.style.minWidth = `${r.width}px`;
  const high = el.scrollHeight + 2, below = innerHeight - r.bottom - 10, above = r.top - 10, up = below < Math.min(high, 260) && above > below, h = Math.min(high, el.matches(".pop-menu") ? 600 : 420, up ? above : below);
  el.style.maxHeight = `${h}px`; el.style.left = `${clamp(r.left, 8, Math.max(8, innerWidth - el.offsetWidth - 8))}px`; el.style.top = `${up ? r.top - h - 2 : r.bottom + 2}px`;
}
export type Option<T> = readonly [value: T, name: string, group?: string];
/** Focus stays on the button. The list answers to the same keys as a system one. */
export function Pick<T extends string | number>({ label, value, options, onPick, className = "", text }: { label: string; value: T; options: readonly Option<T>[]; onPick: (v: T) => void; className?: string; /** What to show in place of the name that is picked. */ text?: string }) {
  const id = useId(), box = useRef<HTMLSpanElement>(null), list = useRef<HTMLSpanElement>(null), [on, setOn] = useState(-1), typed = useRef({ text: "", at: 0 });
  const now = options.findIndex((o) => o[0] === value), open = on >= 0, close = () => setOn(-1), take = (i: number) => { close(); if (options[i][0] !== value) onPick(options[i][0]); };
  useLayoutEffect(() => {
    const el = list.current; if (!open || !el) return;
    el.showPopover?.(); place(el, box.current!.getBoundingClientRect()); el.querySelector("[data-on]")?.scrollIntoView({ block: "center" });
    const away = (e: Event) => { if (!(e.target instanceof Node && (box.current?.contains(e.target) || el.contains(e.target)))) setOn(-1); };
    addEventListener("pointerdown", away, true); addEventListener("scroll", away, true); addEventListener("resize", away);
    return () => { removeEventListener("pointerdown", away, true); removeEventListener("scroll", away, true); removeEventListener("resize", away); };
  }, [open]);
  const go = (i: number) => { i = clamp(i, 0, options.length - 1); setOn(i); requestAnimationFrame(() => list.current?.querySelector("[data-on]")?.scrollIntoView({ block: "nearest" })); };
  const key = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const d = ({ ArrowDown: 1, ArrowUp: -1, PageDown: 7, PageUp: -7, Home: -999, End: 999 } as Record<string, number>)[e.key], t = typed.current;
    if (d) { e.preventDefault(); e.stopPropagation(); go((open ? on : Math.max(0, now)) + (open ? d : 0)); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); if (open) take(on); else go(Math.max(0, now)); }
    else if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === "Tab") close();
    else if (open && e.key.length === 1) { e.preventDefault(); e.stopPropagation(); t.text = (e.timeStamp - t.at < 700 ? t.text : "") + e.key.toLowerCase(); t.at = e.timeStamp; const i = options.findIndex((o) => o[1].toLowerCase().startsWith(t.text)); if (i >= 0) go(i); }
  };
  return (
    <span ref={box} className={`sel ${className}`} data-open={open || undefined}>
      <span id={`${id}l`}>{label}</span>
      <button type="button" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}o`} aria-labelledby={`${id}l ${id}v`} aria-activedescendant={open ? `${id}${on}` : undefined} onClick={() => (open ? close() : go(Math.max(0, now)))} onKeyDown={key} onBlur={close}><span id={`${id}v`}>{text ?? options[now]?.[1] ?? ""}</span><Icon name="down" /></button>
      {open && <span ref={list} id={`${id}o`} popover="manual" role="listbox" aria-labelledby={`${id}l`} className="pop" data-lenis-prevent="" onMouseDown={(e) => e.preventDefault()}>
        {options.map(([v, name, group], i) => [group && group !== options[i - 1]?.[2] && <small key={`g${group}`} role="presentation">{group}</small>,
          <span key={v} id={`${id}${i}`} role="option" aria-selected={i === now} data-on={i === on || undefined} onPointerMove={(e) => { if (e.pointerType === "mouse" && i !== on) setOn(i); }} onClick={() => take(i)}>{name}</span>])}
      </span>}
    </span>
  );
}
export type Act = { name: string; run: () => void; /** The keys that do the same. */ keys?: string; note?: string; off?: boolean; /** It is on now, or it isn't. */ on?: boolean; /** A line above it. */ apart?: boolean };
/** A short list of things to do, opened by a button or by a right click. */
export function Menu({ at, acts, label, close, beside }: { at: Spot; acts: Act[]; label: string; close: () => void; /** The menu on its left or right, when it is one of a row. */ beside?: (d: 1 | -1) => void }) {
  const ticks = acts.some((a) => a.on !== undefined);
  const box = useRef<HTMLDivElement>(null), back = useRef<Element | null>(null), end = useRef(close); end.current = close;
  useLayoutEffect(() => {
    const el = box.current!; back.current = document.activeElement; el.showPopover?.(); place(el, at); el.querySelector<HTMLElement>("button:not(:disabled)")?.focus({ preventScroll: true });
    const away = (e: Event) => { if (!(e.target instanceof Node && el.contains(e.target)) && !(beside && e.target instanceof Element && e.target.closest(".mb"))) end.current(); };
    addEventListener("pointerdown", away, true); addEventListener("resize", away); return () => { removeEventListener("pointerdown", away, true); removeEventListener("resize", away); if (back.current instanceof HTMLElement && back.current.isConnected) back.current.focus({ preventScroll: true }); };
  }, []);
  const key = (e: React.KeyboardEvent) => {
    e.stopPropagation(); if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); close(); return; }
    const b = { ArrowRight: 1, ArrowLeft: -1 }[e.key] as 1 | -1 | undefined; if (b && beside) { e.preventDefault(); beside(b); return; }
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const all = [...box.current!.querySelectorAll<HTMLElement>("button:not(:disabled)")]; all[(all.indexOf(document.activeElement as HTMLElement) + d + all.length) % all.length]?.focus();
  };
  return (
    <div ref={box} popover="manual" role="menu" aria-label={label} className="pop pop-menu" data-ticks={ticks || undefined} data-lenis-prevent="" onKeyDown={key} onContextMenu={(e) => e.preventDefault()}>
      {acts.map((a) => <button key={a.name} type="button" role={a.on === undefined ? "menuitem" : "menuitemcheckbox"} aria-checked={a.on} disabled={a.off} data-apart={a.apart || undefined} onClick={() => { close(); a.run(); }}><span>{a.name}{a.note && <small>{a.note}</small>}</span>{a.keys && <kbd>{a.keys}</kbd>}</button>)}
    </div>
  );
}
/** Where a menu opened by hand should stand. */
export const under = (el: Element): Spot => { const { left, right, top, bottom } = el.getBoundingClientRect(); return { left, right, top, bottom, width: 0 }; };
export const point = (e: { clientX: number; clientY: number }): Spot => ({ left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY, width: 0 });
/** What the Control key is called on this machine. */
export const CMD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl ";

/* ---------- questions that open over everything ---------- */
export function Sheet({ title, close, children, wide }: { title: string; close: () => void; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = box.current!; if (!d.open) d.showModal(); }, []);
  return (
    <dialog ref={box} className="sh" data-wide={wide || undefined} aria-label={title} data-lenis-prevent="" onClose={(e) => { if (e.target === e.currentTarget) close(); }} onCancel={(e) => { if (e.target === e.currentTarget) close(); }} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="sh-in"><div className="sh-top"><h2>{title}</h2><Btn icon="close" label={w("Close")} onClick={close} /></div>{children}</div>
    </dialog>
  );
}
export const SOUND_FILES = "audio/*,video/mp4,video/quicktime,video/webm,.mp3,.wav,.m4a,.aac,.flac,.ogg,.opus,.mp4,.mov", MIDI_FILES = "audio/midi,.mid,.midi", PIECE_FILES = ".sideb";
export function FileButton({ words, pick, className = "btn", accept = SOUND_FILES }: { words: ReactNode; pick: (f: File) => void; className?: string; accept?: string }) {
  return <label className={className}><span>{words}</span><input className="sr-only" type="file" accept={accept} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) pick(f); }} /></label>;
}
export const Check = ({ on, set, label, note }: { on: boolean; set: (v: boolean) => void; label: string; note?: string }) =>
  <button type="button" className="snd-row" role="switch" aria-checked={on} onClick={() => set(!on)}><span>{label}{note && <small>{note}</small>}</span><i aria-hidden="true" /></button>;

/* ---------- things that turn and slide ---------- */
export const pct = (v: number) => `${Math.round(v * 100)}%`;
type Turn = { label: string; value: number; text: string; /** Where a double press goes back to. */ rest?: number; onChange: (v: number, tag: string) => void };
/** Every change runs from 0 to 1. A full turn is a drag of 200 pixels, and Shift makes it finer. */
function useTurn({ value, rest, onChange }: Pick_<Turn, "value" | "rest" | "onChange">, long: () => number, step = 0.01) {
  const now = useRef(value); now.current = value;
  return {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button) return; const el = e.currentTarget, id = e.pointerId, tag = gesture(), full = long(); let v = now.current, y = e.clientY, x = e.clientX;
      e.preventDefault(); el.focus({ preventScroll: true }); try { el.setPointerCapture(id); } catch { /* it has gone */ }
      const go = (m: PointerEvent) => { if (m.pointerId !== id) return; const d = (y - m.clientY + (full === 200 ? (m.clientX - x) * 0.5 : 0)) / full; y = m.clientY; x = m.clientX; v = clamp(v + d * (m.shiftKey ? 0.2 : 1), -0.05, 1.05); const to = Math.round(clamp(v, 0, 1) * 1000) / 1000; if (to !== now.current) onChange(to, tag); };
      const stop = (m: PointerEvent) => { if (m.pointerId !== id) return; el.removeEventListener("pointermove", go); el.removeEventListener("pointerup", stop); el.removeEventListener("pointercancel", stop); };
      el.addEventListener("pointermove", go); el.addEventListener("pointerup", stop); el.addEventListener("pointercancel", stop);
    },
    onDoubleClick: () => { if (rest !== undefined) onChange(rest, ""); },
    onKeyDown: (e: React.KeyboardEvent) => { const d = ({ ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step, PageUp: 0.1, PageDown: -0.1, Home: -1, End: 1 } as Record<string, number>)[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); onChange(Math.round(clamp(now.current + d, 0, 1) * 1000) / 1000, "keys"); },
  };
}
type Pick_<T, K extends keyof T> = { [P in K]: T[P] };
const ARC = "M8.690 31.310A16 16 0 1 1 31.310 31.310";
export function Knob({ label, value, text, rest, onChange, mid, lined, mini }: Turn & { /** Only the dial. Its name and value show when someone rests on it. */ mini?: boolean; /** Rests in the middle, so it fills from there. */ mid?: boolean; /** A line moves it while the piece plays. */ lined?: boolean }) {
  const turn = useTurn({ value, rest, onChange }, () => 200), a = mid ? Math.min(0.5, value) : 0, b = mid ? Math.max(0.5, value) : value;
  return (
    <div className="kn" data-mini={mini || undefined} data-lined={lined || undefined} data-tip={mini ? `${label}: ${text}` : lined ? w("A line under Automation moves this") : undefined}><span>{label}</span>
      <span className="kn-dial" role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} aria-valuetext={text} {...turn}>
        <svg viewBox="0 0 40 40" aria-hidden="true"><path d={ARC} pathLength={100} /><path d={ARC} pathLength={100} strokeDasharray={`${(b - a) * 100} 300`} strokeDashoffset={-a * 100} /><path d="M20 12V5.500" transform={`rotate(${value * 270 - 135} 20 20)`} /></svg>
      </span><output>{text}</output></div>
  );
}
/** The tall slider of a mixer. */
export function Fader({ label, value, text, rest, onChange }: Turn) {
  const box = useRef<HTMLSpanElement>(null), turn = useTurn({ value, rest, onChange }, () => Math.max(60, (box.current?.clientHeight ?? 120) - 14));
  return <span ref={box} className="fd" role="slider" tabIndex={0} aria-orientation="vertical" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} aria-valuetext={text} style={{ "--p": value } as CSSProperties} {...turn}><i /></span>;
}
export function Slider({ label, value, min = 0, max = 1, step = 0.01, text, rest, onChange }: { label: string; value: number; min?: number; max?: number; step?: number; text: string; /** A double press goes back here. */ rest?: number; onChange: (v: number) => void }) {
  const from = min < 0 ? (0 - min) / (max - min) : 0, to = (value - min) / (max - min);
  return (
    <label className="sl"><span>{label}</span><output>{text}</output>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} style={{ "--a": Math.min(from, to), "--b": Math.max(from, to), "--p": to } as CSSProperties} onChange={(e) => onChange(+e.target.value)} onDoubleClick={() => { if (rest !== undefined) onChange(rest); }} />
    </label>
  );
}

/* ---------- the moving line ---------- */
const frames = new Set<(tick: number) => void>();
let raf = 0;
const turn = () => { raf = requestAnimationFrame(turn); const t = studio.player.tick(); frames.forEach((f) => f(t)); };
/** Runs before every picture while something is on screen that moves with the music. */
export function useFrame(f: (tick: number) => void) {
  const now = useRef(f); now.current = f;
  useEffect(() => {
    const g = (t: number) => now.current(t);
    frames.add(g); if (frames.size === 1) raf = requestAnimationFrame(turn);
    return () => { frames.delete(g); if (!frames.size) cancelAnimationFrame(raf); };
  }, []);
}

/** What a note is called: C, D, E, or Sa, Re, Ga. */
export const named = (p: number) => (studio.s.sargam ? sargam(p, studio.s.piece.root) : noteName(p));

/* ---------- dragging ---------- */
/** How wide the names are that stay put while the bars scroll. */
export const sideOf = (box: HTMLElement) => box.querySelector<HTMLElement>("[data-side]")?.offsetWidth ?? 0;
let gestures = 0;
/** One name for every change in one drag, so they are undone together. */
export const gesture = () => `drag${++gestures}`;
/** Follows a finger or a mouse in the space of a scrolling box, and rolls the box along at its edges. */
export function follow(e: Press, box: HTMLElement, move: (x: number, y: number) => void, end?: (moved: boolean) => void) {
  const el = e.currentTarget as HTMLElement, id = e.pointerId, x0 = e.clientX, y0 = e.clientY, left = sideOf(box);
  let x = x0, y = y0, moved = false, timer = 0;
  try { el.setPointerCapture(id); } catch { /* it has gone */ }
  const tell = () => { const r = box.getBoundingClientRect(); move(x - r.left + box.scrollLeft, y - r.top + box.scrollTop); };
  const roll = () => { const r = box.getBoundingClientRect(), dx = x > r.right - 28 ? 12 : x < r.left + left + 12 ? -12 : 0; if (dx && moved) { const was = box.scrollLeft; box.scrollLeft += dx; if (box.scrollLeft !== was) tell(); } };
  const go = (m: PointerEvent) => { if (m.pointerId !== id) return; x = m.clientX; y = m.clientY; if (!moved && Math.hypot(x - x0, y - y0) < 4) return; if (!moved) { moved = true; timer = window.setInterval(roll, 30); } tell(); };
  const stop = (m: PointerEvent) => { if (m.pointerId !== id) return; clearInterval(timer); removeEventListener("pointermove", go, true); removeEventListener("pointerup", stop, true); removeEventListener("pointercancel", stop, true); end?.(moved); };
  // On the window: a clip that changes tracks is drawn anew, and the hand must not lose it.
  addEventListener("pointermove", go, true); addEventListener("pointerup", stop, true); addEventListener("pointercancel", stop, true);
}

/* ---------- what a block sounds like, at a glance ---------- */
export function shapeOf(notes: Note[], loop: number, len: number, drums: boolean) {
  if (!notes.length) return "";
  const ps = notes.map((n) => n.p), low = Math.min(...ps), high = Math.max(...ps), rows = drums ? Math.max(10, high + 1) : Math.max(8, high - low + 1), mid = drums ? 0 : low - (rows - (high - low + 1)) / 2, h = 100 / rows;
  let d = "";
  for (let k = 0; k * loop < len; k++) for (const n of notes) { const t = k * loop + n.t; if (t >= len) continue; const w = Math.min(drums ? 15 : Math.max(10, n.d - 4), len - t), y = (drums ? n.p : rows - 1 - (n.p - mid)) * h; d += `M${t} ${y.toFixed(1)}h${w}v${(h * (drums ? 0.72 : 0.86)).toFixed(1)}h${-w}z`; }
  return d;
}
export const Shape = ({ notes, loop, len = loop, drums }: { notes: Note[]; loop: number; len?: number; drums: boolean }) =>
  <svg className="shape" viewBox={`0 0 ${len} 100`} preserveAspectRatio="none" aria-hidden="true"><path d={shapeOf(notes, loop, len, drums)} /></svg>;
/** A stretch of sound, drawn from what will be played. */
export function drawSound(c: HTMLCanvasElement, b: AudioBuffer, from: number, seconds: number, gain: number, color: string, clear = true) {
  const dpr = Math.min(2, devicePixelRatio), w = Math.min(4000, Math.round(c.clientWidth * dpr)), h = Math.round(c.clientHeight * dpr); if (!w || !h) return;
  if (clear) { c.width = w; c.height = h; }
  const x = c.getContext("2d")!, a = b.getChannelData(0), i0 = from * b.sampleRate, span = (seconds * b.sampleRate) / w; x.fillStyle = color;
  for (let i = 0; i < w; i += 2) { let p = 0; const to = i0 + (i + 2) * span, hop = Math.max(1, Math.floor((2 * span) / 40)); for (let j = Math.max(0, Math.floor(i0 + i * span)); j < to; j += hop) { const v = Math.abs(a[j] ?? 0); if (v > p) p = v; } const y = Math.max(dpr, Math.min(1, p * gain) * h); x.fillRect(i, (h - y) / 2, 1.4, y); }
}
/** The song under a block. */
export function drawWave(c: HTMLCanvasElement, l: Layer, from: number, seconds: number, color: string) {
  const s = l.song && soundOf(l.song, studio.s.piece.bpm);
  if (s) drawSound(c, s.buffer, from / s.speed, seconds / s.speed, s.gain * 0.9, color); else { c.width = 1; c.height = 1; }
}
export const secondsOf = (l: Layer, ticks: number) => { const { bpm } = studio.s.piece; return (ticks / 96) * (60 / bpm) * (l.song?.fit && l.song.bpm ? bpm / l.song.bpm : 1); };
export const barAt = (x: Pick<Part, "at">) => Math.floor(x.at / barOf(studio.s.piece)) + 1;

/** Typing in a box is not playing the keyboard. */
export const typing = () => { const a = document.activeElement; return (a instanceof HTMLInputElement && a.type !== "range") || a instanceof HTMLTextAreaElement; };
export function saveFile(blob: Blob, name: string) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
