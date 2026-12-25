import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { SHOP } from "@/config";
import { w } from "@/content/say";
import { emailProblem, tidy } from "@/shop/email";
import { again, leaveEmail, say, useChat, watch, type Line } from "./store";

const clock = (at: string) => new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(at));
export const dayOf = (at: string, today: string, before: string) => {
  const d = new Date(at), ago = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
  return ago === 0 ? today : ago === 1 ? before : new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) }).format(d);
};
const LINK = /(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])/;
/** Addresses the shop writes can be pressed. What a visitor writes stays plain text, so nobody can lure the shop anywhere. */
const Words = ({ text }: { text: string }) => <>{text.split(LINK).map((t, i) => (i % 2 ? <a key={i} className="link" href={t} target="_blank" rel="noreferrer nofollow ugc">{t}</a> : t))}</>;

/** Messages in order, with the day above each new day. `mine` is who sits on the right. */
export function Lines({ list, mine, names, today, before }: { list: Line[]; mine: "us" | "them"; names: [mine: string, other: string]; today: string; before: string }) {
  const end = useRef<HTMLDivElement>(null), newest = list.at(-1)?.id, first = useRef(true);
  useLayoutEffect(() => {
    const box = end.current?.parentElement;
    // Someone reading further up stays where they are, unless they have just written.
    if (box && (first.current || box.scrollHeight - box.scrollTop - box.clientHeight < 220 || list.at(-1)?.us === (mine === "us"))) box.scrollTop = box.scrollHeight;
    first.current = false;
  }, [newest]);
  let day = "";
  return (
    <div className="ch-lines" role="log" aria-live="polite" tabIndex={0} aria-label={names[1]} data-lenis-prevent="">
      <ol>{list.map((m, i) => {
        const d = dayOf(m.at, today, before), head = d !== day, own = m.us === (mine === "us"), next = list[i + 1], close = next && next.us === m.us && Date.parse(next.at) - Date.parse(m.at) < 300_000;
        day = d;
        return <li key={m.id} data-own={own || undefined} data-close={close || undefined}>{head && <p className="ch-day">{d}</p>}<div className="ch-say"><span className="sr-only">{names[own ? 0 : 1]}: </span>{m.us ? <Words text={m.text} /> : m.text}</div>{!close && <time dateTime={m.at}>{clock(m.at)}</time>}</li>;
      })}</ol>
      <div ref={end} />
    </div>
  );
}

/** One box that grows with what is typed. Enter sends on a keyboard, and starts a new line on a phone. */
export function Write({ label, button, start = "", focus, put, send }: { label: string; button: string; start?: string; focus?: boolean; /** Words to add to what is there. A new `n` adds them again. */ put?: { text: string; n: number }; send: (text: string) => Promise<string> }) {
  const [text, setText] = useState(start), [bad, setBad] = useState(""), [busy, setBusy] = useState(false), box = useRef<HTMLTextAreaElement>(null), id = useId();
  useEffect(() => { if (start) setText((t) => t.trim() ? t : start); }, [start]);
  useEffect(() => { if (put) { setText((t) => (t.trim() ? `${t.trimEnd()}\n${put.text}` : put.text).slice(0, 2000)); box.current?.focus({ preventScroll: true }); } }, [put]);
  useEffect(() => { if (focus) { const el = box.current!; el.focus({ preventScroll: true }); el.setSelectionRange(el.value.length, el.value.length); } }, [focus]);
  useLayoutEffect(() => { const el = box.current!; el.style.height = "0"; const h = el.scrollHeight; el.style.height = h ? `${Math.min(h, 168)}px` : ""; /* not on screen yet: the usual height */ }, [text]);
  const go = async (e?: FormEvent) => {
    e?.preventDefault();
    const t = text.trim();
    if (!t || busy) { box.current?.focus(); return; }
    setBusy(true); setBad("");
    const no = await send(t);
    setBusy(false);
    if (no) setBad(no); else setText("");
    box.current?.focus({ preventScroll: true });
  };
  const key = (e: KeyboardEvent) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(hover: hover) and (pointer: fine)").matches) { e.preventDefault(); void go(); } };
  return (
    <form className="ch-write" onSubmit={go}>
      <p className="co-err" role="alert">{bad}</p>
      <label className="sr-only" htmlFor={id}>{label}</label>
      <textarea id={id} ref={box} rows={1} maxLength={2000} placeholder={label} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={key} enterKeyHint="send" />
      <button type="submit" className="ch-send" aria-label={button} aria-disabled={!text.trim() || busy}><svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M10 17V4M4.5 9.5L10 4l5.5 5.5" /></svg></button>
    </form>
  );
}

/** The chat itself. The panel and the Help page both show this. */
export function Room({ focus, start }: { focus?: boolean; start?: string }) {
  const { phase, chat } = useChat(), list = chat?.messages ?? [];
  useEffect(() => watch(), []);
  if (phase === "main") return <div className="ch-room"><div className="ch-empty"><p>{w("You're signed in as the main account. Everyone's chats are on your dashboard.")}</p><p><a className="btn" href="/dashboard?at=chats">{w("Open the chats")}</a></p></div></div>;
  return (
    <div className="ch-room">
      {list.length ? <Lines list={list} mine="them" names={[w("You"), SHOP.brand]} today={w("Today")} before={w("Yesterday")} />
        : <div className="ch-empty" role="status">{phase === "down" ? <><p>{w("We couldn't reach the shop.")}</p><p><button type="button" className="link" onClick={again}>{w("Try again")}</button></p></> : phase === "asking" ? <p className="quiet">{w("One moment")}</p> : <><p>{w("Ask us anything about a plan or an order.")}</p><p className="quiet">{w(SHOP.support.replyTime ? "A person reads this and answers here {time}." : "A person reads this and answers here.", { time: SHOP.support.replyTime ?? "" })}</p></>}</div>}
      {list.length > 0 && chat && !chat.account && <Address key={chat.email ?? ""} email={chat.email} />}
      <Write label={w("Your message")} button={w("Send")} start={start} focus={focus} send={say} />
      <p className="ch-safe">{w("We never ask for your Spotify password or card number.")}</p>
    </div>
  );
}
/** Someone without an account can say where else to reach them. */
function Address({ email }: { email: string | null }) {
  const [open, setOpen] = useState(!email), [bad, setBad] = useState(""), id = useId();
  if (!open) return <p className="ch-mail">{w("We can also reach you at {email}.", { email: email! })} <button type="button" className="link" onClick={() => setOpen(true)}>{w("Change")}</button></p>;
  const save = async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const room = e.currentTarget.closest(".ch-room"), v = tidy(String(new FormData(e.currentTarget).get("email") ?? "")), no = emailProblem(v) || (await leaveEmail(v)); setBad(no ?? ""); if (!no) { setOpen(false); room?.querySelector("textarea")?.focus({ preventScroll: true }); } };
  return (
    <form className="ch-mail" onSubmit={save} noValidate>
      <label htmlFor={id}>{w("Leave your email, so we can reach you if you close this page")}</label>
      <div><input id={id} name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="off" spellCheck={false} defaultValue={email ?? ""} /><button className="link">{w("Save")}</button></div>
      <p className="co-err" role="alert">{bad}</p>
    </form>
  );
}
