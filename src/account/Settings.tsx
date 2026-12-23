import { useState, type FormEvent, type ReactNode } from "react";
import { SHOP } from "@/config";
import { countryOf } from "@/lib/countries";
import { signOut, type MeView, type MyOrder } from "@/lib/me";
import { send } from "@/shop/api";
import type { BeatsState } from "./Dashboard";
import { Details } from "./parts";
import { Password } from "./SignIn";

const Row = ({ title, about, children }: { title: string; about?: string; children: ReactNode }) => (
  <section className="me-set"><div><h2>{title}</h2>{about && <p className="quiet">{about}</p>}</div><div>{children}</div></section>
);
export function Settings({ me, orders, beats }: { me: MeView; orders: MyOrder[] | null | "down"; beats: BeatsState }) {
  return (
    <div className="me-sets">
      <Row title="Your details" about="We use your phone number only when something about an order needs a call or a message."><You me={me} /></Row>
      <Row title="Signing in" about={me.ways.password ? "Changing your password signs out your other devices." : undefined}><Way me={me} /></Row>
      <Row title="Other devices" about="For when you signed in somewhere and left it open."><Others /></Row>
      <Row title="Your data" about="Your details, orders and saved pieces in one file."><Copy me={me} orders={orders} beats={beats} /></Row>
      <Row title="Leave"><Leave /></Row>
    </div>
  );
}

function You({ me }: { me: MeView }) {
  const [edit, setEdit] = useState(false), [said, setSaid] = useState("");
  if (edit) return <Details me={me} save="Save changes" onSaved={() => { setEdit(false); setSaid("Saved."); }} onCancel={() => setEdit(false)} />;
  return (
    <><dl className="ac-facts"><div><dt>Name</dt><dd>{me.name}</dd></div><div><dt>Location</dt><dd>{me.city}, {countryOf(me.country)?.name}</dd></div><div><dt>Phone</dt><dd>{me.phone}</dd></div></dl>
      <div className="me-acts"><button type="button" className="link" onClick={() => { setSaid(""); setEdit(true); }}>Change your details</button><span className="me-ok" role="status">{said}</span></div></>
  );
}

const SAY: Record<string, string> = {
  wrong: "That isn't your current password.", same: "That's the password you have now. Choose a different one.", weak: "That password is too easy to guess. Choose another one.",
  busy: "Too many tries. Wait fifteen minutes.", slow: "Too many tries. Wait a few minutes.",
};
const expired = () => { location.href = "/sign-in?problem=expired"; };
function Way({ me }: { me: MeView }) {
  const [edit, setEdit] = useState(false), [bad, setBad] = useState<{ current?: string; password?: string; all?: string }>({}), [busy, setBusy] = useState(false), [said, setSaid] = useState("");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget, f = new FormData(form), current = String(f.get("current") ?? ""), password = String(f.get("password") ?? ""), b: typeof bad = {};
    if (!current) b.current = "Enter your current password.";
    if (password.length < 8) b.password = "Use at least 8 characters."; else if (new Blob([password]).size > 72) b.password = "That's too long. Use up to 72 characters.";
    setBad(b);
    const first = b.current ? "current" : b.password ? "password" : null;
    if (first) { (form.elements.namedItem(first) as HTMLElement).focus(); return; }
    setBusy(true);
    const r = await send<{ ok?: boolean; error?: string }>("/api/me/safety", { do: "password", current, password }).catch(() => null);
    setBusy(false);
    if (r?.body.ok) { setEdit(false); setSaid("Password changed."); return; }
    if (r?.status === 401) return expired();
    const why = r?.body.error ?? "", text = SAY[why] ?? "We couldn't change it. Your old password still works. Try again.";
    setBad(why === "wrong" ? { current: text } : why === "same" || why === "weak" ? { password: text } : { all: text });
  };
  const by = [me.ways.google && "Google", me.ways.password && "Email and password"].filter(Boolean).join(", ");
  return (
    <><dl className="ac-facts"><div><dt>Email</dt><dd>{me.email}</dd></div>{by && <div><dt>You sign in with</dt><dd>{by}</dd></div>}</dl>
      {edit ? (
        <form className="si-fields me-form" onSubmit={submit} noValidate>
          <input type="hidden" name="username" autoComplete="username" value={me.email} />
          <Password name="current" label="Current password" fresh={false} error={bad.current} /><Password label="New password" fresh error={bad.password} />
          <p className="co-err" role="alert">{bad.all}</p>
          <div className="me-acts"><button className="btn" aria-disabled={busy}>{busy ? "Saving" : "Change password"}</button><button type="button" className="link" onClick={() => { setEdit(false); setBad({}); }}>Cancel</button></div>
        </form>
      ) : me.ways.password ? <div className="me-acts"><button type="button" className="link" onClick={() => { setSaid(""); setEdit(true); }}>Change password</button><span className="me-ok" role="status">{said}</span></div>
        : me.ways.google && <p className="quiet">Your password is kept by Google. Change it in your Google account.</p>}
    </>
  );
}
function Others() {
  const [busy, setBusy] = useState(false), [said, setSaid] = useState<[boolean, string]>([true, ""]);
  const go = async () => {
    if (busy) return;
    setBusy(true); setSaid([true, ""]);
    const r = await send<{ ok?: boolean; error?: string }>("/api/me/safety", { do: "others" }).catch(() => null);
    setBusy(false);
    if (r?.status === 401) return expired();
    setSaid(r?.body.ok ? [true, "Done. Any other device is signed out within an hour. This one stays signed in."] : [false, SAY[r?.body.error ?? ""] ?? "That didn't work. Try again."]);
  };
  return <><button type="button" className="link" aria-disabled={busy} onClick={() => void go()}>{busy ? "One moment" : "Sign out other devices"}</button><p className={said[0] ? "me-ok" : "co-err"} role="status">{said[1]}</p></>;
}
/** Made here from what the page already holds, so nothing new is sent anywhere. Order links are left out: they open the order for anyone. */
function Copy({ me, orders, beats }: { me: MeView; orders: MyOrder[] | null | "down"; beats: BeatsState }) {
  const ready = Array.isArray(orders) && Array.isArray(beats.list);
  const save = () => {
    if (!Array.isArray(orders)) return;
    const file = { shop: SHOP.brand, made: new Date().toISOString(), you: { name: me.name, email: me.email, phone: me.phone, city: me.city, country: me.country, since: me.since }, orders: orders.map((o) => ({ order: o.id, plan: planName(o), total: o.total, paid: o.paidAt, starts: o.startsAt, ends: o.endsAt, status: o.status })), beats: beats.list };
    const a = document.createElement("a"), url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
    a.href = url; a.download = `${SHOP.brand.toLowerCase()}-my-data.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  return ready ? <button type="button" className="link" onClick={save}>Download a copy</button> : <p className="quiet">{orders === "down" || beats.list === "down" ? "Some of your data didn't load. Reload the page to download a copy." : "One moment."}</p>;
}
const planName = (o: MyOrder) => SHOP.plans.find((p) => p.id === o.plan)?.label ?? o.plan;
function Leave() {
  const [sure, setSure] = useState(false), [said, setSaid] = useState(""), [busy, setBusy] = useState(false);
  const out = async () => { if (busy) return; setBusy(true); if (!(await signOut())) { setBusy(false); setSaid("We couldn't sign you out. Try again."); } };
  const erase = async () => { if (busy) return; setBusy(true); const r = await send("/api/me/delete", { sure: true }).catch(() => null); if (r?.status === 200) location.href = "/"; else { setBusy(false); setSaid("We couldn't delete the account. Nothing was removed. Try again."); } };
  return (
    <><div className="me-acts"><button type="button" className="btn btn-line" aria-disabled={busy} onClick={() => void out()}>Sign out</button>{!sure && <button type="button" className="link" onClick={() => setSure(true)}>Delete account</button>}</div>
      {sure && <div className="ac-sure" role="alert"><p>This removes your details and saved pieces for good. Records of paid orders stay with the shop.</p><div className="me-acts"><button type="button" className="link" aria-disabled={busy} onClick={() => void erase()}>Yes, delete my account</button><button type="button" className="link" onClick={() => setSure(false)}>Keep it</button></div></div>}
      <p className="co-err" role="alert">{said}</p></>
  );
}
