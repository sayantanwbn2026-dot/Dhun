import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { SHOP, type PlanId } from "@/config";
import { Odometer } from "@/components/ui/Odometer";
import { useShop } from "@/lib/shop";
import { getOrder, send, type Ref } from "./api";
import { useMe } from "@/lib/me";
import { emailProblem, meant, tidy } from "./email";
import { fill, perMonth, planOf, price, saving } from "./money";
import { OrderStatus } from "./OrderStatus";
import { loadProvider } from "./pay";
import { HOWS, script, type How } from "./pay/script";
import type { CardField, MountedFields } from "./pay/types";
import { measure, shopUi } from "./ui";

const TEST = SHOP.mode === "test", CUR = SHOP.defaultCurrency;
const SAID: Record<string, string> = {
  declined: "Your bank declined this card. You have not been charged. Try another card or a wallet.",
  funds: "Your bank says there are not enough funds. You have not been charged.",
  bank_failed: "Your bank could not confirm it was you. You have not been charged.",
  bank_closed: "You closed the bank check. You have not been charged.",
};
const NOTHING = "Nothing was sent to your bank.";
const DOWN: Problem = { text: `Payments are not working right now. ${NOTHING} Leave your email and we will write once.`, offer: "notify" };
type Phase = "choose" | "working" | "checking" | "long" | "placed";
type Problem = { text: string; offer?: "card" | "wallet" | "notify" } | null;

/* Kept for the visit only, so closing and coming back loses nothing. */
type Kept = { key: string; email: string; waiting?: Ref };
const newKey = () => { const b = crypto.getRandomValues(new Uint8Array(24)); return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_"); };
const memory = {
  get(): Kept { try { const k = JSON.parse(sessionStorage.getItem("checkout") ?? "null") as Kept | null; if (k?.key) return k; } catch { /* storage is off or damaged */ } return this.set({ key: newKey(), email: "" }); },
  set(k: Kept) { try { sessionStorage.setItem("checkout", JSON.stringify(k)); } catch { last = k; } last = k; return k; },
  patch(p: Partial<Kept>) { return this.set({ ...(last ?? this.get()), ...p }); },
};
let last: Kept | null = null;

export function Checkout({ onClose, page = false }: { onClose: () => void; page?: boolean }) {
  const { plan: planId, setPlan } = useShop(), plan = planOf(planId), amount = plan.price[CUR];
  const [phase, setPhase] = useState<Phase>("choose"), [problem, setProblem] = useState<Problem>(null), [order, setOrder] = useState<Ref | null>(null);
  const [wallet, setWallet] = useState<string | null | undefined>(undefined), [card, setCard] = useState(false), [folded, setFolded] = useState(true);
  const [errors, setErrors] = useState<Partial<Record<"email" | CardField, string>>>({}), [hint, setHint] = useState<ReturnType<typeof meant>>(null);
  const [gate, setGate] = useState<"open" | "closed">("open"), [changed, setChanged] = useState<string | null>(null), [noted, setNoted] = useState(false);
  const [how, setHow] = useState<How>(script.how);
  const root = useRef<HTMLDivElement>(null), walletBox = useRef<HTMLDivElement>(null), cardBox = useRef<HTMLDivElement>(null), over = useRef<HTMLDivElement>(null), email = useRef<HTMLInputElement>(null);
  const fields = useRef<MountedFields | null>(null), lock = useRef(false), touched = useRef("nothing"), timer = useRef<{ hold(v: boolean): void } | null>(null), alive = useRef(true);
  const uid = useId(), total = price(amount, CUR), busy = phase === "working" || phase === "checking";

  // The provider's callbacks outlive a render, so they read the latest of everything from here.
  const live = useRef({ total, start: (_: "card" | "wallet", __: string, ___: string | null) => {} });
  const planNow = useRef(planId); planNow.current = planId;

  useEffect(() => {
    alive.current = true;
    const kept = memory.get();
    if (email.current && kept.email) email.current.value = kept.email;
    measure("plan_opened", { plan: planNow.current });
    void fetch("/api/shop").then((r) => r.json()).then((s) => { if (!s.open) setGate("closed"); else if (s.down) setProblem(DOWN); }).catch(() => {});
    // A reminder's link carries the last order, so the email is already filled in.
    const renew = /^#renew=([2-9A-Z]{10})\.([\w-]+)$/.exec(location.hash);
    if (renew) { history.replaceState(history.state, "", location.pathname + location.search); void getOrder({ id: renew[1], token: renew[2] }).then((o) => { if (o && email.current && !email.current.value) { email.current.value = o.email; memory.patch({ email: o.email }); } }).catch(() => {}); }
    // The page was reloaded before an answer came. Carry on finding out.
    if (kept.waiting) void find(kept.waiting);
    return () => { alive.current = false; shopUi.set({ locked: false, placed: false }); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Signed in: their address is already known. They can still change it.
  const { me } = useMe();
  useEffect(() => { if (me && email.current && !email.current.value) { email.current.value = me.email; memory.patch({ email: me.email }); } }, [me]);

  const showCard = useCallback((focus: boolean) => {
    setCard(true); setFolded(true);
    measure("method_chosen", { plan: planNow.current, method: "card" });
    if (focus) requestAnimationFrame(() => { if (email.current?.value) fields.current?.focus("number"); else email.current?.focus(); });
  }, []);

  useEffect(() => {
    let gone = false, mounted: MountedFields | null = null;
    // A wallet that isn't ready in a second and a half doesn't get to hold anyone up.
    const late = setTimeout(() => { setWallet((w) => { if (w === undefined) setCard(true); return w ?? null; }); }, 1500);
    void loadProvider().then((p) => gone || !walletBox.current ? null : p.mount({
      wallet: walletBox.current!, card: cardBox.current!, over: over.current!, total: () => live.current.total,
      onWallet: (w) => { measure("method_chosen", { plan: planNow.current, method: "wallet" }); live.current.start("wallet", w.email, w.label); },
      onWalletReady: (name) => { clearTimeout(late); if (gone) return; setWallet(name); measure("method_shown", { plan: planNow.current, method: name ? "wallet" : "card" }); if (!name) setCard(true); },
      onField: (f, text) => setErrors((e) => ({ ...e, [f]: text ?? undefined })),
      onBank: (on) => { timer.current?.hold(on); if (on) measure("bank_check_shown", { plan: planNow.current }); },
    })).then((m) => { if (!m) return; if (gone) m.destroy(); else fields.current = mounted = m; }).catch((e) => { console.error(e); setProblem(DOWN); });
    return () => { gone = true; clearTimeout(late); mounted?.destroy(); fields.current = null; };
  }, [how === "nowallet"]);

  const free = () => { lock.current = false; shopUi.set({ locked: false }); };
  const stop = (p: Problem) => { free(); if (!alive.current) return; setPhase("choose"); setProblem(p); requestAnimationFrame(() => root.current?.querySelector(".co-problem")?.scrollIntoView({ block: "nearest" })); };
  const placed = (o: Ref, method: "card" | "wallet") => { measure("paid", { plan: planNow.current, method }); memory.set({ key: newKey(), email: memory.get().email }); free(); if (!alive.current) return; setOrder(o); setPhase("placed"); shopUi.set({ placed: true }); };
  const refused = (reason: string, method: "card" | "wallet") => {
    memory.patch({ waiting: undefined }); measure("declined", { plan: planNow.current, method, reason });
    if (reason !== "bank_closed") setHint(null);
    stop({ text: SAID[reason] ?? SAID.declined, offer: method === "card" ? (wallet ? "wallet" : undefined) : "card" });
  };

  /** Sent, and no answer. Ask our own server until it knows, and never say what isn't certain. */
  async function find(o: Ref, method: "card" | "wallet" = "card") {
    lock.current = true; setOrder(o); setPhase("checking"); setProblem(null);
    shopUi.set({ locked: true });
    for (let i = 0; i < 30 && alive.current; i++) {
      const v = await getOrder(o).catch(() => null);
      if (v?.paidAt) return placed(o, method);
      if (v?.status === "failed") return refused(v.reason ?? "declined", method);
      if (v?.status === "expired") { memory.set({ key: newKey(), email: memory.get().email }); return stop({ text: "This payment was never finished, and it has been closed. You can start again." }); }
      await new Promise((r) => setTimeout(r, 2000));
    }
    shopUi.set({ locked: false });
    if (alive.current) setPhase("long");
  }

  async function start(method: "card" | "wallet", to: string, label: string | null, again = false): Promise<void> {
    if (lock.current && !again) return;
    lock.current = true; shopUi.set({ locked: true });
    setPhase("working"); setProblem(null); setChanged(null);
    measure("pay_pressed", { plan: planId, method });
    if (!navigator.onLine) return stop({ text: "You are offline. Your details are still here." });
    const kept = memory.patch(method === "card" ? { email: to } : {});
    let r: { status: number; body: any };
    try { r = await send("/api/checkout", { plan: planId, currency: CUR, email: to, key: kept.key }); } catch { return stop({ text: `We couldn't reach the shop. ${NOTHING} Your details are still here.` }); }
    const b = r.body;
    if (!b.ok) switch (b.error) {
      case "paid": return placed({ id: b.id, token: b.token }, method);
      case "checking": return find({ id: b.id, token: b.token }, method);
      case "restart": memory.set({ key: newKey(), email: memory.get().email }); return again ? stop({ text: `Something went wrong here. ${NOTHING} Try once more.` }) : start(method, to, label, true);
      case "busy": return stop({ text: `That was a lot of tries. ${NOTHING} Wait ten minutes, then try again.` });
      case "closed": setGate("closed"); return stop(null);
      case "down": return stop(DOWN);
      default: return stop({ text: `Something went wrong here. ${NOTHING} Try once more.` });
    }
    const o = { id: b.id as string, token: b.token as string };
    // The page may be older than the price. Nobody pays a number they haven't seen.
    if (b.amount !== amount || b.currency !== CUR) { setChanged(price(b.amount, b.currency)); return stop({ text: `The price is now ${price(b.amount, b.currency)}. Reload the page to continue.` }); }
    setOrder(o); memory.patch({ waiting: o });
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

  const checkEmail = () => {
    const el = email.current!, v = tidy(el.value), bad = emailProblem(v);
    el.value = v; setErrors((e) => ({ ...e, email: bad ?? undefined })); setHint(bad ? null : meant(v));
    if (!bad) memory.patch({ email: v });
    return bad ? null : v;
  };
  const pressPay = (e: FormEvent) => {
    e.preventDefault();
    if (lock.current || !fields.current) return;
    const to = checkEmail();
    if (!to) { email.current!.focus(); return; }
    const bad = fields.current.check();
    if (bad) { setErrors((x) => ({ ...x, [bad.field]: bad.problem })); fields.current.focus(bad.field); return; }
    void start("card", to, null);
  };
  const close = () => { if (shopUi.locked) return; if (phase !== "placed") measure("closed", { plan: planId, reason: touched.current }); onClose(); };

  const lines = (
    <dl className="co-lines">
      <div className="co-wide"><dt>Plan</dt><dd>{fill(SHOP.tier, "plan name")}</dd></div>
      <div className="co-wide"><dt>Term</dt><dd>{plan.label}</dd></div>
      <div className="co-wide"><dt>For</dt><dd>{SHOP.accounts} {SHOP.accounts === 1 ? "account" : "accounts"}</dd></div>
      <div><dt>Delivery</dt><dd>{fill(SHOP.delivery.promise, "delivery promise")}</dd></div>
      <div><dt>Renews</dt><dd>{SHOP.renews ? "Yes" : "No"}</dd></div>
      <div className="co-wide"><dt>Tax</dt><dd>Included</dd></div>
      <div className="co-slim"><dt>Refund</dt><dd>{fill(SHOP.refundShort, "refund promise")}</dd></div>
    </dl>
  );
  const err = (f: "email" | CardField) => <p className="co-err" id={`co-err-${f}`} role={errors[f] ? "alert" : undefined}>{errors[f]}</p>;

  return (
    <div className="co" ref={root} data-card={card || undefined} data-phase={phase} data-nowallet={wallet === null || undefined}
      onFocus={(e) => { const t = e.target as HTMLElement; if (t.matches("input:not([type=radio])")) { touched.current = t.id.replace(/^card-|.*-email$/, (m) => (m === "card-" ? "" : "email")); if (matchMedia("(max-width: 1099px)").matches) setTimeout(() => { const box = root.current; if (box) box.scrollTo({ top: box.scrollTop + t.closest(".co-field")!.getBoundingClientRect().top - box.getBoundingClientRect().top - 124, behavior: "smooth" }); }, 250); } }}>
      <header className="co-bar">
        <h2 id="co-title">{phase === "placed" ? "Order placed" : "Checkout"}</h2>
        {TEST && <span className="co-mode">Test mode</span>}
        <button type="button" className="co-close" onClick={close} disabled={busy}>Close</button>
      </header>

      {phase === "placed" && order ? <div className="co-main co-done"><OrderStatus order={order} fresh /></div> : (
        <form className="co-main" onSubmit={pressPay} noValidate>
          <fieldset className="co-plans" disabled={busy} data-folded={(card && folded) || undefined}>
            <legend className="co-label">1. Choose a plan</legend>
            {SHOP.plans.map((p) => {
              const own = p.price[CUR], less = saving(p.id, CUR);
              return (
                <label key={p.id} data-on={p.id === planId || undefined}>
                  <input type="radio" name={`${uid}-plan`} value={p.id} checked={p.id === planId} onChange={() => { setPlan(p.id as PlanId); setFolded(true); setProblem(null); }} />
                  <i aria-hidden="true" />
                  <span className="co-name">{p.label}<small>{p.months === 1 ? "One payment" : `${price(own && perMonth(own, p.months), CUR)} a month`}{less > 0 && `. Save ${price(less, CUR)}`}</small></span>
                  <span className="co-price">{price(own, CUR)}</span>
                </label>
              );
            })}
            {card && folded && <button type="button" className="co-change link" onClick={() => setFolded(false)}>Change</button>}
          </fieldset>

          <div className="co-sum" aria-hidden="true"><p>Total today<small>{fill(SHOP.tier, "plan name")}, {plan.label}</small></p><Odometer value={total} className="co-total" /></div>

          <div className="co-pay">
            <p className="co-label">2. Pay</p>
            {gate === "closed" ? <p className="co-soon">Checkout opens soon</p> : (
              <>
                {phase === "checking" && <div className="co-wait" role="status"><p className="title">Checking your payment</p><Working /><p>We are checking whether this payment went through. Please do not pay again yet.</p></div>}
                {phase === "long" && order && <div className="co-wait" role="status"><p className="title">Still checking</p><p>This is taking longer than usual. We will email you{memory.get().email ? ` at ${memory.get().email}` : ""} when it is settled. Please do not pay again.</p><a className="btn" href={`/order/${order.id}?t=${order.token}`}>Track order</a></div>}
                <div className="co-methods" hidden={phase === "checking" || phase === "long"}>
                  {problem && (
                    <div className="co-problem" role="alert">
                      <p>{problem.text}</p>
                      {problem.offer === "card" && !card && <button type="button" className="btn btn-line" onClick={() => { setProblem(null); showCard(true); }}>Pay by card instead</button>}
                      {problem.offer === "wallet" && wallet && <button type="button" className="btn" onClick={() => walletBox.current?.querySelector("button")?.click()}>Use {wallet} instead</button>}
                      {changed && <button type="button" className="btn" onClick={() => location.reload()}>Show {changed}</button>}
                      {problem.offer === "notify" && (noted ? <p>Done. We will write once.</p> : <button type="button" className="btn btn-line" onClick={() => { const to = checkEmail(); if (!to) { setCard(true); requestAnimationFrame(() => email.current?.focus()); } else void send("/api/notify", { email: to }).then(() => setNoted(true)).catch(() => {}); }}>Write to me when it works</button>)}
                    </div>
                  )}
                  <div className="co-wallet" ref={walletBox} hidden={wallet === null || problem?.offer === "wallet"} inert={busy} />
                  {wallet && problem?.offer !== "wallet" && <p className="co-or"><span>or card</span></p>}
                  <button type="button" className="btn btn-line co-bycard" hidden={card} disabled={busy} onClick={() => showCard(true)}>Pay by card</button>
                  <div className="co-card">
                    <div className="co-field co-email">
                      <label htmlFor={`${uid}-email`}>Email</label>
                      <input ref={email} id={`${uid}-email`} type="email" inputMode="email" autoComplete="email" autoCapitalize="off" spellCheck={false} aria-invalid={!!errors.email} aria-describedby="co-err-email" readOnly={busy}
                        onBlur={(e) => { if (e.target.value) checkEmail(); }} onChange={(e) => { if (errors.email && !emailProblem(tidy(e.target.value))) setErrors((x) => ({ ...x, email: undefined })); if (hint) setHint(null); }} />
                    </div>
                    {err("email")}
                    {hint && <p className="co-err co-hint">Did you mean <button type="button" className="link" onClick={() => { email.current!.value = hint.email; checkEmail(); fields.current?.focus("number"); }}>{hint.domain}</button>?</p>}
                    <div className="co-fields" ref={cardBox} inert={busy} />
                    {err("number")}{err("expiry")}{err("code")}
                    <button type="submit" className="co-go" aria-disabled={busy}>
                      {phase === "working" ? <><span>Confirming</span><Working /></> : <><span>Pay now</span><span className="co-go-total">{total}</span></>}
                    </button>
                    {!SHOP.renews && <p className="co-note">One payment. It does not renew by itself.</p>}
                  </div>
                  {phase === "working" && !card && <p className="co-wait-line" role="status">Confirming <Working /></p>}
                </div>
                <div className="co-overs" ref={over} />
              </>
            )}
          </div>
          <p className="co-foot">Payments by {TEST ? "a pretend provider" : "our payment company"}. Card details never reach us.</p>
        </form>
      )}

      <aside className="co-order" aria-label="Your order">
        <h3 className="co-aside-title">Your order</h3>
        <div className="co-today"><p className="co-label">Total today</p><Odometer value={total} className="co-total" /></div>
        {lines}
        <div className="co-words">
          <h4>If something goes wrong</h4>
          <p>{fill(SHOP.refundLine, "what we refund, and when")} {fill(SHOP.earlyEndLine, "what you get if Spotify ends the plan early")} {SHOP.links.refunds && <a className="link" href={SHOP.links.refunds}>Refund policy</a>}</p>
          <h4>What we need from you</h4>
          <p>An email address. We never ask for your Spotify password.</p>
          <h4>Questions</h4>
          <p>{SHOP.support.href ? <a className="link" href={SHOP.support.href}>{SHOP.support.channel}</a> : fill(SHOP.support.channel, "support channel")}, {fill(SHOP.support.replyTime, "reply time")}. Sold by {fill(SHOP.legalName, "business name")}.</p>
        </div>
        {TEST && phase !== "placed" && (
          <label className="co-test">Next test payment will
            <select value={how} onChange={(e) => { script.how = e.target.value as How; setHow(script.how); }}>{Object.entries(HOWS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </label>
        )}
        <p className="co-foot">Independent reseller. Not affiliated with Spotify.{page && <> <Link className="link" to="/" search={(p) => p}>Front page</Link></>}</p>
      </aside>
      <p className="sr-only" role="status" aria-live="polite">Total {total}, {plan.label}</p>
    </div>
  );
}
const Working = () => <span className="co-working" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} style={{ "--i": i } as React.CSSProperties} />)}</span>;
