import type { PageDoc } from "@/content/types";

/*
  Search over everything the shop's own pages explain. It runs in the browser on
  words that are already there, so nothing anyone looks for is sent anywhere.
*/
export type Answer = { q: string; a: string; page: string; to: string };
/** The same rule on three pages is one answer: the page that comes first here has it. */
const ORDER = ["questions", "guides", "refunds", "how-it-works", "plans", "premium", "privacy", "terms"];

export function gather(pages: Record<string, PageDoc>, say: (t: string) => string): Answer[] {
  const out: Answer[] = [];
  for (const name of ORDER) for (const b of pages[name]?.blocks ?? []) {
    if (!b.on) continue;
    const to = `/${name}${b.look.anchor ? `#${b.look.anchor}` : ""}`, add = (q: string, a: string) => { if (q.trim() && a.trim()) out.push({ q: say(q), a: say(a), page: pages[name].name, to }); };
    if (b.type === "questions") for (const i of b.v.items) add(i.q, i.a);
    else if (b.type === "clauses") for (const p of b.v.parts) add(p.title, p.text);
    else if (b.type === "details") for (const i of b.v.items) add(i.label, i.text);
    else if (b.type === "numbered") add(b.v.title, b.v.items.map((s: { title: string; text: string }, n: number) => `${n + 1}. **${s.title}** ${s.text.replace(/\n+/g, " ")}`).join("\n"));
  }
  return out;
}

const plain = (t: string) => t.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/\]\([^)]*\)/g, " ").replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const SMALL = new Set("a an and are as at be can do does for from have how i if in is it me my of on or so that the this to we what when where which who will with you your".split(" "));
/** Words people use, and the ones the answers use. */
const SAME: Record<string, string> = { money: "refund", moneyback: "refund", return: "refund", reimburse: "refund", unsubscribe: "cancel", subscription: "plan", renewal: "renew", autorenew: "renew", bitcoin: "crypto", usdt: "crypto", usdc: "crypto", present: "gift", friend: "gift", legal: "allowed", ban: "allowed", banned: "allowed", safe: "allowed", scam: "refund", contact: "write", support: "write", download: "download", flight: "offline", plane: "offline", quality: "sound", bitrate: "sound", login: "password", signin: "password", cost: "price", cheap: "price", cheaper: "price", invoice: "receipt", bill: "receipt", lossless: "sound" };
const root = (t: string) => t.replace(/(ing|ed|es|s)$/, (m) => (t.length - m.length >= 4 ? "" : m));

/** What was typed, as the forms of each word that count. */
const wordsOf = (term: string) => plain(term).split(" ").filter((t) => t && !SMALL.has(t)).slice(0, 8).map((t) => [...new Set([root(t), ...(SAME[t] ? [root(SAME[t])] : [])])]);
/** Things whose name or line has every word that was typed. The name counts for more. */
export function like<T>(all: T[], term: string, of: (x: T) => [name: string, line: string]): T[] {
  const words = wordsOf(term); if (!words.length) return [];
  return all.map((x) => { const [n, l] = of(x).map((t) => ` ${plain(t)}`); return { x, s: words.map((forms) => Math.max(...forms.map((f) => (n.includes(` ${f}`) ? 3 : l.includes(` ${f}`) ? 1 : 0)))) }; })
    .filter((r) => r.s.every(Boolean)).sort((a, b) => b.s.reduce((m, n) => m + n) - a.s.reduce((m, n) => m + n)).map((r) => r.x);
}

export function find(all: Answer[], term: string, most = 6): Answer[] {
  const words = wordsOf(term);
  if (!words.length) return [];
  const ranked = all.map((h, i) => {
    const q = ` ${plain(h.q)}`, a = ` ${plain(h.a)}`, p = ` ${plain(`${h.page} ${h.to}`)}`;
    let score = 0, hit = 0;
    for (const forms of words) { const s = Math.max(...forms.map((f) => (q.includes(` ${f}`) ? 6 : p.includes(` ${f}`) ? 3 : a.includes(` ${f}`) ? 2 : 0))); if (s) { hit++; score += s; } }
    return { h, i, score, hit };
  }).filter((r) => r.hit).sort((x, y) => y.hit - x.hit || y.score - x.score || x.i - y.i);
  // Answers with every word in them, or the nearest ones when none has.
  const best = ranked[0]?.hit ?? 0;
  return ranked.filter((r) => r.hit === best).slice(0, most).map((r) => r.h);
}
