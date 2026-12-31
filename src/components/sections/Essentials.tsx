import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Ask } from "@/chat/Ask";
import { Frame } from "@/components/ui/Frame";
import { BuyLink } from "@/components/ui/BuyButton";
import { Go } from "@/content/Go";
import { useHeading, useSubheading } from "@/content/look";
import { Rich } from "@/content/rich";
import { useSay, w } from "@/content/say";
import { content } from "@/content/store";
import type { Values } from "@/content/types";
import { useShop } from "@/lib/shop";
import { find, gather } from "@/lib/answers";
import type { Said } from "@/server/reviews.server";
import { planOf } from "@/shop/money";
import { Stars } from "@/shop/Stars";
import { Tracks } from "./Questions";

/** Two to four short promises, one in each column. */
export function Promises({ v }: { v: Values }) {
  const say = useSay();
  if (!v.items.length) return null;
  return (
    <Frame label={say(v.title) || w("Promises")} rules="123" className="promises">
      <ul className="cols" data-n={v.items.length}>{v.items.map((p: { title: string; text: string }, i: number) => <li key={i} className={"abcd"[i]}><p>{say(p.title)}</p>{p.text && <p className="quiet">{say(p.text)}</p>}</li>)}</ul>
    </Frame>
  );
}

/* ---------- will it work for you ---------- */
type Option = { label: string; is: "yes" | "first" | "no"; text: string };
export function Fit({ v }: { v: Values }) {
  const H = useHeading(), say = useSay(), { plan } = useShop(), id = useId(), [picked, setPicked] = useState<Record<number, number>>({});
  const items = v.items as { q: string; options: Option[] }[], got = items.map((it, i) => it.options[picked[i]]);
  const is = got.some((o) => o?.is === "no") ? "no" : got.some((o) => !o) ? null : got.some((o) => o.is === "first") ? "first" : "yes";
  return (
    <Frame label={say(v.title) || w("Will it work for you?")} rules="2" className="gb fit">
      <div className="cols">
        <div className="ab gb-say">{v.title && <H className="head">{say(v.title)}</H>}{v.text && <div className="lead"><Rich text={say(v.text)} /></div>}</div>
        <div className="cd fit-asks">
          {items.map((it, i) => (
            <fieldset key={i}>
              <legend className="title">{say(it.q)}</legend>
              <div className="fit-picks" data-n={it.options.length}>{it.options.map((o, n) => <label key={n} data-on={picked[i] === n || undefined}><input type="radio" name={`${id}${i}`} checked={picked[i] === n} onChange={() => setPicked({ ...picked, [i]: n })} /><span>{say(o.label)}</span></label>)}</div>
              <p className="fit-says" role="status" data-is={got[i]?.is}>{got[i] && say(got[i].text)}</p>
            </fieldset>
          ))}
          <div className="fit-end" data-is={is ?? undefined}>
            <p className="title" role="status">{is && say(v[is])}</p>
            {(is === "yes" || is === "first") && v.button && <BuyLink plan={plan}>{say(v.button)}</BuyLink>}
          </div>
        </div>
      </div>
    </Frame>
  );
}

/* ---------- search the answers ---------- */
export function Answers({ v }: { v: Values }) {
  const H = useHeading(), say = useSay(), id = useId(), box = useRef<HTMLInputElement>(null), [q, setQ] = useState(""), all = useMemo(() => gather(content.pages, say), [say]);
  const term = q.trim(), hits = useMemo(() => find(all, term), [all, term]);
  return (
    <Frame label={say(v.title) || w("Search the answers")} rules="2" className="gb answers">
      <div className="cols">
        <H className="head ab">{say(v.title)}</H>
        <div className="cd" role="search">
          <div className="answers-box"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" /></svg>
            <input ref={box} id={id} type="search" aria-label={say(v.label)} placeholder={say(v.label)} value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" spellCheck={false} enterKeyHint="search" /></div>
          {!term && v.tries.length > 0 && <p className="answers-tries">{v.tries.map((t: { text: string }, i: number) => <button key={i} type="button" onClick={() => { setQ(say(t.text)); box.current?.focus(); }}>{say(t.text)}</button>)}</p>}
          <p className="sr-only" role="status">{term && (hits.length ? w("{n} answers", { n: hits.length }) : say(v.none))}</p>
          {term && (hits.length ? <div className="questions answers-hits"><Tracks key={term} items={hits.map((h) => ({ q: h.q, a: h.a, more: <p className="answers-from"><Go className="link" to={h.to}>{w("From {page}", { page: say(h.page) })}</Go></p> }))} /></div>
            : <p className="answers-none">{say(v.none)} <Ask about={term}>{w("Write to us")}</Ask></p>)}
        </div>
      </div>
    </Frame>
  );
}

/* ---------- reviews ---------- */
let asked: Promise<Said | null> | null = null;
const reviews = () => (asked ??= fetch("/api/reviews").then((r) => (r.ok ? (r.json() as Promise<Said>) : null)).catch(() => { asked = null; return null; }));
/** Takes no room until there is something true to show. */
export function Reviews({ v }: { v: Values }) {
  const H = useHeading(), S = useSubheading(), say = useSay(), mark = useRef<HTMLDivElement>(null), [d, setD] = useState<Said | null>(null), [n, setN] = useState(4), [editing, setEditing] = useState(false);
  useEffect(() => {
    setEditing(location.pathname === "/preview");
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); void reviews().then(setD); } }, { rootMargin: "1200px 0px" });
    io.observe(mark.current!);
    return () => io.disconnect();
  }, []);
  if (!d?.n && !editing) return <div ref={mark} aria-hidden="true" />;
  return (
    <Frame label={say(v.title) || w("Reviews")} rules="2" className="gb reviews">
      <div className="cols">
        <div className="ab gb-say">
          {v.title && <H className="head">{say(v.title)}</H>}
          {d?.n ? <p className="reviews-sum"><b>{d.average.toFixed(1)}</b><span><Stars n={d.average} /><span className="quiet">{w(d.n === 1 ? "out of 5, from {n} buyer" : "out of 5, from {n} buyers", { n: d.n })}</span></span></p> : null}
          {v.text && <div className="lead"><Rich text={say(v.text)} /></div>}
          {d?.practice && <p className="quiet">{w("These came from practice orders.")}</p>}
        </div>
        <div className="cd">
          {d?.n ? <ul className="reviews-list">{d.list.slice(0, n).map((r, i) => (
            <li key={i}><Stars n={r.stars} /><S className="reviews-by">{r.name || w("A buyer")}<span className="quiet">{w("{plan}, {month}", { plan: planOf(r.plan).label, month: new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(new Date(r.at)) })}</span></S>{r.text && <p>{r.text}</p>}</li>))}</ul>
            : <p className="quiet">{w("Nobody has written one yet, so visitors don't see this section.")}</p>}
          {d && d.list.length > n && <button type="button" className="btn btn-line" onClick={() => setN(n + 8)}>{say(v.more) || w("Show more")}</button>}
        </div>
      </div>
    </Frame>
  );
}
