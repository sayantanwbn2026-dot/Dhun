import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "@tanstack/react-router";
import { CONFIG, PLAN_IDS } from "@/config";
import { Ask } from "@/chat/Ask";
import { Tracks } from "@/components/sections/Questions";
import { Go } from "@/content/Go";
import { useSay, w } from "@/content/say";
import { content, pathOf } from "@/content/store";
import { find, gather, like } from "@/lib/answers";
import { findCountries } from "@/lib/countries";
import { REGIONS, aMonth, money, usd } from "@/lib/pricing";
import { closeSearch } from "@/lib/siteSearch";
import { BuyLink } from "./BuyButton";
import { Pop } from "./Pop";
import { Glass } from "./SearchHost";

/** Pages, plans, prices and answers in one list. It looks through words that are already in the browser, so nothing typed here is sent anywhere. */
export default function SiteSearch() {
  const say = useSay(), [q, setQ] = useState(""), term = q.trim(), list = useRef<HTMLDivElement>(null);
  const pages = useMemo(() => {
    const named = new Map([...content.site.links, ...content.site.foot.one, ...content.site.foot.two].map((l) => [l.to, say(l.label)]));
    const all = Object.entries(content.pages).filter(([n, p]) => p.find && n !== "home").map(([n, p]) => ({ to: pathOf(n), name: named.get(pathOf(n)) ?? p.name, text: say(p.text) }));
    const order = [...named.keys()], at = (to: string) => { const i = order.indexOf(to); return i < 0 ? 99 : i; };
    return all.sort((a, b) => at(a.to) - at(b.to));
  }, [say]);
  const answers = useMemo(() => gather(content.pages, say), [say]);
  const hit = useMemo(() => {
    if (!term) return { pages, plans: [], places: [], answers: [] };
    const near = findCountries(term).map((c) => c.code);
    const named = like(pages, term, (p) => [p.name, p.text]).slice(0, 3);
    return {
      pages: named,
      plans: like(PLAN_IDS.map((id) => CONFIG.plans[id]), term, (p) => [`${p.label} ${p.adj} ${p.months} buy get plan price cost ${p.months === 12 ? "year yearly annual" : ""}`, ""]),
      places: term.length > 1 ? REGIONS.filter((r) => near.includes(r.code)).sort((a, b) => near.indexOf(a.code) - near.indexOf(b.code)).slice(0, 2) : [],
      answers: find(answers, term, 6).filter((a) => !named.some((p) => p.name === a.q)).slice(0, 5), // a page already listed isn't listed again
    };
  }, [term, pages, answers]);
  const some = hit.pages.length + hit.plans.length + hit.places.length + hit.answers.length;
  // Up and down walk through everything that can be pressed, from the box and back to it.
  const walk = (e: KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const all = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>("input, .find-list a, .find-list button")], i = all.indexOf(document.activeElement as HTMLElement), next = all[i + (e.key === "ArrowDown" ? 1 : -1)];
    if (next) { e.preventDefault(); next.focus(); }
  };
  return (
    <Pop className="find-pop" onClose={closeSearch} title={<><h2 id="pop-title" className="sr-only">{w("Search")}</h2>
      <label className="find-box"><Glass /><input autoFocus type="search" aria-label={w("Search")} placeholder={w("Pages, answers, countries")} value={q} onChange={(e) => { setQ(e.target.value); list.current?.scrollTo(0, 0); }} autoComplete="off" spellCheck={false} enterKeyHint="search"
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); list.current?.querySelector<HTMLElement>("a, button")?.click(); } if (e.key === "ArrowDown") { e.preventDefault(); list.current?.querySelector<HTMLElement>("a, button")?.focus(); } }} /></label></>}>
      <div className="find-list" ref={list} onKeyDown={walk} onClick={(e) => { if ((e.target as Element).closest("a")) closeSearch(); }}>
        <p className="sr-only" role="status">{term && (some ? w("{n} found", { n: some }) : w("Nothing found"))}</p>
        {hit.plans.length > 0 && <ul aria-label={w("Plans")}>{hit.plans.map((p) => <li key={p.id}><BuyLink plan={p.id} className="find-row"><span>{w("Get {plan}", { plan: p.label })}<small>{w("{price} a month", { price: usd(aMonth(p.usd, p.months)) })}</small></span><b>{usd(p.usd)}</b></BuyLink></li>)}</ul>}
        {hit.places.length > 0 && <ul aria-label={w("Countries")}>{hit.places.map((r) => <li key={r.code}><Link className="find-row" to="/prices" search={(s: object) => ({ ...s, from: r.code })}><span>{w("Spotify in {country}", { country: r.name })}<small>{w("{price} a month", { price: usd(r.usd) })}</small></span><b>{money(r.monthly, r.currency)}</b></Link></li>)}</ul>}
        {hit.pages.length > 0 && <ul aria-label={w("Pages")} data-all={!term || undefined}>{hit.pages.map((p) => <li key={p.to}><Go className="find-row" to={p.to}><span>{p.name}{term && <small>{p.text}</small>}</span></Go></li>)}</ul>}
        {hit.answers.length > 0 && <div className="questions find-answers"><Tracks key={term} items={hit.answers.map((h) => ({ q: h.q, a: h.a, more: <p className="answers-from"><Go className="link" to={h.to}>{w("From {page}", { page: say(h.page) })}</Go></p> }))} /></div>}
        {term && !some && <p className="find-none">{w("Nothing found for that.")} <span onClick={closeSearch}><Ask about={term}>{w("Write to us")}</Ask></span></p>}
      </div>
    </Pop>
  );
}
