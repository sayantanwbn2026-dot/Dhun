import { SHOP } from "@/config";
import { ask } from "../api";
import { script } from "./script";
import type { CardField, PayResult, PaymentBrowser } from "./types";
import { w } from "@/content/say";

type Kid = Node | string;
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { class?: string }, ...kids: Kid[]) => {
  const e = document.createElement(tag), { class: c, ...rest } = props;
  Object.assign(e, rest); if (c) e.className = c; e.append(...kids);
  return e;
};
const walletName = () => {
  const a = navigator.userAgent;
  if (script.how === "nowallet") return null;
  return /iPhone|iPad|Macintosh/.test(a) && !/Chrome|Firefox/.test(a) ? "Apple Pay" : /Android|Chrome/.test(a) ? "Google Pay" : null;
};

export const mock: PaymentBrowser = {
  async mount(o) {
    const number = field(w("Card number"), "number", 19), expiry = field(w("Expiry"), "expiry", 5), code = field(w("Security code"), "code", 4);
    const all = { number, expiry, code };
    o.card.replaceChildren(number.box, expiry.box, code.box);
    // The card is filled in and can't be changed, so nobody types a real one into a preview.
    number.input.value = "4242 4242 4242 4242"; expiry.input.value = "12/34"; code.input.value = "123";
    for (const f of [number, expiry, code]) f.input.readOnly = true;
    // The wallet. A real one brings its own button and mark.
    const name = walletName(), aside = new AbortController();
    if (name) {
      const b = h("button", { type: "button", class: "co-wallet-btn", textContent: name });
      b.addEventListener("click", () => void sheet(o.over, aside.signal, w("{name}, sample", { name }), [`${SHOP.brand}`, o.total(), "test.buyer@example.com"], [[w("Pay"), "ok"], [w("Cancel"), "no"]]).then((r) => { if (r === "ok") o.onWallet({ email: "test.buyer@example.com", label: name }); else b.focus(); }));
      o.wallet.replaceChildren(b);
    } else o.wallet.replaceChildren();
    o.onWalletReady(name);

    const send = async (token: string, label: string, bank?: string) => {
      const r = await ask("/api/mock", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, how: script.how === "nowallet" || script.how === "short" ? "success" : script.how, label, bank }) });
      if (!r.ok) throw new Error(String(r.status));
      return (await r.json()) as { status: "succeeded" | "failed" | "bank"; reason?: string };
    };
    return {
      check: () => null,
      focus: (f) => all[f].input.focus(),
      async confirm(token, label): Promise<PayResult> {
        try {
          let r = await send(token, label ?? "card 4242");
          if (r.status === "bank") {
            o.onBank(true);
            const said = await sheet(o.over, aside.signal, w("Your bank wants to check it's you"), [w("This stands in for your bank's own page."), o.total()], [[w("Approve"), "ok"], [w("Fail the check"), "fail"], [w("Close"), "closed"]]);
            o.onBank(false);
            if (!said) return { status: "unknown" };
            r = await send(token, label ?? "card 4242", said);
          }
          return r.status === "succeeded" ? { status: "succeeded" } : { status: "failed", reason: r.reason ?? "declined" };
        } catch { return { status: "unknown" }; }
      },
      destroy() { aside.abort(); o.card.replaceChildren(); o.wallet.replaceChildren(); },
    };
  },
};

function field(label: string, id: CardField, maxLength: number) {
  const input = h("input", { id: `card-${id}`, type: "text", inputMode: "numeric", autocomplete: "off", maxLength });
  input.setAttribute("aria-describedby", `co-err-${id}`);
  return { input, box: h("div", { class: `co-field co-${id}` }, h("label", { htmlFor: `card-${id}`, textContent: label }), input) };
}
function sheet(over: HTMLElement, gone: AbortSignal, title: string, lines: string[], buttons: [string, string][]) {
  return new Promise<string | null>((done) => {
    const box = h("div", { class: "co-over", role: "group", ariaLabel: title }, h("p", { class: "co-over-title", textContent: title }), ...lines.map((t) => h("p", { textContent: t })),
      ...buttons.map(([t, v], i) => { const b = h("button", { type: "button", class: i ? "btn btn-line" : "btn", textContent: t }); b.addEventListener("click", () => end(v)); return b; }));
    const end = (v: string | null) => { over.replaceChildren(); done(v); };
    gone.addEventListener("abort", () => end(null), { once: true });
    over.replaceChildren(box);
    box.querySelector("button")!.focus();
  });
}
