import { useId, useState, type FormEvent } from "react";
import { Frame } from "@/components/ui/Frame";
import { useHeading } from "@/content/look";
import { Rich, inline } from "@/content/rich";
import { useSay, w } from "@/content/say";
import type { Values } from "@/content/types";
import { useMe } from "@/lib/me";
import { send } from "./api";
import { emailProblem, tidy } from "./email";

type Sent = { to: string; practice?: boolean; orders?: { id: string; href: string }[] };
const wrong = (status?: number) => (status === 429 ? w("That was a lot of tries. Wait ten minutes, then try again.") : w("We couldn't reach the shop. Try again."));

/** What both forms share: one email field that fills itself in for someone signed in, one place for what went wrong, and nothing sent twice. */
function useForm(path: string, more: (f: FormData) => object | string) {
  const { me } = useMe(), [sent, setSent] = useState<Sent | null>(null), [bad, setBad] = useState(""), [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget, f = new FormData(form), to = tidy(String(f.get("email") ?? "")), no = to ? emailProblem(to) : w("Type your email address."), rest = more(f);
    if (no) { setBad(no); form.querySelector<HTMLElement>("[name=email]")?.focus(); return; }
    if (typeof rest === "string") { setBad(rest); form.querySelector<HTMLElement>("textarea")?.focus(); return; }
    setBad(""); setBusy(true);
    const r = await send(path, { email: to, ...rest }).catch(() => null);
    setBusy(false);
    if (r?.status === 200) setSent({ to, practice: r.body.practice, orders: r.body.orders }); else setBad(wrong(r?.status));
  };
  return { me, sent, bad, busy, submit, again: () => setSent(null) };
}
const Email = ({ id, label, value }: { id: string; label: string; value?: string }) => <div className="co-field"><label htmlFor={id}>{label}</label><input id={id} name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="off" spellCheck={false} defaultValue={value} key={value} /></div>;

/** For a lost receipt. The links only ever go to the address itself, so nobody can look up someone else's order. */
export function Lookup({ v }: { v: Values }) {
  const H = useHeading(), say = useSay(), id = useId(), { me, sent, bad, busy, submit, again } = useForm("/api/find", () => ({}));
  return (
    <Frame label={say(v.title)} rules="2" className="gb gb-form">
      <div className="cols">
        <div className="ab gb-form-say"><H className="head">{say(v.title)}</H><div className="lead"><Rich text={say(v.text)} /></div></div>
        <div className="cd">
          {sent ? (
            <div className="gb-sent" role="status">
              {!sent.practice ? <p className="lead">{say(v.done, { email: sent.to })}</p>
                : sent.orders?.length ? <><p className="lead">{w("This is a practice shop, so it doesn't send emails. Here is the order from this visit.")}</p><p>{sent.orders.map((o) => <a key={o.id} className="btn" href={o.href}>{w("Open order {id}", { id: o.id })}</a>)}</p></>
                  : <p className="lead">{w("This is a practice shop. It doesn't send emails, and it only knows orders made in this tab.")}</p>}
              <p><button type="button" className="link" onClick={again}>{w("Try another address")}</button></p>
            </div>
          ) : (
            <form className="gb-fields" onSubmit={submit} noValidate>
              <Email id={`${id}e`} label={say(v.label)} value={me?.email} />
              <p className="co-err" role="alert">{bad}</p>
              <button className="btn" aria-disabled={busy}>{busy ? w("One moment") : say(v.button)}</button>
              {v.account && <p className="quiet">{inline(say(v.account))}</p>}
            </form>
          )}
        </div>
      </div>
    </Frame>
  );
}

/** A message to the people who run the shop. They read it at /desk and answer by email. */
export function Contact({ v }: { v: Values }) {
  const H = useHeading(), say = useSay(), id = useId(), topics = v.topics as { text: string }[];
  const { me, sent, bad, busy, submit, again } = useForm("/api/message", (f) => {
    const text = String(f.get("text") ?? "").trim();
    return text ? { topic: String(f.get("topic") ?? ""), order: String(f.get("order") ?? ""), text } : w("Write your message first.");
  });
  return (
    <Frame label={say(v.title)} rules="2" className="gb gb-form">
      <div className="cols">
        <div className="ab gb-form-say"><H className="head">{say(v.title)}</H><div className="lead"><Rich text={say(v.text)} /></div></div>
        <div className="cd">
          {sent ? (
            <div className="gb-sent" role="status">
              <p className="lead">{sent.practice ? w("This is a practice shop, so nobody gets this message yet.") : say(v.done, { email: sent.to })}</p>
              <p><button type="button" className="link" onClick={again}>{w("Write another")}</button></p>
            </div>
          ) : (
            <form className="gb-fields" onSubmit={submit} noValidate>
              {topics.length > 0 && <fieldset className="gb-topics"><legend>{say(v.about)}</legend><div>{topics.map((t, i) => <label key={i}><input type="radio" name="topic" value={say(t.text)} defaultChecked={!i} /><span>{say(t.text)}</span></label>)}</div></fieldset>}
              <Email id={`${id}e`} label={say(v.email)} value={me?.email} />
              {v.order && <div className="co-field"><label htmlFor={`${id}o`}>{say(v.order)}</label><input id={`${id}o`} name="order" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={20} /></div>}
              <div className="co-field co-area"><label htmlFor={`${id}t`}>{say(v.message)}</label><textarea id={`${id}t`} name="text" rows={6} maxLength={4000} /></div>
              <p className="co-err" role="alert">{bad}</p>
              <button className="btn" aria-disabled={busy}>{busy ? w("One moment") : say(v.button)}</button>
            </form>
          )}
        </div>
      </div>
    </Frame>
  );
}
