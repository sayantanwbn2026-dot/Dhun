import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { REGIONS } from "@/lib/pricing";
import { w } from "@/content/say";

/** Read each time, because the owner can add a country. */
const priced = () => [...REGIONS].sort((a, b) => a.name.localeCompare(b.name));
const ROW = 44;

/**
 * The country list. Focus stays on the button the whole time, and the list
 * answers to the same keys as a system one: arrows, Home, End, letters, Enter, Escape.
 */
export function CountryPick({ value, onChange, label, labelledBy, className = "", list: given, what = w("Countries") }: {
  /** In the order to show. Left out, it is the countries with a price. */
  list?: readonly { code: string; name: string }[];
  value: string; onChange: (code: string) => void; className?: string;
  /** What the list holds, read aloud. */
  what?: string;
  /** Give one of the two: words, or the id of a label already on the page. */
  label?: string; labelledBy?: string;
}) {
  const id = useId(), LIST = given ?? priced();
  const clamp = (i: number) => Math.max(0, Math.min(LIST.length - 1, i));
  const box = useRef<HTMLSpanElement>(null), button = useRef<HTMLButtonElement>(null), list = useRef<HTMLSpanElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const chosen = clamp(LIST.findIndex((r) => r.code === value));
  const [open, setOpen] = useState(false);
  const [on, setOn] = useState(chosen);

  const show = (at = chosen) => { setOn(at); setOpen(true); };
  const pick = (i: number) => { setOpen(false); if (LIST[i].code !== value) onChange(LIST[i].code); };

  // Opens to whichever side has room, and never past the edge of its section or the screen.
  useLayoutEffect(() => {
    const el = list.current;
    if (!open || !el) return;
    const place = () => {
      el.style.translate = "";
      const b = box.current!.getBoundingClientRect(), s = box.current!.closest("section")?.getBoundingClientRect();
      const bar = document.querySelector(".now")?.getBoundingClientRect().height ?? 0;
      const below = Math.min(innerHeight - bar, s?.bottom ?? Infinity) - b.bottom - 16, above = b.top - Math.max(0, s?.top ?? 0) - 16;
      const up = below < 240 && above > below;
      el.dataset.up = up ? "" : "no";
      el.style.maxHeight = `${Math.max(3, Math.min(8, Math.floor((up ? above : below) / ROW))) * ROW + 2}px`; // whole rows, plus the border
      const over = el.getBoundingClientRect().right - (document.documentElement.clientWidth - 16);
      if (over > 0) el.style.translate = `${-over}px 0`;
    };
    place();
    el.scrollTop = el.querySelector<HTMLElement>("[aria-selected=true]")!.offsetTop - el.clientHeight / 2 + ROW / 2;
    addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current!.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const go = (i: number) => {
    setOn(i);
    const el = list.current, row = el?.children[i] as HTMLElement | undefined;
    if (!el || !row) return;
    if (row.offsetTop < el.scrollTop) el.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > el.scrollTop + el.clientHeight) el.scrollTop = row.offsetTop + row.offsetHeight - el.clientHeight;
  };

  const key = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey) return;
    const step = ({ ArrowDown: 1, ArrowUp: -1, PageDown: 7, PageUp: -7, Home: -999, End: 999 } as Record<string, number>)[e.key];
    const t = typed.current, spelling = t.text !== "" && e.timeStamp - t.at < 700;
    if (step) { e.preventDefault(); if (open) go(clamp(on + step)); else if (Math.abs(step) === 1) show(); }
    else if (e.key === "Enter" || (e.key === " " && !spelling)) { e.preventDefault(); if (open) pick(on); else show(); }
    else if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
    else if (e.key === "Tab") setOpen(false);
    else if (e.key.length === 1 && !e.altKey) {
      e.preventDefault();
      t.text = (spelling ? t.text : "") + e.key.toLowerCase(); t.at = e.timeStamp;
      // The same letter again moves to the next country that starts with it.
      const same = [...t.text].every((c) => c === t.text[0]), find = same ? t.text[0] : t.text, from = (open ? on : chosen) + (same ? 1 : 0);
      const hit = LIST.map((_, i) => (from + i) % LIST.length).find((i) => LIST[i].name.toLowerCase().startsWith(find));
      if (hit !== undefined) { if (open) go(hit); else show(hit); }
    }
  };

  return (
    <span ref={box} className={`pick ${className}`} data-open={open || undefined}>
      <button ref={button} type="button" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}l`}
        aria-activedescendant={open ? `${id}${on}` : undefined} aria-label={label ? `${label}: ${LIST[chosen].name}` : undefined} aria-labelledby={labelledBy ? `${labelledBy} ${id}v` : undefined}
        onClick={() => { button.current!.focus({ preventScroll: true }); if (open) setOpen(false); else show(); }} onKeyDown={key} onBlur={() => setOpen(false)}>
        <span id={`${id}v`}>{LIST[chosen].name}</span>
      </button>
      {/* Pressing a row must not take focus from the button. */}
      <span ref={list} id={`${id}l`} role="listbox" aria-label={what} className="pick-list" hidden={!open} data-lenis-prevent="" onMouseDown={(e) => e.preventDefault()}>
        {open && LIST.map((r, i) => (
          <span key={r.code} id={`${id}${i}`} role="option" aria-selected={i === chosen} data-on={i === on || undefined}
            onPointerMove={(e) => { if (e.pointerType === "mouse" && i !== on) setOn(i); }} onClick={() => pick(i)}>{r.name}</span>
        ))}
      </span>
    </span>
  );
}
