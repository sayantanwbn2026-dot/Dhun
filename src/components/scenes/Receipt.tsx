import { useState } from "react";
import { CONFIG } from "@/config";
import { CountryPick } from "@/components/ui/CountryPick";
import { Frame } from "@/components/ui/Frame";
import { useHeading } from "@/content/look";
import { useSay, w } from "@/content/say";
import type { Values } from "@/content/types";
import { percent, usd } from "@/lib/pricing";
import { useShop } from "@/lib/shop";
import { dayOf, useToday } from "@/lib/term";
import { barAt, receiptPicture } from "./receiptPicture";

const BARS = Array.from({ length: 72 }, (_, i) => { const h = barAt(i / 72) * 100; return `M${i} ${(100 - h).toFixed(1)}h.5v${h.toFixed(1)}h-.5z`; }).join("");

/** What you save, printed by a till as the page scrolls: the slot waits at the foot of the screen and the paper
 *  is the page itself, coming out of it. It can be kept as a picture or sent to a friend. */
export function Receipt({ v }: { v: Values }) {
  const H = useHeading(), say = useSay(), { plan, region, setRegion, quote: q } = useShop(), today = useToday();
  const [note, setNote] = useState(""), dollars = region.currency === "USD";
  const lines = {
    brand: CONFIG.brand, date: today ? dayOf(today) : "", what: say(v.what),
    rows: [{ label: say(v.home), price: q.fmt(q.home) }, { label: say(v.ours), price: usd(q.plan.usd) }],
    keep: dollars ? say(v.keep) : say(v.nearly), kept: q.fmt(q.saved), less: say(v.less, { percent: percent(q.savedPercent) }), small: dollars ? say(v.small) : `${say(v.small)} ${w("Dollars turned into {currency} at that day's rate.", { currency: region.currency })}`,
  };
  if (!Number.isFinite(q.saved) || q.saved <= 0) return null;

  const picture = async () => new File([await receiptPicture({ ...lines, site: location.host, note: w("Independent reseller. Not affiliated with Spotify.") })], `${CONFIG.brand.toLowerCase()}-${q.plan.months}-${region.code.toLowerCase()}.png`, { type: "image/png" });
  const link = () => `${location.origin}/plans?plan=${plan}&from=${region.code}`;
  const save = async () => {
    try {
      const file = await picture(), url = URL.createObjectURL(file), a = document.createElement("a");
      a.href = url; a.download = file.name; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setNote(w("Saved to your downloads."));
    } catch { setNote(w("Your browser couldn't make the picture.")); }
  };
  const share = async () => {
    const text = say(v.words, { home: q.fmt(q.home), price: usd(q.plan.usd) }), url = link();
    try {
      const file = await picture().catch(() => null), all = file ? { files: [file], text, url } : { text, url };
      if (navigator.canShare?.(all)) await navigator.share(all);
      else if (navigator.canShare?.({ text, url })) await navigator.share({ text, url });
      else { await navigator.clipboard.writeText(`${text} ${url}`); setNote(w("Copied. Paste it wherever you like.")); }
    } catch (e) { if ((e as Error).name !== "AbortError") setNote(url); }
  };
  return (
    <Frame label={say(v.title)} rules="2" className="till">
      <div className="till-in">
        <div className="till-say">
          <H className="head">{say(v.title)}</H>
          {v.text && <p className="lead">{say(v.text)}</p>}
          <div className="till-pick"><span id="till-country" className="quiet">{say(v.pick)}</span><CountryPick className="select" labelledBy="till-country" value={region.code} onChange={setRegion} /></div>
          <div className="gb-btns"><button type="button" className="btn" onClick={share}>{say(v.share)}</button><button type="button" className="btn btn-line" onClick={save}>{say(v.save)}</button></div>
          <p className="till-note quiet" role="status">{note}</p>
        </div>
        <div className="till-well">
          <div className="till-paper">
            <p className="till-top"><b>{lines.brand}</b><span>{lines.date}</span></p>
            <p className="till-what">{lines.what}</p>
            <dl>{lines.rows.map((r, i) => <div key={i}><dt>{r.label}</dt><dd>{r.price}</dd></div>)}</dl>
            <div className="till-keep"><p>{lines.keep}</p><p className="till-sum">{lines.kept}</p><p className="quiet">{lines.less}</p></div>
            <p className="till-small">{lines.small}</p>
            <svg viewBox="0 0 71.5 100" preserveAspectRatio="none" aria-hidden="true"><path d={BARS} /></svg>
          </div>
          <span className="till-slot" aria-hidden="true" />
        </div>
      </div>
    </Frame>
  );
}
