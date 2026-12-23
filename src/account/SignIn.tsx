import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useReducedMotion } from "framer-motion";
import { SHOP } from "@/config";
import { Name } from "@/components/ui/Name";
import ColorField from "@/components/hero/ColorField";
import { Record } from "@/components/hero/Record";
import { send } from "@/shop/api";
import { k, parts, w } from "@/content/say";


/** The split page: what you do on the left, whose place it is on the right. */
function Split({ corner, children }: { corner: ReactNode; children: ReactNode }) {
  const [art, setArt] = useState<"" | "flat" | "full">(""), reduced = !!useReducedMotion();
  useEffect(() => {
    const wide = matchMedia("(min-width: 960px)"), set = () => setArt(wide.matches ? "full" : "flat");
    set(); wide.addEventListener("change", set); return () => wide.removeEventListener("change", set);
  }, []);
  return (
    <div className="si">
      <div className="si-form">
        <header className="si-bar"><Link className="logo" to="/"><Name /></Link><p>{corner}</p></header>
        <main className="si-main">{children}</main>
        <footer className="si-foot"><span>© {new Date().getFullYear()} {SHOP.brand}</span><Link to="/privacy">{w("Privacy")}</Link></footer>
      </div>
      <aside className="si-art" aria-label={w("About {brand} accounts", { brand: SHOP.brand })}>
        <div className="si-color" aria-hidden="true">{art && <ColorField reduced={reduced} />}</div>
        {art === "full" && <Record reduced={reduced} />}
        <div className="si-say">
          <p className="op-word" aria-hidden="true"><span className="op-thin">{w("come")}</span><span className="sunrise">{w("Inside")}</span></p>
          <p className="si-line">{w("Your orders and your beats, *kept in* one place.").split("*").map((t, i) => (i % 2 ? <span key={i}>{t}</span> : t))}</p>
        </div>
        <div className="si-more">
          <div><h2>{w("Only buying?")}</h2><p>{w("You don't need an account.")} <a className="link" href="/#plans">{w("See the plans")}</a></p></div>
          <div><h2>{w("Questions?")}</h2><p>{w("How it works, refunds and more.")} <a className="link" href="/#questions">{w("Read the answers")}</a></p></div>
        </div>
      </aside>
    </div>
  );
}

const SAY: Record<string, string> = {
  wrong: k("That email and password don't match an account. Check both, or reset your password."),
  code: k("That code is wrong or too old. Check it, or send a new one."),
  busy: k("Too many tries. Wait fifteen minutes."),
  slow: k("We only just sent you an email. Wait a minute, then try again."),
  mail: k("We can't send emails to new addresses yet. You can still buy without an account."),
  off: k("Accounts by email aren't open yet. You can still buy without one."),
  down: k("Sign-in isn't answering right now. Try again in a minute."),
  blocked: k("This account has been closed by the shop. Write to us if that's a mistake."),
  weak: k("That password is too easy to guess. Choose another one, then send a new code."),
  email: k("That doesn't look like a working email address."),
  failed: k("That didn't work. Try again."),
};
type View = "in" | "up" | "forgot" | "code" | "reset";
type Bad = Partial<Record<"email" | "password" | "code" | "all", string>>;

export function SignInPage({ make, next, problem }: { make: boolean; next?: string; problem?: string }) {
  const [step, setStep] = useState<"forgot" | "code" | "reset" | null>(null), view: View = step ?? (make ? "up" : "in");
  const [email, setEmail] = useState(""), [bad, setBad] = useState<Bad>({}), [busy, setBusy] = useState(false), [note, setNote] = useState("");
  const title = useRef<HTMLHeadingElement>(null), first = useRef(true);
  useEffect(() => { setBad({}); setNote(""); if (first.current) first.current = false; else title.current?.focus(); }, [view]);
  useEffect(() => { setStep(null); }, [make]);

  const ask = async (body: Record<string, unknown>): Promise<{ to?: string; sent?: boolean; error?: string }> => {
    try { const r = await send("/api/auth/email", body); return r.status === 400 && r.body.error === "shape" ? { error: "email" } : r.body; } catch { return { error: "down" }; }
  };
  const fail = (error = "failed") => setBad({ [error === "code" ? "code" : error === "email" ? "email" : "all"]: w(SAY[error] ?? SAY.failed) });

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget, f = new FormData(form), text = (k: string) => String(f.get(k) ?? ""), mail = view === "code" || view === "reset" ? email : text("email").trim(), pass = text("password"), code = text("code").replace(/\s/g, "");
    const b: Bad = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) b.email = w("Enter your email address, like name@example.com.");
    if (view === "in" && !pass) b.password = w("Enter your password.");
    if ((view === "up" || view === "reset") && (pass.length < 8 || new Blob([pass]).size > 72)) b.password = pass.length < 8 ? w("Use at least 8 characters.") : w("That's too long. Use up to 72 characters.");
    if ((view === "code" || view === "reset") && !/^\d{6,10}$/.test(code)) b.code = w("Enter the numbers from the email.");
    setBad(b); setNote("");
    const wrong = (["email", "code", "password"] as const).find((k) => b[k]);
    if (wrong) { (form.elements.namedItem(wrong) as HTMLElement | null)?.focus(); return; }
    setBusy(true); setEmail(mail);
    const stay = view === "in" ? f.has("stay") : true;
    const r = await ask({ do: view, email: mail, ...(view === "forgot" ? {} : { password: pass }), ...(code ? { code } : {}), stay, next });
    if (r.to) { location.assign(r.to); return; } // stays busy until the next page is here
    setBusy(false);
    if (r.sent) setStep(view === "forgot" ? "reset" : "code");
    else if (r.error === "unconfirmed") setStep("code");
    else fail(r.error);
  };
  const again = async () => {
    if (busy) return;
    setBusy(true); setBad({}); setNote("");
    const r = await ask({ do: view === "reset" ? "forgot" : "again", email });
    setBusy(false);
    if (r.sent) setNote(w("A new code is on its way.")); else fail(r.error);
  };

  const head = { in: [w("Sign in to your account"), w("Good to see you again.")], up: [w("Make your account"), w("It takes about a minute.")], forgot: [w("Reset your password"), w("We'll email you a code to choose a new one.")], code: [w("Check your email"), ""], reset: [w("Check your email"), ""] }[view];
  const search = next ? { next } : {};
  return (
    <Split corner={make ? <><span>{w("Have an account?")}</span> <Link className="btn btn-line" to="/sign-in" search={search}>{w("Sign in")}</Link></> : <><span>{w("New here?")}</span> <Link className="btn btn-line" to="/sign-in" search={{ ...search, make: true }}>{w("Make an account")}</Link></>}>
      <div className="si-badge" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6">{view === "code" || view === "reset" ? <path d="M3 5.500h18v13H3zM3 6l9 7 9-7" /> : <><circle cx="12" cy="8" r="3.8" /><path d="M4.8 20.500c.6-4.3 3.4-6.5 7.2-6.500s6.6 2.2 7.2 6.5" /></>}</svg></div>
      <h1 className="title" ref={title} tabIndex={-1}>{head[0]}</h1>
      <p className="si-sub quiet">{head[1] || parts(w("If {email} can be used, a code is on its way there. Type it here."), { email: <b>{email}</b> })}</p>
      {problem && !step && <p className="ac-problem" role="alert">{problem}</p>}

      {(view === "in" || view === "up") && <>
        <a className="btn btn-line si-google" href={`/api/auth/google${next ? `?next=${encodeURIComponent(next)}` : ""}`}><Google />{w("Continue with Google")}</a>
        <p className="si-or"><span>{w("or")}</span></p>
      </>}
      <form className="si-fields" onSubmit={submit} noValidate key={view}>
        {view === "code" || view === "reset"
          ? <><input type="hidden" name="username" autoComplete="username" value={email} /><Field name="code" label={w("Code from the email")} error={bad.code} inputMode="numeric" autoComplete="one-time-code" maxLength={12} /></>
          : <Field name="email" label={w("Email address")} error={bad.email} type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} defaultValue={email} maxLength={254} />}
        {view !== "forgot" && view !== "code" && <Password label={view === "reset" ? w("New password") : w("Password")} fresh={view !== "in"} error={bad.password} />}
        {view === "in" && <div className="si-row">
          <label className="si-check"><input type="checkbox" name="stay" defaultChecked />{w("Keep me signed in")}</label>
          <button type="button" className="link" onClick={() => setStep("forgot")}>{w("Forgot password?")}</button>
        </div>}
        <p className="co-err si-err" role="alert">{bad.all}</p>
        <button className="co-go si-go" aria-disabled={busy}>{busy ? w("One moment") : { in: w("Sign in"), up: w("Make my account"), forgot: w("Email me a code"), code: w("Confirm"), reset: w("Save and sign in") }[view]}</button>
      </form>
      {view === "up" && <p className="si-small quiet">{w("We never share your details for advertising.")} <Link className="link" to="/privacy">{w("What we keep and why")}</Link></p>}
      {(view === "code" || view === "reset") && <>
        <div className="si-row"><button type="button" className="link" onClick={again}>{w("Send a new code")}</button><button type="button" className="link" onClick={() => setStep(view === "reset" ? "forgot" : null)}>{w("Use another address")}</button></div>
        <p className="si-small quiet" role="status">{note || (view === "code" ? w("Nothing after a minute? Look in spam. If you already have an account, sign in or reset your password.") : w("Nothing after a minute? Look in spam, or check the address."))}</p>
      </>}
      {view === "forgot" && <p className="si-small"><button type="button" className="link" onClick={() => setStep(null)}>{w("Back to sign in")}</button></p>}
    </Split>
  );
}

function Field({ label, error, children, ...input }: { label: string; error?: string; children?: ReactNode } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="si-field">
      <div className="co-field"><label htmlFor={id}>{label}</label><input id={id} aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-e` : undefined} {...input} />{children}</div>
      <p className="co-err" id={`${id}-e`}>{error}</p>
    </div>
  );
}
export function Password({ label, fresh, error, name = "password" }: { label: string; fresh: boolean; error?: string; name?: string }) {
  const [shown, setShown] = useState(false);
  return (
    <Field name={name} label={fresh ? w("{label}, 8 characters or more", { label }) : label} error={error} type={shown ? "text" : "password"} autoComplete={fresh ? "new-password" : "current-password"} autoCapitalize="none" spellCheck={false} maxLength={200}>
      <button type="button" className="si-eye" aria-label={w("Show password")} aria-pressed={shown} onClick={() => setShown(!shown)}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M2 12c2.5-4.3 5.8-6.5 10-6.500s7.5 2.2 10 6.500c-2.5 4.3-5.8 6.5-10 6.500S4.5 16.3 2 12z" /><circle cx="12" cy="12" r="3" />{!shown && <path d="M4 20 20 4" />}</svg>
      </button>
    </Field>
  );
}
const Google = () => (
  <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-3.1-.4-4.500H24v8.500h11.800c-.5 2.8-2.1 5.1-4.4 6.700v5.500h7.100c4.2-3.8 6.6-9.5 6.6-16.200z" /><path fill="#34A853" d="M24 46c5.9 0 10.9-2 14.5-5.300l-7.1-5.500c-2 1.3-4.5 2.1-7.4 2.1-5.7 0-10.5-3.9-12.3-9H4.400v5.700C8 41.1 15.4 46 24 46z" /><path fill="#FBBC05" d="M11.7 28.200c-.4-1.3-.7-2.7-.7-4.200s.3-2.9.7-4.200v-5.700H4.400C2.9 17.1 2 20.4 2 24s.9 6.9 2.4 9.900l7.3-5.700z" /><path fill="#EA4335" d="M24 10.800c3.2 0 6.1 1.1 8.4 3.300l6.3-6.300C34.9 4.2 29.9 2 24 2 15.4 2 8 6.9 4.4 14.100l7.3 5.700c1.8-5.2 6.6-9 12.3-9z" /></svg>
);
