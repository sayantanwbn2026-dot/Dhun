import { FIXED } from "@/content/defaults";
import { SLUG, cleanDoc, same, startOf } from "@/content/schema";
import { content, take } from "@/content/store";
import type { Docs, PageCard, PageDoc } from "@/content/types";
import { TEST, env } from "./env.server";
import { supa } from "./supa.server";

/*
  What the owner has published at /admin. Every page asks whether anything
  changed before it is drawn, which costs one small question to a database
  next door; the content itself is only fetched again when something did.
*/
type Row = { id: string; published_at: string; body?: unknown };
const pages = new Map<string, PageDoc>();
let stamp: string | null = null, asked: { at: number; p: Promise<void> } | null = null, busy: Promise<void> | null = null, rest = 0;
/** How long a visitor waits for the database: hardly, when this server has a version to show, and longer when it has none. How long it is left alone after it failed. */
const WAIT = 1200, FIRST = 5000, REST = 3000;

/** A hidden section stays in /admin. Its words must not travel to visitors inside the page either. */
const shown = (p: PageDoc): PageDoc => ({ ...p, blocks: p.blocks.filter((b) => b.on) });

async function look() {
  const { status, body } = await supa<Row[]>("/rest/v1/cms_live?select=id,published_at&order=id");
  if (status !== 200 || !Array.isArray(body)) throw new Error(`The content answered ${status}`);
  const now = body.map((r) => `${r.id}@${r.published_at}`).sort().join();
  if (now === stamp) return;
  const all = body.length && body.every((r) => r.body !== undefined) ? body : body.length ? (await supa<Row[]>("/rest/v1/cms_live?select=id,published_at,body&order=id")).body : [];
  if (!Array.isArray(all)) throw new Error("The content could not be read");
  const docs: Docs = {}, cards: Record<string, PageCard> = {};
  // A part that was put back to how it started, or taken away, goes back to these files.
  for (const id of ["site", "shop", "countries", "design", "words", ...FIXED.map((f) => `page:${f}`)]) docs[id] = null;
  pages.clear();
  for (const r of all) {
    const doc = cleanDoc(r.id, r.body), name = r.id.startsWith("page:") ? r.id.slice(5) : null;
    if (!doc) continue;
    if (name && !FIXED.includes(name)) { const p = shown(doc as PageDoc), { blocks: _, ...card } = p; pages.set(name, p); cards[name] = card; }
    else docs[r.id] = same(doc, startOf(r.id)) ? null : name ? shown(doc as PageDoc) : doc;
  }
  for (const k of Object.keys(content.pages)) if (!FIXED.includes(k)) delete content.pages[k];
  take({ docs, cards, origin: (env("SITE_URL") ?? "").replace(/\/$/, "") });
  stamp = all.map((r) => `${r.id}@${r.published_at}`).sort().join();
}
/** True once the shop's own prices are known. Until then a live shop must not take money. */
export const known = () => stamp !== null || TEST;
/** Makes sure this server has what is live. If the database can't be reached, the last known version stays up. */
export function fresh(): Promise<void> {
  // Questions asked in the same moment share one answer.
  if (asked && Date.now() - asked.at < 250) return asked.p;
  if (Date.now() < rest) return Promise.resolve();
  const mine = busy ??= look().then(() => { content.sure = true; }, (e: Error) => { console.error("[content]", e.message); if (busy === mine) rest = Date.now() + REST; }).finally(() => { if (busy === mine) busy = null; });
  let t: ReturnType<typeof setTimeout>;
  const p = Promise.race([mine, new Promise<void>((ok) => { t = setTimeout(ok, stamp === null ? FIRST : WAIT); })]).finally(() => clearTimeout(t));
  asked = { at: Date.now(), p };
  return p;
}
/** After a change in /admin: ask again, whatever was asked a moment ago. */
export const stale = () => { asked = busy = null; stamp = null; rest = 0; };
export async function pageOf(name: string) {
  if (!SLUG.test(name) || FIXED.includes(name)) return null;
  await fresh();
  return pages.get(name) ?? null;
}
