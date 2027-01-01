/** A gift card written before buying. It stays on this device until the buyer turns it into a link on their order page. */
export type GiftDraft = { to: string; from: string; note: string };
const KEY = "dhun-gift", LAST = 30 * 86_400_000, cut = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
/** `bought`: only if they went on to buy it as a gift. */
export function giftDraft(bought = false): GiftDraft | null {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (!d || typeof d !== "object" || !(Date.now() - d.at < LAST) || (bought && d.go !== true)) return null;
    const g = { to: cut(d.to, 40), from: cut(d.from, 40), note: cut(d.note, 240) };
    return g.to || g.from || g.note ? g : null;
  } catch { return null; }
}
export const keepGift = (g: GiftDraft, go = false) => { try { localStorage.setItem(KEY, JSON.stringify({ ...g, go, at: Date.now() })); } catch { /* private window: it just isn't kept */ } };
export const dropGift = () => { try { localStorage.removeItem(KEY); } catch { /* nothing was kept */ } };
