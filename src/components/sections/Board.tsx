import { useEffect, useMemo, useRef, useState } from "react";
import { CONFIG } from "@/config";
import { BuyLink } from "@/components/ui/BuyButton";
import { Frame } from "@/components/ui/Frame";
import { Glass } from "@/components/ui/SearchHost";
import { useHeading } from "@/content/look";
import { Rich } from "@/content/rich";
import { useSay, w } from "@/content/say";
import type { Values } from "@/content/types";
import { findCountries } from "@/lib/countries";
import { INDIA, REGIONS, aMonth, money, percent, usd } from "@/lib/pricing";
import { useShop } from "@/lib/shop";
import { tick } from "@/lib/sound";

/** What Spotify asks for one month in every country there is a price for, next to ours. Press one and it becomes your country everywhere on the site. */
export function Board({ v }: { v: Values }) {
  const H = useHeading(), say = useSay(), { plan, region, quote: q, setRegion } = useShop(), [term, setTerm] = useState(""), [az, setAz] = useState(false), [open, setOpen] = useState<string | null>(null), box = useRef<HTMLInputElement>(null);
  useEffect(() => { if (box.current?.value) setTerm(box.current.value); }, []); // typed before the page was ready
  const typed = term.trim(), best = CONFIG.plans.yearly, ours = aMonth(best.usd, best.months), top = Math.max(ours, ...REGIONS.map((r) => r.usd));
  const rows = useMemo(() => {
    const near = typed ? findCountries(typed).map((c) => c.code) : null, own = typed.toLowerCase();
    const all = REGIONS.filter((r) => !near || near.includes(r.code) || r.name.toLowerCase().includes(own));
    return near ? all.sort((a, b) => near.indexOf(a.code) - near.indexOf(b.code)) : az ? all.sort((a, b) => a.name.localeCompare(b.name)) : all;
  }, [typed, az]);
  const other = typed && !rows.length ? findCountries(typed)[0] : undefined;
  const bar = (n: number) => ({ "--far": n / top }) as React.CSSProperties;
  return (
    <Frame label={say(v.title) || w("Prices by country")} rules="2" className="gb board">
      <div className="cols">
        <div className="ab board-side">
          <div className="gb-say">{v.title && <H className="head">{say(v.title)}</H>}{v.text && <div className="lead"><Rich text={say(v.text)} /></div>}</div>
          <div className="board-tools" role="search">
            <label className="find-box"><Glass /><input ref={box} type="search" aria-label={say(v.label) || w("Find your country")} placeholder={say(v.label)} value={term} onChange={(e) => setTerm(e.target.value)} autoComplete="off" spellCheck={false} enterKeyHint="search" /></label>
            <fieldset className="board-sort" disabled={!!typed}><legend className="sr-only">{w("Order of the list")}</legend>{[say(v.dear), say(v.az)].map((t, i) => <label key={i} data-on={az === !!i || undefined}><input type="radio" name="board-sort" checked={az === !!i} onChange={() => { tick(1); setAz(!!i); }} />{t}</label>)}</fieldset>
          </div>
        </div>
        <div className="cd">
          <p className="sr-only" role="status">{typed && w("{n} found", { n: rows.length })}</p>
          <p className="board-ours"><span>{say(v.ours)}</span><b>{usd(ours)}</b><i style={bar(ours)} aria-hidden="true" /></p>
          <ol className="board-list">
            {rows.map((r) => { const mine = r.code === region.code, on = open === r.code; return (
              <li key={r.code} data-mine={mine || undefined}>
                <button type="button" aria-expanded={on} onClick={() => { tick(1); setOpen(on ? null : r.code); if (!mine) setRegion(r.code); }}>
                  <span>{r.name}{mine && <small>{w("Your country")}</small>}</span><span>{money(r.monthly, r.currency)}{r.currency !== "USD" && <small>{w("about {usd}", { usd: usd(r.usd) })}</small>}</span><i style={bar(r.usd)} aria-hidden="true" />
                </button>
                {on && mine && <div className="board-more"><p>{q.saved > 0 ? w("{plan} there costs {home}. Here it's {price}, so you keep {saving} ({percent}).", { plan: q.plan.label, home: q.fmt(q.home), price: usd(q.plan.usd), saving: q.fmt(q.saved), percent: percent(q.savedPercent) }) : w("Spotify costs less there than here.")}</p>{q.saved > 0 && <BuyLink plan={plan}>{say(v.button)}</BuyLink>}</div>}
              </li>
            ); })}
            {!typed && <li className="board-india"><p><span>{INDIA.name}<small>{say(v.india)}</small></span><span>{money(INDIA.monthly, INDIA.currency)}<small>{w("about {usd}", { usd: usd(INDIA.usd) })}</small></span><i style={bar(INDIA.usd)} aria-hidden="true" /></p></li>}
          </ol>
          {typed && !rows.length && <p className="board-none">{other ? w("We don't have Spotify's price for {country} yet. Ours is the same everywhere.", { country: other.name }) : w("We don't know a country called that.")}</p>}
          {v.note && <p className="quiet board-note">{say(v.note)}</p>}
        </div>
      </div>
    </Frame>
  );
}
