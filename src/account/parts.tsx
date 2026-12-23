import { useState, type FormEvent } from "react";
import { CountryPick } from "@/components/ui/CountryPick";
import { COUNTRIES, countryOf, phoneOf, phoneOk } from "@/lib/countries";
import { setMe, type MeView } from "@/lib/me";
import { guessRegion } from "@/lib/pricing";
import { send } from "@/shop/api";
import { w } from "@/content/say";

type Field = "name" | "country" | "city" | "phone";
/** Name, place and phone, all at once, to change them later. The first time they are asked one by one, in Start.tsx. */
export function Details({ me, save, onSaved, onCancel }: { me: MeView; save: string; onSaved: (m: MeView) => void; onCancel?: () => void }) {
  const [country, setCountry] = useState(() => me.country ?? guessRegion());
  const [errors, setErrors] = useState<Partial<Record<Field | "all", string>>>({}), [busy, setBusy] = useState(false);
  const dial = countryOf(country)?.dial ?? "+1";
  const shown = me.phone && me.country && me.phone.startsWith(countryOf(me.country)?.dial ?? "?") ? me.phone.slice(countryOf(me.country)!.dial.length) : (me.phone ?? "");

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget, f = new FormData(form), text = (k: string) => String(f.get(k) ?? "").replace(/\s+/g, " ").trim();
    const name = text("name"), city = text("city"), phone = phoneOf(text("phone"), dial), bad: typeof errors = {};
    if (name.length < 2) bad.name = w("Enter your name.");
    if (!city) bad.city = w("Enter your town or city.");
    if (!text("phone")) bad.phone = w("Enter your phone number."); else if (!phoneOk(phone)) bad.phone = w("That number is too short or too long. Check it.");
    setErrors(bad);
    const first = Object.keys(bad)[0];
    if (first) { form.querySelector<HTMLInputElement>(`[name=${first}]`)?.focus(); return; }
    setBusy(true);
    const r = await send<{ me?: MeView; error?: string; fields?: string[] }>("/api/me", { name, city, country, phone }).catch(() => null);
    setBusy(false);
    if (r?.status === 200 && r.body.me) { setMe({ me: r.body.me, status: "in" }); onSaved(r.body.me); return; }
    if (r?.status === 401) { location.href = "/sign-in?problem=expired"; return; }
    setErrors({ all: r?.status === 429 ? w("That's a lot of changes. Try again in a few minutes.") : r?.status === 400 ? w("Something here isn't right. Check each line.") : w("We couldn't save this. Nothing is lost. Try again.") });
  };
  const err = (k: Field) => <p className="co-err" id={`d-${k}-e`} role={errors[k] ? "alert" : undefined}>{errors[k]}</p>;
  const input = (k: Field) => ({ id: `d-${k}`, name: k, "aria-invalid": !!errors[k], "aria-describedby": `d-${k}-e`, readOnly: busy });
  return (
    <form className="ac-form" onSubmit={submit} noValidate>
      <div className="co-field"><label htmlFor="d-name">{w("Full name")}</label><input {...input("name")} autoComplete="name" maxLength={80} defaultValue={me.name ?? me.suggested} /></div>{err("name")}
      <div className="ac-two">
        <div className="co-field ac-pick"><label id="d-country">{w("Country")}</label><CountryPick list={COUNTRIES} value={country} onChange={setCountry} labelledBy="d-country" /></div>
        <div><div className="co-field"><label htmlFor="d-city">{w("Town or city")}</label><input {...input("city")} autoComplete="address-level2" maxLength={80} defaultValue={me.city ?? ""} /></div>{err("city")}</div>
      </div>
      <div className="co-field ac-phone"><label htmlFor="d-phone">{w("Phone number")}</label><span aria-hidden="true">{dial}</span><input {...input("phone")} type="tel" inputMode="tel" autoComplete="tel" maxLength={24} defaultValue={shown} /></div>{err("phone")}
      <button className="btn" aria-disabled={busy}>{busy ? w("Saving") : save}</button>
      {onCancel && <button type="button" className="link" onClick={onCancel}>{w("Cancel")}</button>}
      <p className="co-err" role="alert">{errors.all}</p>
    </form>
  );
}
