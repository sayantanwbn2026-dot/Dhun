import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SHOP, type PlanId } from "@/config";
import { fill, planOf, price } from "@/shop/money";
import type { Row } from "./db.server";
import { DATA, TEST, env, sign, siteUrl } from "./env.server";

type Mail = { subject: string; lines: string[]; button?: { text: string; href: string }; small?: string[] };
const day = (d: Date | string) => new Intl.DateTimeFormat("en", { day: "numeric", month: "long", year: "numeric" }).format(new Date(d));
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function compose(kind: string, o: Row | null, payload: Row): Mail {
  if (kind === "login") return { subject: "Sign in to the desk", lines: ["Use this within 15 minutes. It works once."], button: { text: "Sign in", href: payload.href }, small: ["If you didn't ask for this, ignore it."] };
  if (kind === "open_again") return { subject: `${SHOP.brand} payments are working again`, lines: ["You asked us to write once when payments were back. They are.", "This is the only email you will get about it."], button: { text: "Go to checkout", href: `${siteUrl()}/checkout` } };
  const id = o!.public_id, link = `${siteUrl()}/order/${id}?t=${sign("order", id)}`, plan = planOf(o!.plan_id as PlanId), what = `${fill(SHOP.tier, "plan name")}, ${plan.label}`;
  const total = price(o!.amount, o!.currency), help = `Questions: ${fill(SHOP.support.channel, "support channel")}. We reply ${fill(SHOP.support.replyTime, "reply time")}.`;
  const never = "We never ask for your Spotify password. If someone does, it isn't us.";
  switch (kind) {
    case "receipt": return { subject: `Order ${id}: receipt for ${total}`, lines: [`Thank you. You paid ${total} for ${what}.`, `Your bank statement will say ${fill(SHOP.legalName, "business name")}.`, `Delivery: ${fill(SHOP.delivery.promise, "delivery promise")}.`, SHOP.renews ? "This plan renews by itself." : "One payment. It doesn't renew by itself."], button: { text: "Track order", href: link }, small: [help, never] };
    case "delivered": return { subject: `Order ${id}: ready to switch on`, lines: [`Your ${plan.adj} plan is ready.`, o!.ends_at ? `It ends on ${day(o!.ends_at)}.` : ""].filter(Boolean), button: { text: "Open your order", href: link }, small: [help, never] };
    case "delayed": return { subject: `Order ${id}: running late`, lines: ["We're about to miss the delivery time we gave you.", "We're still working on it. If you'd rather not wait, ask for your money back."], button: { text: "Ask for a refund", href: `${link}&refund=1` }, small: [help] };
    case "refunded": return { subject: `Order ${id}: refunded ${total}`, lines: [`We sent ${total} back to the card or wallet you paid with.`, "Your bank decides how quickly it shows up."], button: { text: "See the order", href: link }, small: [help] };
    case "refund_asked": return { subject: `Order ${id}: we have your refund request`, lines: [`A person will read it and reply ${fill(SHOP.support.replyTime, "reply time")}.`], button: { text: "See the order", href: link }, small: [help] };
    case "reminder": return { subject: `Order ${id}: your plan ends on ${day(o!.ends_at)}`, lines: [`Your ${plan.adj} plan ends in a week. It won't renew by itself.`, "To carry on, get another one. Your plan and email are already filled in."], button: { text: `Get ${plan.label} more`, href: `${siteUrl()}/checkout?plan=${plan.id}#renew=${id}.${sign("order", id)}` }, small: [`No more reminders: ${link}&stop=1`] };
    default: throw new Error(`No email called ${kind}`);
  }
}
const text = (m: Mail) => [...m.lines, "", m.button ? `${m.button.text}: ${m.button.href}` : "", "", ...(m.small ?? []), "", `${SHOP.brand} is an independent reseller. Not affiliated with Spotify.`].join("\n");
const link = (s: string) => esc(s).replace(/https?:\/\/\S+/g, (u) => `<a href="${u}" style="color:#0d0d0f">this link</a>`);
const html = (m: Mail) => `<!doctype html><html lang="en"><body style="margin:0;padding:32px 16px;background:#fff;color:#0d0d0f;font:16px/1.5 Arial,sans-serif"><div style="max-width:480px;margin:0 auto">
<p style="margin:0 0 24px;font:700 24px monospace">${esc(SHOP.brand)}</p>${m.lines.map((l) => `<p style="margin:0 0 12px">${esc(l)}</p>`).join("")}
${m.button ? `<p style="margin:24px 0"><a href="${esc(m.button.href)}" style="display:inline-block;padding:14px 22px;background:#0d0d0f;color:#fff;text-decoration:none;font-weight:700">${esc(m.button.text)}</a></p>` : ""}
${(m.small ?? []).map((l) => `<p style="margin:0 0 8px;font-size:14px;color:#555">${link(l)}</p>`).join("")}<p style="margin:24px 0 0;font-size:14px;color:#555">${esc(SHOP.brand)} is an independent reseller. Not affiliated with Spotify.</p></div></body></html>`;

/** Test mode writes emails to the data folder. Live mode posts them to EMAIL_API_URL. */
export async function deliver(id: number, to: string, m: Mail) {
  if (TEST) {
    const dir = join(DATA, "mail");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${String(id).padStart(5, "0")}.html`), `<!-- To: ${to}\nSubject: ${m.subject} -->\n${html(m)}`);
    writeFileSync(join(dir, `${String(id).padStart(5, "0")}.txt`), `To: ${to}\nSubject: ${m.subject}\n\n${text(m)}`);
    return;
  }
  const r = await fetch(env("EMAIL_API_URL")!, {
    method: "POST", signal: AbortSignal.timeout(5000),
    headers: { "content-type": "application/json", authorization: `Bearer ${env("EMAIL_API_KEY")}`, "idempotency-key": `mail-${id}` },
    body: JSON.stringify({ from: env("EMAIL_FROM"), to: [to], subject: m.subject, html: html(m), text: text(m) }),
  });
  if (!r.ok) throw new Error(`The email service answered ${r.status}`);
}
