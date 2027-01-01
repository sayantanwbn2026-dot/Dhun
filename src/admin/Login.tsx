import { useId, useState, type FormEvent } from "react";
import { SHOP } from "@/config";
import { login, type Refused } from "./state";

const SAY: Record<string, string> = {
  wrong: "That email and password don't match an account. Check both and try again.",
  unconfirmed: "This account hasn't been confirmed. In Supabase, open Authentication, then Users, delete it and add it again with Auto Confirm User ticked.",
  website: "This account was made on the website, so it can buy things but not run the shop. In Supabase, open Authentication, then Users, and add a new user with another email address.",
  taken: "This account isn't an admin. Ask the main account to add it at /admin, under Admins.",
  slow: "Too many tries. Wait fifteen minutes.",
  down: "Sign-in isn't answering right now. Try again in a minute.",
  failed: "That didn't work. Try again.",
};
export function Login({ title, then }: { title: string; /** What opens once someone is in. */ then: () => Promise<void> }) {
  const id = useId(), [bad, setBad] = useState<{ email?: string; password?: string; all?: string }>({}), [busy, setBusy] = useState(false), [seen, setSeen] = useState(false);
  const go = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget, f = new FormData(form), email = String(f.get("email") ?? "").trim(), password = String(f.get("password") ?? "");
    const b = { ...(/^[^\s@]+@[^\s@]+$/.test(email) ? {} : { email: "Enter your email address." }), ...(password ? {} : { password: "Enter your password." }) };
    setBad(b);
    const first = (["email", "password"] as const).find((k) => k in b);
    if (first) { (form.elements.namedItem(first) as HTMLElement).focus(); return; }
    setBusy(true);
    try { await login(email, password); await then(); } catch (x) { const why = (x as Refused).why; setBad({ all: SAY[why] ?? SAY.failed }); setBusy(false); if (why === "wrong") (form.elements.namedItem("password") as HTMLInputElement).select(); }
  };
  return (
    <main className="ad-in">
      <div className="ad-in-say"><p>{SHOP.brand}</p><h1>{title}</h1></div>
      <form onSubmit={go} noValidate>
        <div className="ad-f"><div className="co-field"><label htmlFor={`${id}e`}>Email address</label><input id={`${id}e`} name="email" type="email" autoComplete="username" autoFocus aria-invalid={!!bad.email || undefined} /></div><p className="co-err ad-err" role="alert">{bad.email}</p></div>
        <div className="ad-f"><div className="co-field ad-pass"><label htmlFor={`${id}p`}>Password</label><input id={`${id}p`} name="password" type={seen ? "text" : "password"} autoComplete="current-password" maxLength={200} aria-invalid={!!bad.password || undefined} /><button type="button" onClick={() => setSeen(!seen)} aria-pressed={seen}>{seen ? "Hide" : "Show"}</button></div><p className="co-err ad-err" role="alert">{bad.password}</p></div>
        <p className="co-err" role="alert">{bad.all}</p>
        <button className="btn" disabled={busy}>{busy ? "Signing in" : "Sign in"}</button>
        <p className="ad-tip">For the main account and its admins. If you use Google or forgot your password, <a className="link" href="/sign-in">sign in on the shop</a>.</p>
      </form>
    </main>
  );
}
