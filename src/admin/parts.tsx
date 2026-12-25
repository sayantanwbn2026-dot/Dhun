import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Cross } from "./Fields";
import { reason } from "./state";

/* What the editor and the dashboard are both made of. */

export function Head({ title, back, to = "Sections", children }: { title: string; back?: () => void; /** Where Back leads. */ to?: string; children?: ReactNode }) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus({ preventScroll: true }); }, [title]);
  return <header className="ad-head">{back && <button type="button" className="ad-back" onClick={back}><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M8 1.5L3.5 6 8 10.5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>{to}</button>}<h1 ref={h} tabIndex={-1}>{title}</h1>{children}</header>;
}

export function Box({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const d = box.current!; if (!d.open) d.showModal(); }, []);
  return (
    <dialog ref={box} className="ad-box" data-wide={wide || undefined} aria-labelledby={id} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) box.current!.close(); }}>
      <div className="ad-box-in">
        <header><h2 id={id}>{title}</h2><button type="button" className="ad-x" aria-label="Close" onClick={() => box.current!.close()}><Cross /></button></header>
        {children}
      </div>
    </dialog>
  );
}

export function Sure({ title, text, action, no = "Keep it", onYes, onClose }: { title: string; text: string; action: string; no?: string; onYes: () => Promise<unknown>; onClose: () => void }) {
  const [busy, setBusy] = useState(false), [bad, setBad] = useState("");
  return (
    <Box title={title} onClose={onClose}>
      <p>{text}</p><p className="co-err" role="alert">{bad}</p>
      <div className="ad-end"><button type="button" className="btn btn-line" onClick={onClose}>{no}</button><button type="button" className="btn" disabled={busy} onClick={async () => { setBusy(true); try { await onYes(); onClose(); } catch (e) { setBad(reason(e)); setBusy(false); } }}>{action}</button></div>
    </Box>
  );
}

const FEW = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
export function ago(at: string) {
  const s = (Date.parse(at) - Date.now()) / 1000;
  if (s > -60) return "just now";
  for (const [unit, n] of [["minute", 60], ["hour", 3600], ["day", 86400]] as const) if (-s < n * (unit === "day" ? 30 : unit === "hour" ? 24 : 60)) return FEW.format(Math.round(s / n), unit);
  return new Date(at).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" });
}
