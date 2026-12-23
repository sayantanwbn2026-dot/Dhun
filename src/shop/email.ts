import { w } from "@/content/say";
const KNOWN = ["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com", "live.com", "proton.me", "googlemail.com", "gmx.de", "web.de", "yahoo.co.uk", "mail.com"];
export const tidy = (v: string) => { const t = v.trim(), at = t.lastIndexOf("@"); return at < 0 ? t : t.slice(0, at) + t.slice(at).toLowerCase(); };
export const emailProblem = (v: string) => (!v ? w("We need an email to deliver your order.") : /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]{2,}$/.test(v) ? null : w("Check this address. Something is missing."));
function apart(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length];
}
/** "gmial.com" probably means "gmail.com". Only a suggestion, never a change. */
export function meant(v: string) {
  const at = v.lastIndexOf("@"), domain = v.slice(at + 1);
  if (at < 1 || KNOWN.includes(domain)) return null;
  const near = KNOWN.slice(0, 6).find((k) => apart(domain, k) <= (k.length > 8 ? 2 : 1) || (k.length <= 9 && [...domain].sort().join("") === [...k].sort().join("")));
  return near ? { domain: near, email: `${v.slice(0, at)}@${near}` } : null;
}
