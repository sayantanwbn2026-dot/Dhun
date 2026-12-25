import { useCallback, useEffect, useState, type ReactNode } from "react";
import { SHOP, type PlanId } from "@/config";
import { dash, reason } from "@/admin/state";
import type { Range } from "@/server/dash.server";

export type Go = (at: string, sec?: string) => void;
/** Asks the server, keeps the last answer on screen while the next one is on its way, and can look again by itself. */
export function useAsk<T>(body: object, every = 0) {
  const key = JSON.stringify(body), [got, setGot] = useState<{ key: string; data: T } | null>(null), [bad, setBad] = useState(""), [turn, setTurn] = useState(0);
  useEffect(() => {
    let gone = false, timer = 0;
    const look = async () => {
      if (!document.hidden || !timer) try { const data = await dash<T>(JSON.parse(key)); if (!gone) { setGot({ key, data }); setBad(""); } } catch (e) { if (!gone) setBad(reason(e)); }
      if (!gone && every) timer = window.setTimeout(() => void look(), every);
    };
    void look();
    return () => { gone = true; clearTimeout(timer); };
  }, [key, every, turn]);
  return { data: got?.data ?? null, stale: !!got && got.key !== key, bad, again: useCallback(() => setTurn((n) => n + 1), []) };
}
/** A short wait after the last key, so a name isn't looked up letter by letter. */
export function useSettled(v: string) {
  const [s, setS] = useState(v);
  useEffect(() => { const t = setTimeout(() => setS(v), v ? 250 : 0); return () => clearTimeout(t); }, [v]);
  return s;
}
export function Wait({ ask, children }: { ask: { data: unknown; bad: string; again: () => void }; children?: ReactNode }) {
  return ask.bad ? <p className="co-err" role="alert">{ask.bad} <button type="button" className="link" onClick={ask.again}>Try again</button></p> : ask.data ? null : <p className="ad-none" role="status">{children ?? "Loading"}</p>;
}
export const Practice = ({ children }: { children: ReactNode }) => <p className="ad-note da-note">{children}</p>;

/* ---------- which days ---------- */
export const RANGES: [Range, string][] = [["today", "Today"], ["yesterday", "Yesterday"], ["7", "7 days"], ["30", "30 days"], ["90", "90 days"], ["year", "12 months"]];
/** What the numbers are held against: the stretch just before, up to the same moment. */
export const BEFORE: Record<Range, string> = { today: "yesterday by now", yesterday: "the day before", 7: "the 7 days before", 30: "the 30 days before", 90: "the 90 days before", year: "the 12 months before" };
export const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC";
export function Tabs<T extends string | number>({ label, of, v, set }: { label: string; of: [T, string, number?][]; v: T; set: (v: T) => void }) {
  return <div className="ad-tabs" role="group" aria-label={label}>{of.map(([k, name, n]) => <button key={k} type="button" aria-pressed={v === k} onClick={() => set(k)}>{name}{!!n && <span> {n}</span>}</button>)}</div>;
}

/* ---------- words and numbers ---------- */
export const day = (d: string | Date) => new Date(d).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" });
export const moment = (d: string | Date) => new Date(d).toLocaleString("en", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
export const share = (n: number, of: number) => (of ? `${(Math.min(1, n / of) * 100).toLocaleString("en", { maximumFractionDigits: n / of < 0.1 ? 1 : 0 })}%` : "0%");
export { STATUS } from "./words";
export const PLAN_LIST = (): [PlanId | null, string][] => [[null, "Every plan"], ...SHOP.plans.map((p): [PlanId, string] => [p.id, p.label])];

/* ---------- files ---------- */
export function save(name: string, type: string, text: string) {
  const a = document.createElement("a"), url = URL.createObjectURL(new Blob([text], { type }));
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
/** A cell that starts like a sum would be worked out by Excel, so it is made plain text first. Phone numbers are checked when they are saved. */
export const cell = (v: unknown) => { const s = String(v ?? ""); return `"${(/^[=+\-@\t\r]/.test(s) && !/^\+\d{7,15}$/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
export const sheet = (name: string, rows: unknown[][]) => save(`${SHOP.brand.toLowerCase()}-${name}.csv`, "text/csv;charset=utf-8", `\ufeff${rows.map((r) => r.map(cell).join(",")).join("\r\n")}`);

/** Thin bars under each other, the longest first. The number is always written beside its bar. */
export function Bars({ rows, none }: { rows: { key: string; name: string; n: number; text: string; more?: string }[]; none: string }) {
  const most = Math.max(1, ...rows.map((r) => r.n));
  if (!rows.length) return <p className="ad-tip">{none}</p>;
  return <ul className="da-bars">{rows.map((r) => <li key={r.key}><p><span>{r.name}</span><b>{r.text}</b>{r.more && <small>{r.more}</small>}</p><i style={{ width: `${(r.n / most) * 100}%` }} data-none={!r.n || undefined} /></li>)}</ul>;
}
