import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from "react";
import { useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { clockCountry, countryOf, findCountries, phoneOf, phoneOk } from "@/lib/countries";
import { setMe, type MeView } from "@/lib/me";
import { send } from "@/shop/api";
import { k, w } from "@/content/say";
import { Field } from "./SignIn";
import { Badge } from "./Split";

/*
  THE FIRST TIME
  One question on the screen, one thing to do about it. Each question has its own place in the
  browser's history, so the back button of a phone goes one question back and keeps every answer.
*/
const ASK = [
  { id: "name", icon: "person", title: k("What's your name?"), why: k("As you'd like it on your orders."), label: k("Full name") },
  { id: "country", icon: "globe", title: k("Where do you live?"), why: k("Type a few letters, or pick it from the list."), label: k("Country") },
  { id: "city", icon: "pin", title: k("Which town or city?"), why: k("The place name is enough. No street."), label: k("Town or city") },
  { id: "phone", icon: "phone", title: k("Your phone number?"), why: k("Only used if an order needs a call or a message."), label: k("Phone number") },
] as const;
type Id = (typeof ASK)[number]["id"];
const LAST = ASK.length - 1;

export function Start({ me, onSaved }: { me: MeView; onSaved: (m: MeView) => void }) {
  const { at = 0 } = useSearch({ from: "/welcome" }), navigate = useNavigate(), router = useRouter();
  const [is, setIs] = useState<Record<Id, string>>(() => ({ name: me.name ?? me.suggested, country: me.country ?? "", city: me.city ?? "", phone: me.phone ?? "" }));
  const [bad, setBad] = useState(""), [busy, setBusy] = useState(false), way = useRef({ at, back: false }), title = useRef<HTMLHeadingElement>(null), form = useRef<HTMLFormElement>(null);
  const q = ASK[at], dial = countryOf(is.country)?.dial ?? "";
  if (way.current.at !== at) way.current = { at, back: at < way.current.at };
  const put = (id: Id, v: string) => { setIs((x) => ({ ...x, [id]: v })); setBad(""); };

  useEffect(() => { if (!me.country) { const c = clockCountry(); if (c) setIs((x) => (x.country ? x : { ...x, country: c })); } }, [me.country]);
  // Coming to a question puts you in its field. On a touch screen the country list stays free of the keyboard.
  useEffect(() => {
    setBad("");
    const field = form.current?.querySelector<HTMLInputElement>("input:not([type=hidden])");
    if (field && !(q.id === "country" && matchMedia("(pointer: coarse)").matches)) field.focus({ preventScroll: true }); else title.current?.focus({ preventScroll: true });
    scrollTo(0, 0);
  }, [at, q.id]);

  const go = (n: number) => void navigate({ to: "/welcome", search: (s) => ({ ...s, at: n || undefined }) });
  const wrong = (id: Id, v: string) => id === "name" ? (v.length < 2 ? w("Enter your name.") : "") : id === "country" ? (countryOf(v) ? "" : w("Choose your country."))
    : id === "city" ? (v ? "" : w("Enter your town or city.")) : !v ? w("Enter your phone number.") : phoneOk(phoneOf(v, dial)) ? "" : w("That number is too short or too long. Check it.");
  const next = async (now: Partial<Record<Id, string>> = {}) => {
    if (busy) return;
    const all = { ...is, ...now }; for (const x of ASK) all[x.id] = all[x.id].replace(/\s+/g, " ").trim();
    const no = wrong(q.id, all[q.id]); setIs(all);
    if (no) { setBad(no); form.current?.querySelector<HTMLInputElement>("input:not([type=hidden])")?.focus(); return; }
    if (at < LAST) { go(at + 1); return; }
    const gap = ASK.findIndex((x) => wrong(x.id, all[x.id])); if (gap >= 0) { go(gap); return; }
    setBusy(true);
    const r = await send<{ me?: MeView; fields?: string[] }>("/api/me", { ...all, phone: phoneOf(all.phone, dial) }).catch(() => null);
    if (r?.status === 200 && r.body.me) {
      const done = r.body.me;
      // Leaves the questions out of the history, so going back from the next page doesn't lead through them.
      if (at) { await new Promise<void>((ok) => { const off = router.history.subscribe(() => { off(); ok(); }); setTimeout(() => { off(); ok(); }, 400); router.history.go(-at); }); }
      setMe({ me: done, status: "in" }); onSaved(done); return;
    }
    if (r?.status === 401) { location.href = "/sign-in?problem=expired"; return; }
    setBusy(false);
    const field = r?.status === 400 ? ASK.findIndex((x) => r.body.fields?.includes(x.id)) : -1;
    if (field >= 0 && field !== at) { go(field); return; }
    setBad(r?.status === 429 ? w("That's a lot of changes. Try again in a few minutes.") : r?.status === 400 ? w("Something here isn't right. Check it.") : w("We couldn't save this. Nothing is lost. Try again."));
  };

  return (
    <div className="wl">
      <ol className="wl-way" aria-label={w("Question {n} of {all}", { n: String(at + 1), all: String(ASK.length) })}>{ASK.map((x, i) => <li key={x.id} data-done={i < at || undefined} aria-current={i === at ? "step" : undefined}><span className="sr-only">{w(x.label)}</span></li>)}</ol>
      <form ref={form} className="si-fields wl-ask" data-back={way.current.back || undefined} key={q.id} noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); void next(); }}>
        <Badge icon={q.icon} />
        <h1 className="title" ref={title} tabIndex={-1}>{w(q.title)}</h1>
        <p className="si-sub quiet">{w(q.why)}</p>
        {q.id === "country" ? <Countries value={is.country} error={bad} onType={(c) => put("country", c)} onPick={(c) => { put("country", c); void next({ country: c }); }} />
          : <div className={q.id === "phone" ? "wl-phone" : undefined} style={{ "--n": dial.length } as CSSProperties}>
            {q.id === "phone" && dial && !is.phone.trim().startsWith("+") && <span className="wl-dial" aria-hidden="true">{dial}</span>}
            <Field name={q.id} label={q.id === "phone" && dial ? w("Phone number in {country}", { country: countryOf(is.country)!.name }) : w(q.label)} error={bad} value={is[q.id]} onChange={(e) => put(q.id, e.target.value)} readOnly={busy}
              {...(q.id === "phone" ? { type: "tel", inputMode: "tel" as const, autoComplete: "tel", maxLength: 24 } : { autoComplete: q.id === "name" ? "name" : "address-level2", maxLength: 80, autoCapitalize: "words", spellCheck: false })} />
          </div>}
        <button className="co-go si-go" aria-disabled={busy}>{busy ? w("One moment") : at === LAST ? w("Finish") : w("Continue")}</button>
        <p className="wl-back">{at > 0 && <button type="button" className="link" onClick={() => router.history.back()}>{w("Back")}</button>}</p>
      </form>
    </div>
  );
}

/** Every country, narrowed as you type. The list is part of the page, so nothing covers anything. One press on a row answers the question. */
function Countries({ value, error, onType, onPick }: { value: string; error: string; onType: (code: string) => void; onPick: (code: string) => void }) {
  const id = useId(), [text, setText] = useState<string | null>(null), list = useRef<HTMLUListElement>(null);
  const rows = findCountries(text ?? ""), chosen = countryOf(value), [on, setOn] = useState(0);
  // Until something is typed the chosen country is the one in view.
  useEffect(() => { const i = text === null && value ? Math.max(0, rows.findIndex((c) => c.code === value)) : 0; setOn(i); see(i, true); }, [value, text]); // eslint-disable-line react-hooks/exhaustive-deps
  const see = (i: number, middle = false) => {
    const el = list.current, row = el?.children[i] as HTMLElement | undefined; if (!el || !row) return;
    if (middle) el.scrollTop = Math.max(0, i - Math.floor((Math.round(el.clientHeight / row.offsetHeight) - 1) / 2)) * row.offsetHeight; // whole rows
    else if (row.offsetTop < el.scrollTop) el.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > el.scrollTop + el.clientHeight) el.scrollTop = row.offsetTop + row.offsetHeight - el.clientHeight;
  };
  const key = (e: KeyboardEvent) => {
    const by = ({ ArrowDown: 1, ArrowUp: -1, PageDown: 4, PageUp: -4 } as Record<string, number>)[e.key];
    if (by && rows.length) { e.preventDefault(); const i = Math.max(0, Math.min(rows.length - 1, on + by)); setOn(i); see(i); }
    else if (e.key === "Enter" && rows[on] && (text !== null || value || on)) { e.preventDefault(); onPick(rows[on].code); }
  };
  return (
    <div className="wl-pick">
      <Field name="country" label={w("Country")} error={error} value={text ?? chosen?.name ?? ""} autoComplete="off" autoCapitalize="words" spellCheck={false} maxLength={60} role="combobox" aria-expanded="true" aria-controls={`${id}l`} aria-autocomplete="list" aria-activedescendant={rows[on] ? `${id}${rows[on].code}` : undefined}
        onFocus={(e) => e.target.select()} onChange={(e) => { const t = e.target.value, left = findCountries(t); setText(t); onType(t.trim() && (left.length === 1 || left[0]?.name.toLowerCase() === t.trim().toLowerCase()) ? left[0].code : ""); }} onKeyDown={key} />
      <ul ref={list} id={`${id}l`} role="listbox" aria-label={w("Countries")} className="wl-list" data-lenis-prevent="" onMouseDown={(e) => e.preventDefault()}>
        {rows.map((c, i) => <li key={c.code} id={`${id}${c.code}`} role="option" aria-selected={c.code === value} data-on={i === on || undefined} onPointerMove={(e) => { if (e.pointerType === "mouse" && i !== on) setOn(i); }} onClick={() => onPick(c.code)}>{c.name}</li>)}
        {!rows.length && <li role="presentation" className="wl-none">{w("No country with that name.")}</li>}
      </ul>
    </div>
  );
}
