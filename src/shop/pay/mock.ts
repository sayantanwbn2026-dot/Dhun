import { SHOP } from "@/config";
import { script } from "./script";
import type { CardField, PayResult, PaymentBrowser } from "./types";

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
    const number = field("Card number", "number", 19), expiry = field("Expiry, MM/YY", "expiry", 5), code = field("Security code", "code", 4);
    const all = { number, expiry, code };
    o.card.replaceChildren(number.box, expiry.box, code.box);
    number.input.addEventListener("input", () => { number.input.value = number.input.value.replace(/\D/g, "").slice(0, 16).replace(/(.{4})(?=.)/g, "$1 "); });
    expiry.input.addEventListener("input", (e) => {
      const d = expiry.input.value.replace(/\D/g, "").slice(0, 4), back = (e as InputEvent).inputType?.startsWith("delete");
      expiry.input.value = d.length > 2 || (d.length === 2 && !back) ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
    });
    const problem: Record<CardField, () => string | null> = {
      number: () => { const d = number.input.value.replace(/\s/g, ""); return d.length < 16 ? "This card number is not complete." : d === "4242".repeat(4) ? null : "Test mode only takes 4242 4242 4242 4242."; },
      expiry: () => { const [m, y] = expiry.input.value.split("/").map(Number); if (!m || m > 12 || !y || expiry.input.value.length < 5) return "Check the expiry date."; return new Date(2000 + y, m, 1) > new Date() ? null : "This card has expired. Try another one."; },
      code: () => (/^\d{3,4}$/.test(code.input.value) ? null : "The code is the 3 or 4 digits on the card."),
    };
    for (const f of ["number", "expiry", "code"] as const) {
      let bad = false;
      const show = (p: string | null) => { bad = !!p; all[f].input.setAttribute("aria-invalid", String(bad)); o.onField(f, p); };
      all[f].input.addEventListener("blur", () => { if (all[f].input.value) show(problem[f]()); });
      all[f].input.addEventListener("input", () => { if (bad && !problem[f]()) show(null); });
    }

    // The wallet. A real one brings its own button and mark.
    const name = walletName(), aside = new AbortController();
    if (name) {
      const b = h("button", { type: "button", class: "co-wallet-btn", textContent: name });
      b.addEventListener("click", () => void sheet(o.over, aside.signal, `${name}, pretend`, [`${SHOP.brand}`, o.total(), "test.buyer@example.com"], [["Confirm", "ok"], ["Cancel", "no"]]).then((r) => { if (r === "ok") o.onWallet({ email: "test.buyer@example.com", label: name }); else b.focus(); }));
      o.wallet.replaceChildren(b);
    } else o.wallet.replaceChildren();
    o.onWalletReady(name);

    const send = async (token: string, label: string, bank?: string) => {
      const r = await fetch("/api/mock", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, how: script.how === "nowallet" ? "success" : script.how, label, bank }) });
      if (!r.ok) throw new Error(String(r.status));
      return (await r.json()) as { status: "succeeded" | "failed" | "bank"; reason?: string };
    };
    return {
      check: () => { for (const f of ["number", "expiry", "code"] as const) { const p = problem[f](); if (p) return { field: f, problem: p }; } return null; },
      focus: (f) => all[f].input.focus(),
      async confirm(token, label): Promise<PayResult> {
        try {
          let r = await send(token, label ?? "card 4242");
          if (r.status === "bank") {
            o.onBank(true);
            const said = await sheet(o.over, aside.signal, "Your bank wants to check it's you", ["This stands in for your bank's own page.", o.total()], [["Approve", "ok"], ["Fail the check", "fail"], ["Close", "closed"]]);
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
