import { Ask } from "@/chat/Ask";
import { Suspense, lazy, useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { CONFIG, SHOP, takesCards, type PlanId } from "@/config";
import { Name } from "@/components/ui/Name";
import { Odometer } from "@/components/ui/Odometer";
import { useShop } from "@/lib/shop";
import { useLastDay } from "@/lib/term";
import { getOrder, send, type OrderView, type Ref } from "./api";
import { useMe } from "@/lib/me";
import { emailProblem, meant, tidy } from "./email";
import { perMonth, planOf, price } from "./money";
import { OrderStatus } from "./OrderStatus";
import { Bought, Sleeve, floodOf, wordsFor } from "./Side";
import { loadProvider } from "./pay";
import { HOWS, script, type How } from "./pay/script";
import type { CardField, MountedFields } from "./pay/types";
import { COINS, type Chain, type CoinId } from "./pay/coins";
import { measure, shopUi } from "./ui";
import { CoinMark, Working } from "./ui-bits";
import { k, parts, w } from "@/content/say";

const PayCrypto = lazy(() => import("./Crypto").then((m) => ({ default: m.PayCrypto })));
type Method = "card" | "wallet" | "crypto";
const TEST = SHOP.mode === "test", CUR = SHOP.defaultCurrency;
/** The menu of pretend outcomes: always while developing, and with #try in the address on a preview. */
const tries = () => TEST && (import.meta.env.DEV || location.hash === "#try");
const SAID: Record<string, string> = {
  declined: k("Your bank declined this card. You have not been charged. Try another card."),
  funds: k("Your bank says there are not enough funds. You have not been charged."),
  bank_failed: k("Your bank could not confirm it was you. You have not been charged."),
  bank_closed: k("You closed the bank check. You have not been charged."),
};
const down = (): Problem => ({ text: w("Payments are not working right now. Nothing was sent to your bank. We can write to you once when they do."), notify: true });
type Phase = "choose" | "crypto" | "working" | "checking" | "long" | "placed";
type Problem = { text: string; notify?: true } | null;

/* Kept for the visit only, so closing and coming back loses nothing. */
type Kept = { key: string; email: string; waiting?: Ref; /** The address a wallet has already sent to. */ sent?: string };
const newKey = () => { const b = crypto.getRandomValues(new Uint8Array(24)); return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_"); };
const memory = {
  get(): Kept { try { const k = JSON.parse(sessionStorage.getItem("checkout") ?? "null") as Kept | null; if (k?.key) return k; } catch { /* storage is off or damaged */ } return this.set({ key: newKey(), email: "" }); },
  set(k: Kept) { try { sessionStorage.setItem("checkout", JSON.stringify(k)); } catch { last = k; } last = k; return k; },
  patch(p: Partial<Kept>) { return this.set({ ...(last ?? this.get()), ...p }); },
};
let last: Kept | null = null;

export function Checkout({ onClose, page = false }: { onClose: () => void; page?: boolean }) {
  const { plan: planId, setPlan, quote: q } = useShop(), plan = planOf(planId), amount = plan.price[CUR];
  const [phase, setPhase] = useState<Phase>("choose"), [problem, setProblem] = useState<Problem>(null), [order, setOrder] = useState<Ref | null>(null);
  const [wallet, setWallet] = useState<string | null | undefined>(undefined);
  const [errors, setErrors] = useState<Partial<Record<"email" | CardField, string>>>({}), [hint, setHint] = useState<ReturnType<typeof meant>>(null);
  const [gate, setGate] = useState<"open" | "closed">("open"), [changed, setChanged] = useState<string | null>(null), [noted, setNoted] = useState(false);
  const [how, setHow] = useState<How>(script.how), [menu, setMenu] = useState(false);
  const [ways, setWays] = useState({ card: takesCards(), crypto: SHOP.crypto }), [way, setWay] = useState<"card" | "crypto">(takesCards() ? "card" : "crypto"), [coin, setCoin] = useState<CoinId>("usdc"), [chain, setChain] = useState<{ is: Chain; ends: number } | null>(null), [sent, setSent] = useState(false);
  const root = useRef<HTMLDivElement>(null), walletBox = useRef<HTMLDivElement>(null), cardBox = useRef<HTMLDivElement>(null), over = useRef<HTMLDivElement>(null), email = useRef<HTMLInputElement>(null);
  const fields = useRef<MountedFields | null>(null), lock = useRef(false), touched = useRef("nothing"), pressed = useRef(false), timer = useRef<{ hold(v: boolean): void } | null>(null), alive = useRef(true);
  const [seen, setSeen] = useState<OrderView | null>(null), until = useLastDay(plan.months);
  const uid = useId(), total = price(amount, CUR), busy = phase === "working" || phase === "checking";

  // The provider's callbacks outlive a render, so they read the latest of everything from here.
  const live = useRef({ total, start: (_: Method, __: string, ___: string | null) => {} });
  const planNow = useRef(planId); planNow.current = planId;

  useEffect(() => {
    alive.current = true;
    setMenu(tries());
    const kept = memory.get();
    if (email.current && kept.email) email.current.value = kept.email;
    measure("plan_opened", { plan: planNow.current });
    void fetch("/api/shop").then((r) => r.json()).then((s) => { if (!s.open) return setGate("closed"); if (s.down) return setProblem(down()); setWays(s.ways); if (!s.ways.card) setWay("crypto"); }).catch(() => {});
    // A reminder's link carries the last order, so the email is already filled in.
    const renew = /^#renew=([2-9A-Z]{10})\.([\w-]+)$/.exec(location.hash);
    if (renew) { history.replaceState(history.state, "", location.pathname + location.search); void getOrder({ id: renew[1], token: renew[2] }).then((o) => { if (o && email.current && !email.current.value) { email.current.value = o.email; memory.patch({ email: o.email }); } }).catch(() => {}); }
    // The page was reloaded before an answer came. Carry on finding out.
    if (kept.waiting) void find(kept.waiting);
    return () => { alive.current = false; shopUi.set({ locked: false }); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Signed in: their address is already known. They can still change it.
  const { me } = useMe();
  useEffect(() => { if (me && email.current && !email.current.value) { email.current.value = me.email; memory.patch({ email: me.email }); } }, [me]);

  useEffect(() => {
    let gone = false, mounted: MountedFields | null = null;
    // A wallet that isn't ready in a second and a half doesn't get to hold anyone up.
    const late = setTimeout(() => { setWallet((w) => w ?? null); }, 1500);
    void loadProvider().then((p) => gone || !walletBox.current ? null : p.mount({
      wallet: walletBox.current!, card: cardBox.current!, over: over.current!, total: () => live.current.total,
      onWallet: (w) => { measure("method_chosen", { plan: planNow.current, method: "wallet" }); const own = tidy(email.current?.value ?? ""); live.current.start("wallet", own && !emailProblem(own) ? own : w.email, w.label); },
      onWalletReady: (name) => { clearTimeout(late); if (gone) return; setWallet(name); measure("method_shown", { plan: planNow.current, method: name ? "wallet" : "card" }); },
      onField: (f, text) => setErrors((e) => ({ ...e, [f]: text ?? undefined })),
      onBank: (on) => { timer.current?.hold(on); if (on) measure("bank_check_shown", { plan: planNow.current }); },
    })).then((m) => { if (!m) return; if (gone) m.destroy(); else fields.current = mounted = m; }).catch((e) => { console.error(e); setProblem(down()); });
    return () => { gone = true; clearTimeout(late); mounted?.destroy(); fields.current = null; };
  }, [how === "nowallet"]);

  const free = () => { lock.current = false; shopUi.set({ locked: false }); };
  const stop = (p: Problem) => { free(); if (!alive.current) return; setPhase("choose"); setProblem(p); requestAnimationFrame(() => root.current?.querySelector(".co-problem")?.scrollIntoView({ block: "center" })); };
  const placed = (o: Ref, method: Method) => { measure("paid", { plan: planNow.current, method }); memory.set({ key: newKey(), email: memory.get().email }); free(); if (!alive.current) return; setOrder(o); setPhase("placed"); };
  const refused = (reason: string, method: Method) => {
    memory.patch({ waiting: undefined }); measure("declined", { plan: planNow.current, method, reason });
    if (reason !== "bank_closed") setHint(null);
    stop({ text: w(SAID[reason] ?? SAID.declined) });
  };
  /** Shows where to send it. Closing is fine from here on: the money finds the order by itself. */
  const showChain = (o: Ref, c: Chain) => {
    free(); if (!alive.current) return;
    const ends = Date.now() + (c.left ?? 0);
    setOrder(o); setProblem(null); setWay("crypto"); setCoin(c.coin); setSent(memory.get().sent === (c.sample ?? c.address));
    // The same answer again is not a new screen.
    setChain((old) => (old && old.is.address === c.address && old.is.sample === c.sample && old.is.state === c.state && old.is.got === c.got ? old : { is: c, ends }));
    setPhase("crypto");
  };

  /** Sent, and no answer. Ask our own server until it knows, and never say what isn't certain. */
  async function find(o: Ref, method: Method = "card") {
    lock.current = true; setOrder(o); setPhase("checking"); setProblem(null);
    shopUi.set({ locked: true });
    for (let i = 0; i < 30 && alive.current; i++) {
      const v = await getOrder(o).catch(() => null);
      if (v?.paidAt) return placed(o, v.coin ? "crypto" : method);
      if (v?.chain?.amount) return showChain(o, v.chain);
      if (v?.status === "failed") return refused(v.reason ?? "declined", method);
      if (v?.status === "expired") { memory.set({ key: newKey(), email: memory.get().email }); return stop({ text: w("This payment was never finished, and it has been closed. You can start again.") }); }
      await new Promise((r) => setTimeout(r, 2000));
    }
    shopUi.set({ locked: false });
    if (alive.current) setPhase("long");
  }

  async function start(method: Method, to: string, label: string | null, again = false): Promise<void> {
    if (lock.current && !again) return;
    lock.current = true; shopUi.set({ locked: true });
    setPhase("working"); setProblem(null); setChanged(null);
    // Once a visit, so a second try after a declined card isn't counted as another buyer.
    if (!pressed.current) { pressed.current = true; measure("pay_pressed", { plan: planId, method }); }
    if (!navigator.onLine) return stop({ text: w("You are offline. Your details are still here.") });
    const kept = memory.patch(method === "wallet" ? {} : { email: to }), safe = method === "crypto" ? w("Nothing was sent.") : w("Nothing was sent to your bank.");
    let r: { status: number; body: any };
    try { r = await send("/api/checkout", { plan: planId, currency: CUR, email: to, key: kept.key, ...(method === "crypto" && { coin }) }); } catch { return stop({ text: `${w("We couldn't reach the shop.")} ${safe} ${w("Your details are still here.")}` }); }
    const b = r.body;
    if (!b.ok) switch (b.error) {
      case "paid": return placed({ id: b.id, token: b.token }, method);
      case "checking": return find({ id: b.id, token: b.token }, method);
      case "restart": memory.set({ key: newKey(), email: memory.get().email }); return again ? stop({ text: `${w("Something went wrong here.")} ${safe} ${w("Try once more.")}` }) : start(method, to, label, true);
      case "busy": return stop({ text: `${w("That was a lot of tries.")} ${safe} ${w("Wait ten minutes, then try again.")}` });
      case "closed": setGate("closed"); return stop(null);
      case "coin": return stop({ text: w("This coin can't be used for this amount. Nothing was sent. Pick another one.") });
      case "down": return stop(method === "crypto" ? { text: ways.card ? w("Crypto isn't working right now. Nothing was sent. Try again in a minute, or pay another way.") : w("Crypto isn't working right now. Nothing was sent. Try again in a minute.") } : down());
      default: return stop({ text: `${w("Something went wrong here.")} ${safe} ${w("Try once more.")}` });
    }
    const o = { id: b.id as string, token: b.token as string };
    // The page may be older than the price. Nobody pays a number they haven't seen.
    if (b.amount !== amount || b.currency !== CUR) { setChanged(price(b.amount, b.currency)); return stop({ text: w("The price is now {price}. Reload the page to continue.", { price: price(b.amount, b.currency) }) }); }
    setOrder(o); memory.patch({ waiting: o, sent: undefined });
    if (method === "crypto") { if (!b.chain) return find(o, method); setChain(null); return showChain(o, b.chain); }
    const result = await Promise.race([
      fields.current!.confirm(b.clientToken, label),
      new Promise<{ status: "unknown" }>((done) => { let id = 0; const hold = (v: boolean) => { clearTimeout(id); if (!v) id = window.setTimeout(() => done({ status: "unknown" }), 10_000); }; hold(false); timer.current = { hold }; }),
    ]);
    timer.current?.hold(true); timer.current = null;
    if (result.status === "succeeded") return placed(o, method);
    if (result.status === "failed") return refused(result.reason, method);
    if (result.status === "closed") { memory.patch({ waiting: undefined }); return stop(null); }
    return find(o, method);
  }
  live.current = { total, start };

  /** While the address is on screen: ask our own server whether anything has arrived. */
  const look = useCallback(async () => {
    const o = memory.get().waiting;
    if (!o || !alive.current) return;
    const v = await getOrder(o).catch(() => null);
    if (!v || !alive.current || memory.get().waiting?.id !== o.id) return;
    if (v.paidAt) placed(o, "crypto");
    else if (v.chain?.amount) showChain(o, v.chain);
    // Their time was up. The amount on screen says so too, and money that still comes is still found.
    else if (v.status === "failed" || v.status === "expired") setChain((c) => (c && !c.is.state ? { ...c, ends: 0 } : c));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (phase !== "crypto") return;
    let id = 0, off = false;
    const round = () => { id = window.setTimeout(() => void look().finally(() => { if (!off) round(); }), 4000); };
    const back = () => { if (!document.hidden) void look(); };
    round(); document.addEventListener("visibilitychange", back);
    return () => { off = true; clearTimeout(id); document.removeEventListener("visibilitychange", back); };
  }, [phase, look]);

  const checkEmail = () => {
    const el = email.current!, v = tidy(el.value), bad = emailProblem(v);
    el.value = v; setErrors((e) => ({ ...e, email: bad ?? undefined })); setHint(bad ? null : meant(v));
    if (!bad) memory.patch({ email: v });
    return bad ? null : v;
  };
  const pressPay = (e: FormEvent) => {
    e.preventDefault();
    if (lock.current || (way === "card" && !fields.current)) return;
    const to = checkEmail();
    if (!to) { email.current!.focus(); return; }
    if (way === "crypto") return void start("crypto", to, null);
    const bad = fields.current!.check();
    if (bad) { setErrors((x) => ({ ...x, [bad.field]: bad.problem })); fields.current!.focus(bad.field); return; }
    void start("card", to, null);
  };
  const close = () => { if (shopUi.locked) return; if (phase !== "placed") measure("closed", { plan: planId, reason: touched.current }); onClose(); };

  const err = (f: "email" | CardField) => <p className="co-err" id={`co-err-${f}`} role={errors[f] ? "alert" : undefined}>{errors[f]}</p>;
  const notify = () => { const to = checkEmail(); if (!to) { email.current!.focus(); return; } void send("/api/notify", { email: to }).then(() => setNoted(true)).catch(() => {}); };
  const writeToMe = noted ? <p>{w("Done. We will write to you once.")}</p> : <button type="button" className="btn btn-line" onClick={notify}>{w("Email me when it works")}</button>;
  /* Only what has been filled in shows. A real shop can't open with any of it missing (see missing() in env.server.ts). */
  const facts: [string, ReactNode][] = [
    [w("Delivery"), SHOP.delivery.promise && w("{delivery}, by email.", { delivery: SHOP.delivery.promise })],
    [w("Refunds"), (SHOP.refundLine || SHOP.links.refunds) && <>{SHOP.refundLine} {SHOP.links.refunds && <a className="link" href={SHOP.links.refunds} target="_blank" rel="noopener">{w("How refunds work")}</a>}</>],
    [w("Help"), !SHOP.support.channel ? <Ask>{w("Write to us")}</Ask> : <>{SHOP.support.href ? <a className="link" href={SHOP.support.href} target="_blank" rel="noopener">{SHOP.support.channel}</a> : SHOP.support.channel}{SHOP.support.replyTime && `, ${SHOP.support.replyTime}`}.</>],
    [w("Terms"), SHOP.links.terms && <a className="link" href={SHOP.links.terms} target="_blank" rel="noopener">{w("Read the terms")}</a>],
    [w("Who you're buying from"), w("{name}, an independent reseller. Not affiliated with Spotify.", { name: SHOP.legalName ?? SHOP.brand })],
  ];

  const after = [
    SHOP.renews ? w("You pay here.") : w("You pay once. It doesn't renew."),
    `${w("We email you how to switch it on.")}${SHOP.delivery.promise ? ` ${SHOP.delivery.promise}.` : ""}`,
    w("You press play on your own Spotify account. We never ask for its password."),
  ];
  const done = phase === "placed" && order, waiting = phase === "checking" || (phase === "long" && order);
  const T = page ? "h1" : "h2", S = page ? "h2" : "h3";

  return (
    <div className="co" ref={root} data-phase={phase} style={floodOf(done && seen ? seen.plan : planId)}
      onFocus={(e) => { const t = e.target as HTMLElement; if (t.matches("input:not([type=radio])")) touched.current = t.id.replace(/^card-|.*-email$/, (m) => (m === "card-" ? "" : "email")); }}>
      <Link className="bar-logo co-logo" to="/" aria-label={w("{brand}, front page", { brand: CONFIG.brand })}><Name /></Link>
      <header className="co-bar">
        <T id="co-title">{done ? w("Your order") : w("Checkout")}</T>
        <button type="button" className="co-close" onClick={close} disabled={busy}>{page && !done ? w("Back") : w("Close")}</button>
      </header>

      {done ? <><Bought plan={seen?.plan ?? planId} words={wordsFor(seen, true)} /><div className="co-main"><OrderStatus order={order} fresh page={page} onChange={setSeen} /></div></> : (
        <section className="co-what" aria-label={w("What you're buying")}>
          <div className="co-item">
            <Sleeve plan={planId} />
            <div>
              <S className="title">{w("Spotify Premium, {plan}", { plan: plan.label })}</S>
              <Odometer value={total} className="price co-total" />
              {q.region.currency !== CUR && <p className="co-near">{w("About {here}. Charged in USD.", { here: q.fmt(q.here) })}</p>}
            </div>
          </div>
          <fieldset className="spines co-plans" disabled={phase !== "choose"}>
            <legend className="sr-only">{w("How long do you want Spotify Premium?")}</legend>
            {SHOP.plans.map((p) => {
              const own = p.price[CUR];
              return (
                <label key={p.id} data-on={p.id === planId || undefined}>
                  <input type="radio" name={`${uid}-plan`} value={p.id} checked={p.id === planId} onChange={() => { setPlan(p.id as PlanId); setProblem(null); }} />
                  <span>{p.label}</span>
                  <span>{w("{price} a month", { price: price(own && perMonth(own, p.months), CUR) })}</span>
                  <span>{price(own, CUR)}</span>
                </label>
              );
            })}
          </fieldset>
          <p className="co-until">{until ? w("If it starts today, it plays until {date}.", { date: until }) : "\u00a0"}</p>
        </section>
      )}

      {waiting && (
        <div className="co-main co-wait" role="status">
          {phase === "checking" ? <><p className="title">{w("Checking your payment")}</p><Working /><p>{w("This takes a few seconds. Please don't pay again.")}</p></>
            : <><p className="title">{w("Still checking")}</p><p>{w(memory.get().email ? "This is taking longer than usual. We'll email you at {email} as soon as we know. Please don't pay again." : "This is taking longer than usual. We'll email you as soon as we know. Please don't pay again.", { email: memory.get().email })}</p></>}
        </div>
      )}

      {phase === "crypto" && chain && order && (
        <Suspense fallback={<div className="co-main co-wait"><Working /></div>}>
          <PayCrypto key={chain.is.sample ?? chain.is.address} chain={chain.is} order={order.id} ends={chain.ends} total={total} email={memory.get().email} sent={sent}
            onSent={() => { memory.patch({ sent: chain.is.sample ?? chain.is.address }); setSent(true); }} onLook={() => void look()}
            onBack={() => { memory.patch({ waiting: undefined }); setPhase("choose"); }} onFresh={() => void start("crypto", memory.get().email, null)} />
        </Suspense>
      )}

      {/* Kept in the page while a payment is checked, because the payment company's own fields live in it. */}
      <form className="co-main" onSubmit={pressPay} noValidate hidden={phase !== "choose" && phase !== "working"}>
        <div className="co-part">
          <label className="co-step" htmlFor={`${uid}-email`}>{w("Your email")}</label>
          <div className="co-field co-email">
            <input ref={email} id={`${uid}-email`} type="email" inputMode="email" autoComplete="email" autoCapitalize="off" spellCheck={false} placeholder={w("name@example.com")} aria-invalid={!!errors.email} aria-describedby="co-err-email co-help" readOnly={busy}
              onBlur={(e) => { if (e.target.value) checkEmail(); }} onChange={(e) => { if (errors.email && !emailProblem(tidy(e.target.value))) setErrors((x) => ({ ...x, email: undefined })); if (hint) setHint(null); }} />
          </div>
          {err("email")}
          {hint && <p className="co-err co-hint">{parts(w("Did you mean {address}?"), { address: <button type="button" className="link" onClick={() => { email.current!.value = hint.email; checkEmail(); fields.current?.focus("number"); }}>{hint.domain}</button> })}</p>}
          <p className="co-help" id="co-help" hidden={!!errors.email || !!hint}>{w("We send the steps here. Any address works.")}</p>
        </div>

        <div className="co-part co-pay">
          <p className="co-step">{w("Payment")}{TEST && gate !== "closed" && <span className="co-sample">{way === "card" ? w("Preview: sample card, nothing is charged.") : w("Preview: nothing is charged.")}</span>}</p>
          {gate === "closed" ? <div className="co-soon"><p>{w("Payments aren't open yet.")}</p>{writeToMe}</div> : (
            <>
              <div className="co-methods">
                {ways.card && ways.crypto && (
                  <fieldset className="co-ways" disabled={busy}><legend className="sr-only">{w("How do you want to pay?")}</legend>
                    {(["card", "crypto"] as const).map((x) => <label key={x} data-on={way === x || undefined}><input type="radio" name={`${uid}-way`} checked={way === x} onChange={() => { setWay(x); setProblem(null); if (x === "crypto") measure("method_chosen", { plan: planId, method: "crypto" }); }} /><span>{x === "card" ? w("Card") : w("Crypto")}</span></label>)}
                  </fieldset>
                )}
                {/* The card fields stay in the page: the payment company's own boxes don't survive being taken out. */}
                <div hidden={way !== "card"}>
                  <div className="co-wallet" ref={walletBox} hidden={wallet === null} inert={busy} />
                  {wallet !== null && <p className="co-or"><span>{w("or by card")}</span></p>}
                  <div className="co-fields" ref={cardBox} inert={busy} />
                  {err("number")}{err("expiry")}{err("code")}
                </div>
                {way === "crypto" && (
                  <fieldset className="co-coins" disabled={busy}><legend className="sr-only">{w("Which coin do you want to pay with?")}</legend>
                    {COINS.map((c) => <label key={c.id} data-on={coin === c.id || undefined}><input type="radio" name={`${uid}-coin`} checked={coin === c.id} onChange={() => { setCoin(c.id); setProblem(null); }} /><CoinMark id={c.id} /><span>{c.name}</span><span>{c.name === c.net ? "" : w("on {network}", { network: c.net })}</span></label>)}
                  </fieldset>
                )}
                {problem && (
                  <div className="co-problem" role="alert">
                    <p>{problem.text}</p>
                    {changed && <button type="button" className="btn" onClick={() => location.reload()}>{w("Show {price}", { price: changed })}</button>}
                    {problem.notify && writeToMe}
                  </div>
                )}
                <button type="submit" className="co-go" aria-disabled={busy}>{phase === "working" ? <><span>{way === "crypto" ? w("Getting the address") : w("Confirming")}</span><Working /></> : <span>{way === "crypto" ? w("Continue with {coin}", { coin: COINS.find((c) => c.id === coin)!.name }) : w("Pay {price}", { price: total })}</span>}</button>
                <p className="co-note">{SHOP.earlyEndLine ?? w("Spotify can end plans used outside their country. If yours stops early, we refund the time you didn't get.")}</p>
              </div>
              <div className="co-overs" ref={over} />
            </>
          )}
        </div>
        {menu && (
          <label className="co-test">{w("Next sample payment will")}
            <select value={how} onChange={(e) => { script.how = e.target.value as How; setHow(script.how); }}>{Object.entries(HOWS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </label>
        )}
      </form>

      {!done && (
        <section className="co-after">
          <div className="co-next">
            <S>{w("What happens next")}</S>
            <ol>{after.map((t, i) => <li key={i}>{t}</li>)}</ol>
          </div>
          <details className="co-more">
            <summary>{w("Delivery, refunds and help")}</summary>
            <dl>{facts.map(([k, v]) => v && <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          </details>
        </section>
      )}
      <p className="sr-only" role="status" aria-live="polite">{w("Total {price}, {plan}", { price: total, plan: plan.label })}</p>
    </div>
  );
}
