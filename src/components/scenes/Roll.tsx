import { useImperativeHandle, useMemo, useRef, type Ref } from "react";

const DIGITS = "0123456789".split("");
export type Rolls = { set: (value: number) => void };

/** The price in the currency's own way of writing it, whole or with cents, never mixed. */
export const inCurrency = (currency: string, whole: boolean) => new Intl.NumberFormat("en", { style: "currency", currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });

/**
 * A price on wheels, like the counter on a tape deck. Each wheel turns with the
 * one to its right, and a wheel that isn't needed any more folds away. Give it
 * the largest price it has to show; set() moves it without drawing the page.
 */
export function Roll({ ref, from, currency, whole, className = "" }: { ref: Ref<Rolls>; from: number; currency: string; whole: boolean; className?: string }) {
  const box = useRef<HTMLSpanElement>(null), unit = whole ? 1 : 100;
  const parts = useMemo(() => {
    const list = inCurrency(currency, whole).formatToParts(from).flatMap((p) => (p.type === "integer" || p.type === "fraction" ? p.value.split("").map((ch) => ({ kind: "digit", ch })) : [{ kind: p.type, ch: p.value.replace("US", "") }]));
    let place = list.filter((x) => x.kind === "digit").length;
    return list.map((x) => (x.kind === "digit" ? { ...x, place: --place } : { ...x, place }));
  }, [from, currency, whole]);
  useImperativeHandle(ref, () => ({
    set(value) {
      const el = box.current;
      if (!el) return;
      const cents = value * unit;
      // A wheel moves only while every wheel to its right goes past nine.
      const at = (place: number): number => { const low = place ? Math.max(0, at(place - 1) - 9) : cents % 1; return (Math.floor(cents / 10 ** place) % 10) + low; };
      const first = whole ? 0 : 2, left = (place: number) => (place <= first ? 1 : Math.min(1, Math.max(0, (cents - 9 * 10 ** (place - 1)) / 10 ** (place - 1))));
      for (const mark of el.querySelectorAll<HTMLElement>("[data-after]")) mark.style.width = `${left(Number(mark.dataset.after)) / 2}ch`;
      for (const col of el.querySelectorAll<HTMLElement>("[data-place]")) {
        const place = Number(col.dataset.place), seen = left(place);
        col.style.width = `${seen}ch`;
        // Nothing is written in front of a price, so its first wheel turns from one to an empty space.
        col.toggleAttribute("data-lead", place > first && cents < 10 ** (place + 1));
        (col.firstElementChild as HTMLElement).style.transform = `translateY(${-at(place)}em)`;
      }
    },
  }), [unit, whole, parts]);
  return (
    <span ref={box} className={`roll ${className}`} aria-hidden="true">
      {parts.map((p, i) => p.kind === "digit" ? (
        <span key={i} className="roll-col" data-place={p.place}><span className="roll-strip" style={{ transform: `translateY(-${p.ch}em)` }}>{[...DIGITS, "0"].map((d, n) => <b key={n}>{d}</b>)}</span></span>
      ) : p.kind === "group" ? <span key={i} className="roll-dot" data-after={p.place}>{p.ch}</span>
        : <span key={i} className={p.kind === "decimal" ? "roll-dot" : "roll-sign"}>{p.ch === "\u00a0" ? " " : p.ch}</span>)}
    </span>
  );
}
