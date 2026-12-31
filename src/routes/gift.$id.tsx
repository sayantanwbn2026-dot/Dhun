import { useEffect, useState, type FormEvent } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { SHOP } from "@/config";
import { Ask } from "@/chat/Ask";
import { Name } from "@/components/ui/Name";
import { ask, send } from "@/shop/api";
import type { GiftView } from "@/server/gift.server";
import { GotIt } from "@/shop/After";
import { emailProblem, tidy } from "@/shop/email";
import { planOf } from "@/shop/money";
import { Bought, floodOf } from "@/shop/Side";
import { w } from "@/content/say";

/** What a buyer sends to someone else: their note, and how to switch Premium on. */
export const Route = createFileRoute("/gift/$id")({
  head: () => ({ meta: [{ title: w("A gift for you | {brand}", { brand: SHOP.brand }) }, { name: "robots", content: "noindex" }, { name: "referrer", content: "no-referrer" }] }),
  component: Page,
});
const day = (d: Date | string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(d));

function Page() {
  const { id } = Route.useParams(), [key, setKey] = useState(""), [g, setG] = useState<GiftView | null>(null), [is, setIs] = useState<"wait" | "here" | "gone" | "down">("wait"), [said, setSaid] = useState("");
  useEffect(() => {
    // The key stays behind the #, which browsers never send anywhere.
    const k = (new URLSearchParams(location.hash.slice(1)).get("k") ?? "").slice(0, 100);
    let off = false, timer = 0;
    setKey(k); setIs("wait");
    const look = async () => {
      const r = await ask(`/api/gift/${id}`, { headers: { "x-order-key": k }, signal: AbortSignal.timeout(8000) }).catch(() => null), v = r?.ok ? ((await r.json()) as GiftView) : null;
      if (off) return;
      if (v) { setG(v); setIs("here"); } else setIs((was) => (was === "here" ? was : r?.status === 404 ? "gone" : "down"));
      if (v?.is === "soon" || (!v && r?.status !== 404)) timer = window.setTimeout(look, 15_000);
    };
    void look();
    return () => { off = true; clearTimeout(timer); };
  }, [id]);
  const plan = g?.plan ?? SHOP.defaultPlan;
  const tell = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setSaid("");
    const email = tidy(String(new FormData(e.currentTarget).get("email") ?? "")), bad = emailProblem(email);
    if (bad) return setSaid(bad);
    const r = await send(`/api/gift/${id}`, { key, email }).catch(() => null);
    if (r?.status === 200) setG(r.body as GiftView); else setSaid(w("We couldn't reach the shop. Try again."));
  };
  return (
    <main className="co-page">
      <div className="co co-order" style={floodOf(plan)}>
        <Link className="bar-logo co-logo" to="/" aria-label={w("{brand}, front page", { brand: SHOP.brand })}><Name /></Link>
        <header className="co-bar"><h1>{w("A gift")}</h1><Link className="co-close" to="/">{w("Front page")}</Link></header>
        <Bought plan={plan} words={[w("this is"), w("Yours")]} />
        <div className="co-main">
          {is === "wait" ? <p className="os-say" role="status">{w("One moment")}</p>
            : is !== "here" || !g ? <div className="os"><h2 className="title">{is === "gone" ? w("This gift can't be opened") : w("We couldn't reach the shop")}</h2><p className="os-say">{is === "gone" ? w("The link may be cut off or switched off. Ask the person who sent it for the whole link.") : w("Leave this page open. It tries again by itself.")}</p></div>
            : g.is === "off" ? <div className="os"><h2 className="title">{w("This gift isn't running any more")}</h2><p className="os-say">{w("Ask the person who sent it.")}</p></div>
            : (
              <div className="os">
                <h2 className="title">{g.to ? w("{name}, you've got {plan} of Spotify Premium", { name: g.to, plan: planOf(plan).label }) : w("You've got {plan} of Spotify Premium", { plan: planOf(plan).label })}</h2>
                {(g.note || g.from) && <blockquote className="gift-note">{g.note && <p>{g.note}</p>}{g.from && <footer>{w("From {name}", { name: g.from })}</footer>}</blockquote>}
                {g.is === "ready" ? <GotIt by={g.by} secret={g.secret} /> : g.needsAccount ? (
                  <form className="os-form" onSubmit={(e) => void tell(e)} noValidate>
                    <div className="co-field"><label htmlFor="gift-account">{w("Which email is on your Spotify account?")}</label><input id="gift-account" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="off" spellCheck={false} /></div>
                    <button className="btn">{w("Send it")}</button>
                    <p>{w("We will never ask for your password. If someone does, it is not us.")}</p>
                  </form>
                ) : <p className="os-say os-rest">{w("We're getting it ready. Keep this link and open it again later.")}</p>}
                {g.endsAt && <p className="os-say">{w("Your plan ends on {date}.", { date: day(g.endsAt) })} {w("It won't renew by itself.")}</p>}
                <p className="co-err" role="alert">{said}</p>
                <div className="os-acts"><Link className="link" to="/guides">{w("Guides")}</Link><Ask about={w("About the gift {id}: ", { id })}>{w("Get help")}</Ask></div>
                <p className="os-say">{w("{brand} is an independent reseller. Not affiliated with Spotify.", { brand: SHOP.brand })}</p>
              </div>
            )}
        </div>
      </div>
    </main>
  );
}
