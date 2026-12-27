import { useEffect, useMemo, useRef, useState } from "react";
import { encode } from "uqr";
import { Ask } from "@/chat/Ask";
import { k, w } from "@/content/say";
import { send } from "./api";
import { coinOf, qrText, walletLink, type Chain } from "./pay/coins";
import { script } from "./pay/script";
import { findWallets, payFrom, type Wallet } from "./pay/wallets";
import { Working } from "./ui-bits";

const WHY: Record<string, string> = {
  funds: k("Your wallet doesn't have enough for this and the network's fee. Nothing was sent."),
  failed: k("Your wallet didn't confirm the payment. Look in the wallet first. If nothing was sent, try again or copy the address."),
};
const clock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

/**
 * The screen people know from every crypto checkout: how much, where to, a QR code, and one button when there is a
 * wallet to press. It waits by itself. Nothing has to be pasted back or confirmed here.
 */
export function PayCrypto({ chain, order, ends, total, email, sent, onSent, onBack, onFresh, onLook }: {
  chain: Chain; order: string; /** When the amount runs out, on this device's own clock. */ ends: number; total: string; email: string; sent: boolean;
  onSent: () => void; onBack: () => void; onFresh: () => void; onLook: () => void;
}) {
  const c = coinOf(chain.coin), sample = !!chain.sample, address = sample ? w("Sample address. Don't send anything.") : chain.address;
  const [now, setNow] = useState(() => Date.now()), [wallets, setWallets] = useState<Wallet[]>([]), [said, setSaid] = useState(""), [busy, setBusy] = useState(false), [touch] = useState(() => matchMedia("(pointer: coarse)").matches);
  const head = useRef<HTMLHeadingElement>(null), gone = useRef(false);
  const over = now >= ends, state = chain.state ?? (sent ? "sent" : over ? "over" : "wait");
  useEffect(() => { gone.current = false; const id = setInterval(() => setNow(Date.now()), 1000); return () => { gone.current = true; clearInterval(id); }; }, []);
  // On a phone the plan is above this, so the part that matters comes to the top by itself.
  useEffect(() => { head.current?.focus({ preventScroll: true }); head.current?.scrollIntoView({ block: "start" }); }, [state]);
  useEffect(() => (c.evm && !sample ? findWallets(setWallets) : undefined), [c, sample]);

  const press = async (x: Wallet) => {
    if (busy) return;
    setBusy(true); setSaid("");
    const r = await payFrom(x, c, chain.address, chain.amount);
    if (gone.current) { if (r === "sent") onSent(); return; }
    setBusy(false);
    if (r === "sent") onSent(); else if (r !== "closed") setSaid(w(WHY[r]));
  };
  /** The pretend network: found first, and confirmed a moment later. */
  const pretend = async () => {
    if (busy) return;
    setBusy(true); setSaid("");
    const step = (s: string) => send("/api/mock", { token: chain.sample, step: s, coin: chain.coin });
    try {
      await step(script.how === "short" ? "short" : "seen"); onLook();
      if (script.how !== "short") { await new Promise((r) => setTimeout(r, 3500)); await step("done"); onLook(); }
    } catch { if (!gone.current) { setBusy(false); setSaid(w("We couldn't reach the shop. Try again.")); } }
  };

  const T = (t: string) => <h3 className="title" ref={head} tabIndex={-1}>{t}</h3>;
  if (state === "seen" || state === "sent") return (
    <div className="co-main co-wait" role="status">
      {T(state === "seen" ? w("Payment found") : w("Sent"))}<Working />
      <p>{state === "seen" ? w("The {network} network is confirming it. Please don't pay again.", { network: c.net }) : w("Waiting for the {network} network to pass it on. Please don't pay again.", { network: c.net })}</p>
      <p className="co-quiet">{w("You can close this page. We'll email you at {email}.", { email })}</p>
    </div>
  );
  if (state === "short") return (
    <div className="co-main co-wait" role="status">
      {T(w("Only part of it arrived"))}
      <p>{w("We got {got} of {amount} {coin}. Your money isn't lost. Write to us, and a person will sort it out with you.", { got: chain.got ?? "0", amount: chain.amount, coin: c.code })}</p>
      <p><Ask about={w("Only part of my crypto payment arrived. Order {id}.", { id: order })}>{w("Write to us")}</Ask></p>
    </div>
  );
  if (state === "over") return (
    <div className="co-main co-wait">
      {T(w("This amount has run out"))}
      <p>{w("Coin prices move, so an amount only holds for a short time.")}</p>
      <button type="button" className="co-go" onClick={onFresh}>{w("Get a new amount")}</button>
      <p className="co-quiet">{w("Already sent it? Don't pay again. We'll still find it.")}</p>
    </div>
  );

  const link = !sample && touch && !wallets.length ? walletLink(c, chain.address, chain.amount) : null;
  const button = sample || wallets.length > 0 || link;
  const qr = <Code text={sample ? address : qrText(c, chain.address, chain.amount)} label={w("QR code with the {coin} address", { coin: c.name })} />;
  return (
    <div className="co-main co-chain">
      <div className="co-chain-head">{T(w("Pay {total} with {coin}", { total, coin: c.name }))}{sample && <span className="co-sample">{w("Preview: nothing is charged.")}</span>}</div>
      {button && (
        <div className="co-chain-go">
          {sample && <button type="button" className="co-go" onClick={() => void pretend()} aria-disabled={busy}><span>{w("Pay from a sample wallet")}</span></button>}
          {wallets.map((x, i) => <button key={x.name + i} type="button" className={i ? "btn btn-line" : "co-go"} onClick={() => void press(x)} aria-disabled={busy}>{busy && !i ? <><span>{w("Confirm in your wallet")}</span><Working /></> : <span>{x.name ? w("Pay with {wallet}", { wallet: x.name }) : w("Pay with your wallet")}</span>}</button>)}
          {link && <a className="co-go" href={link}>{w("Open your wallet")}</a>}
          <p className="co-err" role="alert">{said}</p>
          <p className="co-or"><span>{w("or send it yourself")}</span></p>
        </div>
      )}
      <div className="co-send" data-touch={touch || undefined}>
        {!touch && qr}
        <dl>
          <div><dt>{w("Amount, held for {time}", { time: clock(ends - now) })}</dt><dd>{chain.amount} {c.code}</dd><Copy text={chain.amount} what={w("Copy the amount")} /></div>
          <div><dt>{w("Address")}</dt><dd className="co-address">{sample ? address : <><b>{address.slice(0, 6)}</b>{address.slice(6, -6)}<b>{address.slice(-6)}</b></>}</dd><Copy text={address} what={w("Copy the address")} /></div>
          <div><dt>{w("Network")}</dt><dd>{c.net}</dd></div>
        </dl>
      </div>
      {touch && <details className="co-more co-qr-more"><summary>{w("Show QR code")}</summary>{qr}</details>}
      <p className="co-note">{c.name === c.net ? w("Send only {coin}. Sending from an exchange? Add its fee, so the full amount arrives.", { coin: c.name }) : w("Send only {coin}, and only on {network}. Sending from an exchange? Add its fee, so the full amount arrives.", { coin: c.name, network: c.net })}</p>
      <p className="co-status"><Working /><span role="status">{w("Waiting for your payment")}</span></p>
      <button type="button" className="link co-other" onClick={onBack} disabled={busy}>{w("Pay another way")}</button>
    </div>
  );
}

function Copy({ text, what }: { text: string; what: string }) {
  const [done, setDone] = useState(false), id = useRef(0);
  useEffect(() => () => clearTimeout(id.current), []);
  return <button type="button" className="co-copy" aria-label={done ? w("Copied") : what} onClick={() => void navigator.clipboard.writeText(text).then(() => { setDone(true); clearTimeout(id.current); id.current = window.setTimeout(() => setDone(false), 2000); }).catch(() => {})}><span aria-hidden="true">{done ? w("Copied") : w("Copy")}</span></button>;
}
/** Dark on white with a quiet edge, which is what every camera expects. */
function Code({ text, label }: { text: string; label: string }) {
  const [size, d] = useMemo(() => { const q = encode(text, { ecc: "M", border: 3 }); return [q.size, q.data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ""))).join("")] as const; }, [text]);
  return <svg className="co-qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges"><path d={d} fill="#0d0d0f" /></svg>;
}
