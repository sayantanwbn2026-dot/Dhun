import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { signOut, useMe, type MeView } from "@/lib/me";
import { SHOP } from "@/config";
import { VIEWS } from "./views";
import { w } from "@/content/say";

/** The way in, or the way to your own page. */
export function AccountLink({ className }: { className?: string }) {
  const { status, likely, me } = useMe();
  if (me?.owner) return <a className={className} href="/admin">{w("Run the shop")}</a>;
  return status === "in" || likely ? <Link className={className} to="/account">{w("Account")}</Link> : <Link className={className} to="/sign-in">{w("Sign in")}</Link>;
}
const Face = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="8" r="3.8" /><path d="M4.8 20.5c.6-4.3 3.4-6.5 7.2-6.5s6.6 2.2 7.2 6.5" /></svg>;

/** The main account runs the shop from here instead of having a customer's pages. */
const MAIN: [to: string, name: () => string][] = [["/admin?at=chats", () => w("Chats")], ["/admin?at=customers", () => w("Customers")], ["/admin?at=orders", () => w("Orders")], ["/admin", () => w("Edit the site")]];

/** The top right corner of every page: Sign in, or your own button once you have. */
export function SignButton() {
  const { me, likely } = useMe();
  if (me) return <Profile me={me} />;
  if (likely) return <Link className="btn btn-line sign who-btn" to="/account" aria-label={w("Your account")}><span className="who-tile" aria-hidden="true"><Face /></span></Link>;
  return <Link className="btn btn-line sign" to="/sign-in">{w("Sign in")}</Link>;
}

function Profile({ me }: { me: MeView }) {
  const [open, setOpen] = useState(false), [said, setSaid] = useState(""), [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), id = useId(), href = useLocation({ select: (l) => l.href });
  const first = me.owner ? SHOP.brand : me.name?.split(" ")[0];
  useEffect(() => setOpen(false), [href]);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", away); document.addEventListener("focusin", away); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("focusin", away); document.removeEventListener("keydown", key); };
  }, [open]);
  const out = async () => { if (busy) return; setBusy(true); setSaid(""); if (!(await signOut())) { setBusy(false); setSaid(w("We couldn't sign you out. Try again.")); } };
  return (
    <div className="sign who" ref={box}>
      <button type="button" ref={button} className="btn btn-line who-btn" aria-expanded={open} aria-controls={id} aria-label={first ? w("Your account, {name}", { name: first }) : w("Your account")} onClick={() => setOpen(!open)}>
        <span className="who-tile" aria-hidden="true">{first ? Array.from(first)[0].toUpperCase() : <Face />}</span>
        {first && <span className="who-name">{first}</span>}
        <svg className="who-tip" viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M2 4l4 4 4-4" /></svg>
      </button>
      <div className="who-menu" id={id} hidden={!open}>
        <p><b>{me.owner ? w("Main account") : me.name ?? w("Almost there")}</b><span>{me.email}</span></p>
        <ul>
          {me.owner ? MAIN.map(([to, name]) => <li key={to}><a href={to}>{name()}</a></li>) : me.complete ? VIEWS.map((v) => <li key={v.id}><Link to="/account" search={v.id === "home" ? {} : { view: v.id }} onClick={() => setOpen(false)}>{w(v.label)}</Link></li>) : <li><Link to="/welcome">{w("Finish your account")}</Link></li>}
        </ul>
        <button type="button" aria-disabled={busy} onClick={() => void out()}>{busy ? w("Signing out") : w("Sign out")}</button>
        {said && <p className="co-err" role="alert">{said}</p>}
      </div>
    </div>
  );
}
