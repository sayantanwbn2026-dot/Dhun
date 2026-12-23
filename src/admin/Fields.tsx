import { createContext, useContext, useId, useLayoutEffect, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import { CountryPick } from "@/components/ui/CountryPick";
import { COUNTRIES } from "@/lib/countries";
import { MAX, blank, type Field, type Fields } from "@/content/fields";
import { mediaUrl, sizeOf, smallOf, SMALL } from "@/content/Pic";
import { goodLink } from "@/content/rich";
import { sayPlain } from "@/content/say";
import { pathOf } from "@/content/store";
import type { CountriesDoc, Values } from "@/content/types";
import { addPicture, pageIds, pageOf, reason, say, st, useAdmin } from "./state";

/*
  Draws a form from a description (content/schema.ts). Adding a field there is
  all it takes for it to be checked on the server and to show up here.
*/
export const Picker = createContext<() => Promise<string | null>>(async () => null);
/** Whether words in this form can fill themselves in from the shop. */
export const Fills = createContext(true);

const VALUES: [string, string][] = [
  ["brand", "Shop name"], ["plan", "Plan picked, such as 12 months"], ["plan_word", "Plan picked, such as 12-month"], ["price", "Its price"], ["monthly", "Its price a month"],
  ["price_1", "Price of 1 month"], ["price_3", "Price of 3 months"], ["price_12", "Price of 12 months"], ["monthly_12", "12 months, price a month"],
  ["country", "Visitor's country"], ["home", "Spotify's price there"], ["saved", "Saving"], ["percent", "Saving in percent"], ["india", "Spotify's price in India"], ["india_usd", "The same in dollars"], ["checked", "Date prices were checked"],
  ["tier", "Spotify's name for the plan"], ["delivery", "How fast it arrives"], ["support", "Where buyers write to"], ["reply", "How fast you answer"], ["legal", "Business name"],
];
const EXTRA: Record<string, string> = { usd: "Price in dollars", when: "How long in", left: "Months left", all: "All the months", date: "The date", day: "Day number", days: "Number of days", n: "Month number", months: "Number of months", saving: "Amount saved" };
/** What the words will say once the curly brackets are filled in. */
const shows = (text: string) => sayPlain(text);

type P<T> = { f: Field; v: T; set: (v: T, tag?: string) => void; name: string };

export function Tip({ children, id }: { children?: ReactNode; id?: string }) { return children ? <p className="ad-tip" id={id}>{children}</p> : null; }

/* ---------- words ---------- */
export function Grow({ value, onChange, one, inner, onBlur, ...rest }: { value: string; onChange: (v: string) => void; one?: boolean; inner?: React.RefObject<HTMLTextAreaElement | null>; onBlur?: () => void; id?: string; maxLength?: number; placeholder?: string; "aria-describedby"?: string; "aria-label"?: string; "aria-invalid"?: boolean }) {
  const own = useRef<HTMLTextAreaElement>(null), ref = inner ?? own;
  useLayoutEffect(() => {
    const el = ref.current!, fit = () => { el.style.height = "0"; el.style.height = `${el.scrollHeight}px`; };
    fit();
    const seen = new ResizeObserver(() => { if (el.dataset.w !== String(el.clientWidth)) { el.dataset.w = String(el.clientWidth); fit(); } });
    seen.observe(el);
    return () => seen.disconnect();
  }, [value, ref]);
  return <textarea {...rest} ref={ref} rows={1} value={value} onBlur={onBlur} onChange={(e) => onChange(one ? e.target.value.replace(/\s*\n\s*/g, " ") : e.target.value)} onKeyDown={(e) => { if (one && e.key === "Enter") e.preventDefault(); }} />;
}

function Words({ f, v, set, name }: P<string | null>) {
  if (f.t !== "line" && f.t !== "area" && f.t !== "rich") return null;
  return <WordsBox f={f} v={v} set={set} name={name} />;
}
function WordsBox({ f, v, set, name }: { f: Field & { t: "line" | "area" | "rich" }; v: string | null; set: (v: string | null, tag?: string) => void; name: string }) {
  const id = useId(), ref = useRef<HTMLTextAreaElement>(null), fills = useContext(Fills), [open, setOpen] = useState(false), [asking, setAsking] = useState(false);
  const text = v ?? "", max = f.max ?? MAX[f.t], near = text.length > max * 0.8;
  const put = (s: string) => set(f.none && !s ? null : s, name);
  const wrap = (before: string, after = "", empty = "") => {
    const el = ref.current!, a = el.selectionStart, b = el.selectionEnd, mid = text.slice(a, b) || empty;
    put((text.slice(0, a) + before + mid + after + text.slice(b)).slice(0, max));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + before.length, a + before.length + mid.length); });
  };
  /** A mark that belongs at the start of a line, on every line picked. */
  const lead = (mark: string) => {
    const el = ref.current!, a = text.lastIndexOf("\n", el.selectionStart - 1) + 1, to = text.indexOf("\n", el.selectionEnd), b = to < 0 ? text.length : to, lines = text.slice(a, b).split("\n"), off = lines.every((l) => l.startsWith(mark));
    put((text.slice(0, a) + lines.map((l) => (off ? l.slice(mark.length) : mark + l.replace(/^(## |- |\d+\. )/, ""))).join("\n") + text.slice(b)).slice(0, max));
    requestAnimationFrame(() => el.focus());
  };
  const list = [...(f.fill ?? []).map((k): [string, string] => [k, EXTRA[k] ?? k]), ...VALUES];
  return (
    <div className="ad-f">
      <div className="co-field ad-words" data-open={open || undefined}>
        <label htmlFor={id}>{f.label}</label>
        <Grow id={id} inner={ref} value={text} one={f.t === "line"} maxLength={max} onChange={put} aria-describedby={f.tip ? `${id}t` : undefined} />
        {(f.t === "rich" || fills) && (
          <div className="ad-tools">
            {f.t === "rich" && <>
              <button type="button" onClick={() => wrap("**", "**", "bold words")} aria-label="Bold" title="Bold"><b>B</b></button>
              <button type="button" onClick={() => wrap("*", "*", "slanted words")} aria-label="Slanted" title="Slanted"><i>I</i></button>
              <button type="button" onClick={() => lead("## ")} title="Small heading">Heading</button>
              <button type="button" onClick={() => lead("- ")} title="List">List</button>
              <button type="button" onClick={() => setAsking((o) => !o)} aria-expanded={asking} title="Link">Link</button>
            </>}
            {fills && <button type="button" className="ad-fill" onClick={() => setOpen((o) => !o)} aria-expanded={open} title="Words that fill themselves in, such as a price">Insert a value</button>}
          </div>
        )}
      </div>
      {asking && <AskLink onDone={(to) => { setAsking(false); if (to) wrap("[", `](${to})`, "link words"); }} />}
      {open && (
        <div className="ad-values">
          <p>These stay right when a price or name changes.</p>
          <ul>{list.map(([k, label]) => { const now = shows(`{${k}}`); return <li key={k}><button type="button" onClick={() => { wrap(`{${k}}`); setOpen(false); }}><span>{label}</span>{!now.startsWith("{") && <span>{now}</span>}</button></li>; })}</ul>
        </div>
      )}
      {fills && /\{[a-z_0-9]+\}/.test(text) && shows(text) !== text && <p className="ad-tip"><span>Reads:</span> {shows(text).slice(0, 220)}</p>}
      <Tip id={`${id}t`}>{f.tip}</Tip>
      {near && <Tip>{max - text.length} characters left</Tip>}
    </div>
  );
}
function AskLink({ onDone }: { onDone: (to: string) => void }) {
  const [to, setTo] = useState("");
  return <div className="ad-values ad-ask"><LinkField label="Opens" v={to} set={setTo} /><div className="ad-row"><button type="button" className="btn" disabled={!to || !goodLink(to)} onClick={() => onDone(to)}>Add the link</button><button type="button" className="link" onClick={() => onDone("")}>Cancel</button></div></div>;
}

/* ---------- choices ---------- */
export function Choice<T>({ label, v, of, set, tip }: { label: string; v: T; of: [T, string][]; set: (v: T) => void; tip?: string }) {
  const id = useId();
  return <div className="ad-f"><div className="co-field ac-pick"><label id={id}>{label}</label><CountryPick what={label} labelledBy={id} list={of.map(([, name], i) => ({ code: String(i), name }))} value={String(Math.max(0, of.findIndex(([x]) => x === v)))} onChange={(i) => set(of[+i][0])} /></div><Tip>{tip}</Tip></div>;
}
function Pick({ f, v, set }: P<string | number | null>) {
  const id = useId();
  if (f.t !== "pick") return null;
  // Short choices are all in view. Longer ones open as a list.
  if (f.of.length > 5 || f.of.reduce((n, [, l]) => n + l.length + 4, 0) > 52) return <Choice label={f.label} tip={f.tip} v={v} of={f.of} set={set} />;
  return (
    <fieldset className="ad-f ad-pick" aria-describedby={f.tip ? `${id}t` : undefined}>
      <legend>{f.label}</legend>
      <div>{f.of.map(([x, label]) => <label key={String(x)}><input type="radio" name={id} checked={x === v} onChange={() => set(x)} /><span>{label}</span></label>)}</div>
      <Tip id={`${id}t`}>{f.tip}</Tip>
    </fieldset>
  );
}
export function Switch({ label, tip, v, set }: { label: string; tip?: string; v: boolean; set: (v: boolean) => void }) {
  const id = useId();
  return <div className="ad-f ad-switch"><label><span>{label}</span><input type="checkbox" role="switch" checked={v} onChange={(e) => set(e.target.checked)} aria-describedby={tip ? id : undefined} /></label><Tip id={id}>{tip}</Tip></div>;
}

/* ---------- numbers, colours ---------- */
function Num({ f, v, set, name }: P<number | null>) {
  const id = useId(), money = f.t === "money", [typed, setTyped] = useState<string | null>(null);
  if (f.t !== "number" && f.t !== "money") return null;
  const now = v === null ? "" : money ? (v / 100).toFixed(2) : String(v), min = money ? 0.01 : (f as { min: number }).min, max = money ? 99_999 : (f as { max: number }).max;
  const text = typed ?? now, n = Number(text.replace(",", ".")), empty = text.trim() === "", bad = typed !== null && (empty ? !f.none : !Number.isFinite(n) || n < min || n > max);
  const type = (t: string) => { setTyped(t); const x = Number(t.replace(",", ".")); if (t.trim() === "") { if (f.none) set(null, name); } else if (Number.isFinite(x) && x >= min && x <= max) set(money ? Math.round(x * 100) : x, name); };
  const unit = f.t === "money" ? f.currency : f.unit;
  return (
    <div className="ad-f">
      <div className="ad-num">
        <div className="co-field"><label htmlFor={id}>{f.label}</label><input id={id} inputMode="decimal" autoComplete="off" value={text} aria-invalid={bad || undefined} aria-describedby={`${id}t`} onChange={(e) => type(e.target.value)} onBlur={() => setTyped(null)} />{unit && <span>{unit}</span>}</div>
        {f.t === "number" && f.slide && <input type="range" className="ad-slide" aria-label={f.label} min={f.min} max={f.max} step={f.step} value={v ?? f.min} style={{ "--p": `${(((v ?? f.min) - f.min) / (f.max - f.min)) * 100}%` } as React.CSSProperties} onChange={(e) => set(+e.target.value, name)} />}
      </div>
      <p className="co-err ad-err" role="alert">{bad ? (empty ? "Enter a number." : `Use a number from ${min} to ${max}.`) : ""}</p>
      <Tip id={`${id}t`}>{f.tip}</Tip>
    </div>
  );
}
function Colour({ f, v, set, name }: P<string>) {
  const id = useId(), [typed, setTyped] = useState<string | null>(null);
  return (
    <div className="ad-f">
      <div className="ad-colour">
        <input type="color" aria-label={`${f.label}: pick a colour`} value={v} onChange={(e) => set(e.target.value, name)} />
        <label htmlFor={id}>{f.label}</label>
        <input id={id} value={typed ?? v} spellCheck={false} autoComplete="off" maxLength={7} onBlur={() => setTyped(null)} onChange={(e) => { const t = e.target.value.trim().toLowerCase(), c = t.startsWith("#") ? t : `#${t}`; setTyped(e.target.value); if (/^#[0-9a-f]{6}$/.test(c)) set(c, name); }} />
      </div>
      <Tip>{f.tip}</Tip>
    </div>
  );
}

/* ---------- pictures ---------- */
function PictureBox({ f, v, set }: P<string>) {
  const pick = useContext(Picker), [over, setOver] = useState(false), [busy, setBusy] = useState(false), size = sizeOf(v);
  const drop = async (e: DragEvent) => {
    const file = e.dataTransfer.files[0]; e.preventDefault(); setOver(false);
    if (!file || busy) return;
    setBusy(true); try { set(await addPicture(file)); } catch (x) { say(reason(x)); } setBusy(false);
  };
  return (
    <div className="ad-f">
      <div className="ad-pic" data-over={over || undefined} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)} onDrop={drop}>
        <button type="button" className="ad-thumb" aria-label={v ? `${f.label}: replace` : `${f.label}: choose`} onClick={async () => { const n = await pick(); if (n) set(n); }}>
          {v ? <img src={mediaUrl(size && size.w > SMALL ? smallOf(v) : v)} alt="" /> : <span>{busy ? "Adding…" : "Choose"}</span>}
        </button>
        <div>
          <p>{f.label}</p>
          <p className="ad-tip">{busy ? "Adding the picture…" : v && size ? `${size.w} by ${size.h}` : "None yet. Choose one or drop a file here."}</p>
          {v && <button type="button" className="link" onClick={() => set("")}>Remove</button>}
        </div>
      </div>
      <Tip>{f.tip}</Tip>
    </div>
  );
}

/* ---------- links ---------- */
const OTHER = "?";
/** Everywhere on the site a link can go, by name. */
export function places(): [string, string][] {
  const out: [string, string][] = [];
  for (const id of pageIds()) {
    const p = pageOf(id), path = pathOf(id.slice(5));
    out.push([path, p.name]);
    for (const b of p.blocks) if (b.look.anchor && b.on) out.push([`${path === "/" ? "/" : path}#${b.look.anchor}`, `${p.name}: ${b.look.anchor}`]);
  }
  return [...out, ["/checkout", "Checkout"], ["/sign-in", "Sign in"], ["/account", "The visitor's account"]];
}
function LinkField({ label, tip, v, set }: { label: string; tip?: string; v: string; set: (v: string) => void }) {
  useAdmin();
  const list = places(), known = v === "" || list.some(([to]) => to === v), [other, setOther] = useState(!known), [typed, setTyped] = useState(v), id = useId();
  const type = (t: string) => {
    setTyped(t);
    // People type "example.com" or an email address. Both are clear enough.
    const s = t.trim(), to = goodLink(s) ? s : /^[^\s@/]+@[^\s@/]+\.\w{2,}$/.test(s) ? `mailto:${s}` : /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(s) ? `https://${s}` : /^http:\/\/\S+$/.test(s) ? s.replace("http:", "https:") : /^\+?[\d ()-]{6,}$/.test(s) ? `tel:${s}` : "";
    if (to || !s) set(to);
  };
  const show = other || !known, bad = show && typed.trim() !== "" && v === "";
  return (
    <div className="ad-f ad-link">
      <Choice label={label} v={show ? OTHER : v} of={[["", "Nothing"], ...list, [OTHER, "Another address…"]]} set={(to) => { if (to === OTHER) { setOther(true); setTyped(""); set(""); } else { setOther(false); set(to); } }} />
      {show && <><div className="co-field"><label htmlFor={id}>Address</label><input id={id} value={typed} inputMode="url" autoComplete="off" spellCheck={false} placeholder="example.com or name@example.com" aria-invalid={bad || undefined} onChange={(e) => type(e.target.value)} /></div><p className="co-err ad-err" role="alert">{bad ? "Enter a web address, an email address or a phone number." : ""}</p></>}
      <Tip>{tip}</Tip>
    </div>
  );
}
export const slugOf = (t: string, max = 60) => t.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, max);
function Anchor({ f, v, set, name }: P<string>) {
  const id = useId();
  return <div className="ad-f"><div className="co-field ad-hash"><label htmlFor={id}>{f.label}</label><span aria-hidden="true">#</span><input id={id} value={v} spellCheck={false} autoComplete="off" onChange={(e) => set(slugOf(e.target.value, 41).replace(/^[^a-z]+/, ""), name)} onBlur={() => { if (v.endsWith("-")) set(v.replace(/-+$/, ""), name); }} /></div><Tip>{f.tip}</Tip></div>;
}

/* ---------- several of the same ---------- */
const COUNTRY = new Map(COUNTRIES.map((c) => [c.code, c.name]));
/** What a closed row is called. */
function rowName(f: Field & { t: "list" }, row: Values, i: number) {
  const h = row[f.head], kind = f.of[f.head]?.t;
  const t = kind === "country" ? COUNTRY.get(h) ?? h : kind === "page" ? (pageIds().includes(`page:${h}`) ? pageOf(`page:${h}`).name : "") : typeof h === "string" ? shows(h) : "";
  return t.trim() || `${f.one[0].toUpperCase()}${f.one.slice(1)} ${i + 1}`;
}
const move = <T,>(a: T[], from: number, to: number) => { const b = [...a]; b.splice(to, 0, ...b.splice(from, 1)); return b; };

function List({ f, v, set, name }: P<Values[]>) {
  const [open, setOpen] = useState<number | null>(null), box = useRef<HTMLUListElement>(null);
  if (f.t !== "list") return null;
  if (f.table) return <Table f={f} v={v} set={set} name={name} />;
  const focus = (i: number) => requestAnimationFrame(() => box.current?.querySelectorAll<HTMLElement>(":scope > li > .ad-row-top > button")[i]?.focus());
  const go = (i: number, to: number) => { if (to < 0 || to >= v.length) return; set(move(v, i, to)); if (open === i) setOpen(to); else if (open === to) setOpen(i); focus(to); };
  const keys = (e: KeyboardEvent, i: number) => { if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown") && !f.fixed) { e.preventDefault(); go(i, i + (e.key === "ArrowUp" ? -1 : 1)); } };
  return (
    <div className="ad-f ad-list">
      <p className="ad-label">{f.label}{!f.fixed && <span>{v.length}</span>}</p>
      <Tip>{f.tip}</Tip>
      {v.length > 0 && (
        <ul ref={box}>
          {v.map((row, i) => {
            const pic = typeof row.picture === "string" && row.picture ? row.picture : "", is = open === i;
            return (
              <li key={i} data-open={is || undefined}>
                <div className="ad-row-top"><button type="button" aria-expanded={is} onClick={() => setOpen(is ? null : i)} onKeyDown={(e) => keys(e, i)}>{pic && <img src={mediaUrl((sizeOf(pic)?.w ?? 0) > SMALL ? smallOf(pic) : pic)} alt="" />}<span>{rowName(f, row, i)}</span></button></div>
                {is && (
                  <div className="ad-row-in">
                    <Form fields={f.of} v={row} name={`${name}.${i}`} onChange={(r, tag) => set(v.map((x, j) => (j === i ? r : x)), tag)} />
                    {!f.fixed && (
                      <div className="ad-acts">
                        <button type="button" className="link" disabled={i === 0} onClick={() => go(i, i - 1)}>Move up</button>
                        <button type="button" className="link" disabled={i === v.length - 1} onClick={() => go(i, i + 1)}>Move down</button>
                        {v.length < f.max && <button type="button" className="link" onClick={() => { set([...v.slice(0, i + 1), structuredClone(row), ...v.slice(i + 1)]); setOpen(i + 1); }}>Copy</button>}
                        <button type="button" className="link" onClick={() => { set(v.filter((_, j) => j !== i)); setOpen(null); focus(Math.max(0, i - 1)); }}>Remove</button>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!f.fixed && (v.length < f.max ? <button type="button" className="ad-add" onClick={() => { set([...v, blank(f.of)]); setOpen(v.length); }}>Add a {f.one}</button> : <Tip>That is as many as fit here ({f.max}).</Tip>)}
    </div>
  );
}
/** Long lists of short values, with everything in view and a search box. */
function Table({ f, v, set, name }: { f: Field & { t: "list" }; v: Values[]; set: (v: Values[], tag?: string) => void; name: string }) {
  const [find, setFind] = useState(""), q = find.trim().toLowerCase(), cols = Object.entries(f.of), end = useRef<HTMLDivElement>(null);
  const money = moneys();
  const put = (i: number, k: string, x: unknown) => set(v.map((r, j) => (j === i ? { ...r, [k]: x } : r)), `${name}.${i}.${k}`);
  /** What the site can't use, so it skips the line (cleanDoc and setCountries): no name, half a code or one that is further up already, no number yet, a currency without a rate. */
  const wrong = (i: number, k: string, c: Field) => (c.t === "line" ? ((c.max ?? 99) < 5 ? v[i][k].length !== c.max || v.findIndex((r) => r[k] === v[i][k]) !== i : !v[i][k].trim()) : c.t === "number" ? v[i][k] <= c.min : c.t === "currency" && !money.includes(v[i][k]));
  const skipped = v.filter((_, i) => cols.some(([k, c]) => wrong(i, k, c))).length, wide = cols.some(([, c]) => c.t === "line" && (c.max ?? 99) > 5);
  return (
    <div className="ad-f ad-list">
      <p className="ad-label">{f.label}<span>{v.length}</span></p>
      <Tip>{f.tip}</Tip>
      <div className="co-field ad-find"><label htmlFor={`${name}q`}>Find a {f.one}</label><input id={`${name}q`} type="search" value={find} onChange={(e) => setFind(e.target.value)} /></div>
      <div className="ad-table" role="table" aria-label={f.label} style={{ "--cols": cols.map(([, c], n) => ((c.t === "line" && (c.max ?? 99) > 5) || (!wide && n === cols.length - 1) ? "minmax(0, 1fr)" : c.t === "line" ? "var(--w-code)" : c.t === "currency" ? "var(--w-cur)" : "var(--w-num)")).join(" ") } as React.CSSProperties}>
        <div role="row" className="ad-table-head">{cols.map(([k, c]) => <span key={k} role="columnheader">{c.label.replace(/^(Two|Three)-letter c/, "C")}</span>)}<span role="columnheader"><span className="sr-only">Remove</span></span></div>
        {v.map((r, i) => !q || Object.values(r).some((x) => String(x).toLowerCase().includes(q)) ? (
          <div role="row" key={i}>
            {cols.map(([k, c]) => <span role="cell" key={k} data-wrong={wrong(i, k, c) || undefined}>{c.t === "currency"
              ? <CountryPick what="Currencies" label={`${c.label}, row ${i + 1}`} list={[...new Set<string>([r[k], ...money])].map((m) => ({ code: m, name: m }))} value={r[k]} onChange={(m) => put(i, k, m)} />
              : c.t === "number" ? <Cell label={`${c.label}, row ${i + 1}`} v={r[k]} min={c.min} max={c.max} set={(n) => put(i, k, n)} />
              : <input aria-label={`${c.label}, row ${i + 1}`} aria-invalid={wrong(i, k, c) || undefined} value={r[k]} maxLength={c.t === "line" ? c.max : undefined} onChange={(e) => put(i, k, c.t === "line" && (c.max ?? 99) < 5 ? e.target.value.toUpperCase().replace(/[^A-Z]/g, "") : e.target.value)} />}</span>)}
            <span role="cell"><button type="button" aria-label={`Remove ${r[f.head] || `row ${i + 1}`}`} title="Remove" onClick={() => set(v.filter((_, j) => j !== i))}><Cross /></button></span>
          </div>
        ) : null)}
        <div ref={end} />
      </div>
      <p className="co-err" role="status">{skipped > 0 && `${skipped === 1 ? "One line isn't" : `${skipped} lines aren't`} finished, so the site leaves ${skipped === 1 ? "it" : "them"} out. Each needs a full code of its own${wide ? ", a name, a price, and a currency from the list below" : " and a value"}.`}</p>
      {v.length < f.max && <button type="button" className="ad-add" onClick={() => { setFind(""); set([...v, blank(f.of)]); requestAnimationFrame(() => (end.current?.previousElementSibling?.querySelector("input") as HTMLElement | null)?.focus()); }}>Add a {f.one}</button>}
    </div>
  );
}
function Cell({ label, v, min, max, set }: { label: string; v: number; min: number; max: number; set: (v: number) => void }) {
  // The lowest number is what a new line starts with, so it counts as not filled in.
  const [t, setT] = useState<string | null>(null), n = Number((t ?? "").replace(",", ".")), bad = t === null ? v <= min : !(n > min && n <= max);
  return <input aria-label={label} inputMode="decimal" aria-invalid={bad || undefined} value={t ?? (v > min ? String(v) : "")} onBlur={() => setT(null)} onChange={(e) => { setT(e.target.value); const x = Number(e.target.value.replace(",", ".")); if (x >= min && x <= max) set(x); }} />;
}
export const Cross = () => <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M1.5 1.5l9 9m0-9l-9 9" stroke="currentColor" strokeWidth="1.5" /></svg>;

/* ---------- the form ---------- */
const countries = () => st.now.countries as CountriesDoc;
const rows = () => [...countries().rows].filter((r) => r.code).sort((a, b) => a.name.localeCompare(b.name));
const moneys = () => ["USD", ...countries().rates.map((r) => r.currency)].sort();
export function Form({ fields, v, onChange, name = "" }: { fields: Fields; v: Values; onChange: (v: Values, tag?: string) => void; name?: string }) {
  return (
    <div className="ad-form">
      {Object.entries(fields).map(([k, f]) => {
        if (f.t === "kept" || (f.when && v[f.when[0]] !== f.when[1])) return null;
        const p = { f, v: v[k], name: `${name}.${k}`, set: (x: unknown, tag?: string) => onChange({ ...v, [k]: x }, tag) };
        switch (f.t) {
          case "line": case "area": case "rich": return <Words key={k} {...p} />;
          case "pick": return <Pick key={k} {...p} />;
          case "switch": return <Switch key={k} label={f.label} tip={f.tip} v={p.v} set={p.set} />;
          case "number": case "money": return <Num key={k} {...p} />;
          case "colour": return <Colour key={k} {...p} />;
          case "picture": return <PictureBox key={k} {...p} />;
          case "link": return <LinkField key={k} label={f.label} tip={f.tip} v={p.v} set={p.set} />;
          case "anchor": return <Anchor key={k} {...p} />;
          case "country": return <Choice key={k} label={f.label} tip={f.tip} v={p.v} of={rows().map((r) => [r.code, r.name])} set={p.set} />;
          case "currency": return <Choice key={k} label={f.label} tip={f.tip} v={p.v} of={moneys().map((c) => [c, c])} set={p.set} />;
          case "page": return <Choice key={k} label={f.label} tip={f.tip} v={p.v} of={[["", "Pick a page"], ...pageIds().map((id): [string, string] => [id.slice(5), pageOf(id).name])]} set={p.set} />;
          case "list": return <List key={k} {...p} />;
          case "group": return <fieldset key={k} className="ad-group"><legend>{f.label}</legend><Tip>{f.tip}</Tip><Form fields={f.of} v={p.v} name={p.name} onChange={(x, tag) => p.set(x, tag)} /></fieldset>;
        }
      })}
    </div>
  );
}
