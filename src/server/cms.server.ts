import { FIXED } from "@/content/defaults";
import { SLUG, TAKEN, cleanDoc, startOf } from "@/content/schema";
import { goodPicture, smallOf } from "@/content/Pic";
import { claims, forget, keepMain, pass, readCookie, withCookies, type Tokens } from "./auth.server";
import { fresh, stale } from "./content.server";
import { TEST, env } from "./env.server";
import { email, ipOf, json, z } from "./http.server";
import { under } from "./orders.server";
import { Down, base, key, supa } from "./supa.server";

/*
  The main account's side of the site: its content here, its customers and chats in shop.server.ts.
  Signing in is separate from being a customer: its own cookies, sent only from this site's own pages.
  The database decides who the main account is and refuses everyone else (supabase/migrations),
  so nothing here is the only lock.
*/
export type Editor = { token: string; set: string[] };
async function editor(r: Request): Promise<Editor | null> {
  const p = await pass(r);
  return p.main && p.token ? { token: p.token, set: p.set } : null;
}
const no = (error: string, status = 400) => json({ error }, status);
/** Runs `work` for whoever holds an editor's session. The database checks again that they are the editor. */
export async function editing(r: Request, work: (e: Editor) => Promise<Response>) {
  try {
    const e = await editor(r);
    if (!e) return withCookies(no("login", 401), readCookie(r, "cms_rt") ? forget(r) : []);
    return withCookies(await work(e), e.set);
  } catch (e) { if (e instanceof Down) { console.error("[cms]", e.message); return no("down", 503); } throw e; }
}

export const LoginAsk = z.object({ email: z.string().trim().min(3).max(254), password: z.string().min(1).max(200) });
export async function login(r: Request, a: z.infer<typeof LoginAsk>) {
  try {
    if (!(TEST && env("RATE_LIMIT") === "off") && !((await under(`cms:${ipOf(r)}`, 10, 15)) && (await under(`cms-who:${a.email.toLowerCase()}`, 20, 15)))) return no("slow", 429);
    const t = await supa<(Partial<Tokens> & { error_code?: string }) | null>("/auth/v1/token?grant_type=password", { body: a, busy: true });
    if (t.status === 429) return no("slow", 429);
    if (!t.body?.access_token || !t.body.refresh_token) return no(t.body?.error_code === "email_not_confirmed" ? "unconfirmed" : "wrong", 401);
    const tokens = t.body as Tokens, { body: is } = await supa<string>("/rest/v1/rpc/cms_enter", { token: tokens.access_token, body: {} });
    if (is === "in") return withCookies(json({ ok: true }), keepMain(r, tokens));
    await supa("/auth/v1/logout?scope=local", { token: tokens.access_token, method: "POST" }).catch(() => {});
    return no(is === "taken" ? "taken" : is === "website" ? "website" : "failed", 403);
  } catch (e) { if (e instanceof Down) { console.error("[cms]", e.message); return no("down", 503); } throw e; }
}

/* ---------- content ---------- */
type Live = { id: string; body: unknown; published_at: string };
type Draft = { id: string; body: unknown; rev: number; updated_at: string };
export async function everything(e: Editor) {
  const [is, live, drafts] = await Promise.all([
    supa<string>("/rest/v1/rpc/cms_enter", { token: e.token, body: {} }),
    supa<Live[]>("/rest/v1/cms_live?select=id,body,published_at", { token: e.token }), supa<Draft[]>("/rest/v1/cms_drafts?select=id,body,rev,updated_at", { token: e.token })]);
  if (is.body !== "in") return no("login", 401);
  const docs: Record<string, { live: unknown; at: string | null; draft: unknown; rev: number; saved: string | null }> = {};
  const of = (id: string) => (docs[id] ??= { live: startOf(id), at: null, draft: null, rev: 0, saved: null });
  for (const id of ["site", "shop", "countries", "design", "words", ...FIXED.map((f) => `page:${f}`)]) of(id);
  for (const l of live.body) { const d = cleanDoc(l.id, l.body); if (d) Object.assign(of(l.id), { live: d, at: l.published_at }); }
  for (const l of drafts.body) { const d = cleanDoc(l.id, l.body); if (d) Object.assign(of(l.id), { draft: d, rev: l.rev, saved: l.updated_at }); }
  return json({ docs, who: claims(e.token).email ?? "" });
}

const id = z.string().max(80).regex(/^(site|shop|countries|design|words|page:[a-z0-9-]{1,60})$/), name = z.string().regex(SLUG);
export const EditAsk = z.discriminatedUnion("do", [
  z.object({ do: z.literal("save"), id, body: z.unknown(), rev: z.number().int().min(0) }),
  z.object({ do: z.literal("publish"), docs: z.record(id, z.number().int().min(1)) }),
  z.object({ do: z.literal("remove"), id }),
  z.object({ do: z.literal("move"), from: name, to: name }),
  z.object({ do: z.literal("history"), id }),
  z.object({ do: z.literal("version"), id, n: z.number().int().min(1) }),
  z.object({ do: z.literal("pictures") }),
  z.object({ do: z.literal("drop"), names: z.array(z.string().refine((n) => n !== "" && goodPicture(n))).min(1).max(100) }),
  z.object({ do: z.literal("admins") }),
  z.object({ do: z.enum(["admin-add", "admin-remove"]), email }),
  z.object({ do: z.literal("out") }),
]);
type Said = { message?: string; code?: string } | null;
/** Someone who runs the shop. `joined` is false until they have signed in with that address. */
export type Runner = { email: string; main: boolean; joined: boolean; last: string | null };
/** The database's refusals, in the few words the page knows. */
export function why(r: { status: number; body: unknown }) {
  const m = (r.body as Said)?.message ?? "";
  if (r.status === 401 || /not_editor|not_owner|row-level security|permission denied|JWT/i.test(m)) return no("login", 401);
  const a = /admin_(main|email|known|full|blocked)/.exec(m)?.[1];
  if (a) return no(`admin-${a}`, a === "main" ? 403 : a === "known" ? 409 : 400);
  if (/not_yourself/.test(m)) return no("main", 403);
  if (/cms_newer/.test(m)) return no("newer", 409);
  if (/cms_fixed/.test(m)) return no("fixed");
  if (/octet_length|check constraint/.test(m)) return no("size", 413);
  console.error("[cms]", r.status, m);
  return no("failed", 500);
}
const TAG = "site";
/** Throws away every copy of the site's pages that the CDN holds, so the change shows at once. */
async function purge() {
  stale(); await fresh();
  if (!process.env.VERCEL) return;
  const { dangerouslyDeleteByTag, waitUntil } = await import("@vercel/functions");
  const drop = () => dangerouslyDeleteByTag(TAG).catch((e: Error) => console.error("[cms] could not clear the CDN:", e.message));
  await drop();
  // A page that was being drawn while this ran may have been kept a moment too late.
  waitUntil(new Promise((r) => setTimeout(r, 3000)).then(drop));
}

export async function edit(r: Request, e: Editor, a: z.infer<typeof EditAsk>): Promise<Response> {
  const rpc = <T>(fn: string, body: unknown) => supa<T>(`/rest/v1/rpc/${fn}`, { token: e.token, body });
  const read = async <T>(path: string) => supa<T[]>(`/rest/v1/${path}`, { token: e.token });
  switch (a.do) {
    case "save": {
      const doc = a.body === null ? null : cleanDoc(a.id, a.body);
      if (a.body !== null && !doc) return no("shape");
      const slug = a.id.startsWith("page:") ? a.id.slice(5) : null;
      if (slug && TAKEN.includes(slug) && !FIXED.includes(slug)) return no("taken");
      const s = await rpc<number>("cms_save", { doc: a.id, content: doc, seen: a.rev });
      return s.status < 300 ? json({ rev: s.body, body: doc }) : why(s);
    }
    case "publish": {
      const s = await rpc<number>("cms_publish", { docs: a.docs });
      if (s.status >= 300) return why(s);
      await purge();
      return json({ ok: true, at: new Date().toISOString() });
    }
    case "remove": {
      const s = await rpc<null>("cms_remove", { doc: a.id });
      if (s.status >= 300) return why(s);
      await purge();
      return json({ ok: true });
    }
    case "move": {
      if (TAKEN.includes(a.to) || FIXED.includes(a.from)) return no("taken");
      const both = `in.("page:${a.from}","page:${a.to}")`;
      const [live, drafts] = await Promise.all([read<Live>(`cms_live?select=id,body,published_at&id=${both}`), read<Draft>(`cms_drafts?select=id,body,rev,updated_at&id=${both}`)]);
      const at = <T extends { id: string }>(list: T[], n: string) => list.find((x) => x.id === `page:${n}`);
      if (at(live.body, a.to) || at(drafts.body, a.to)) return no("taken");
      const was = at(live.body, a.from), draft = at(drafts.body, a.from);
      if (!was && !draft) return no("failed");
      // The live page first, then what was being changed on it, then the old address goes.
      if (was) {
        const s = await rpc<number>("cms_save", { doc: `page:${a.to}`, content: was.body, seen: 0 }); if (s.status >= 300) return why(s);
        const p = await rpc<number>("cms_publish", { docs: { [`page:${a.to}`]: s.body } }); if (p.status >= 300) return why(p);
      }
      let rev = 0;
      if (draft) { const s = await rpc<number>("cms_save", { doc: `page:${a.to}`, content: draft.body, seen: 0 }); if (s.status >= 300) return why(s); rev = s.body; }
      const x = await rpc<null>("cms_remove", { doc: `page:${a.from}` }); if (x.status >= 300) return why(x);
      if (was) await purge();
      return json({ ok: true, rev, live: !!was });
    }
    case "history": { const h = await read<{ n: number; at: string }>(`cms_history?select=n,id,at&id=eq.${a.id}&order=n.desc`); return h.status < 300 ? json({ versions: h.body.map(({ n, at }) => ({ n, at })) }) : why(h); }
    case "version": {
      const h = await read<{ id: string; body: unknown }>(`cms_history?select=id,body&n=eq.${a.n}`), v = h.status < 300 ? h.body[0] : null;
      return v?.id === a.id ? json({ body: cleanDoc(a.id, v.body) }) : no("failed");
    }
    case "pictures": {
      const l = await supa<{ name: string; created_at: string; metadata: { size?: number } | null }[]>("/storage/v1/object/list/site", { token: e.token, body: { prefix: "", limit: 1000, offset: 0, sortBy: { column: "created_at", order: "desc" } } });
      return l.status < 300 ? json({ pictures: l.body.filter((p) => p.name && goodPicture(p.name)).map((p) => ({ name: p.name, at: p.created_at, size: p.metadata?.size ?? 0 })) }) : why(l);
    }
    case "drop": {
      const x = await supa<unknown>("/storage/v1/object/site", { token: e.token, method: "DELETE", body: { prefixes: a.names.flatMap((n) => [n, smallOf(n)]) } });
      return x.status < 300 ? json({ ok: true }) : why(x);
    }
    case "admins": { const s = await rpc<{ main: boolean; list: Runner[] }>("admins", {}); return s.status < 300 ? json(s.body) : why(s); }
    case "admin-add": { const s = await rpc<boolean>("admin_add", { address: a.email }); return s.status < 300 ? json({ joined: s.body }) : why(s); }
    case "admin-remove": { const s = await rpc<boolean>("admin_remove", { address: a.email }); return s.status < 300 ? json({ ok: true }) : why(s); }
    case "out": {
      await supa("/auth/v1/logout?scope=local", { token: e.token, method: "POST" }).catch(() => {});
      e.set = forget(r);
      return json({ ok: true });
    }
  }
}

/* ---------- pictures ---------- */
export const MOST = 4_400_000;
const has = (b: Uint8Array, at: number, text: string) => Buffer.from(b.subarray(at, at + text.length)).toString("latin1") === text;
/** What a file really is, by how it begins. What it is called doesn't matter. No SVG: those can hold scripts. */
function kindOf(b: Uint8Array) {
  if (has(b, 0, "RIFF") && has(b, 8, "WEBP")) return "webp";
  if (has(b, 0, "\x89PNG\r\n\x1a\n")) return "png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (has(b, 0, "GIF8")) return "gif";
  if (has(b, 4, "ftypavif")) return "avif";
  return null;
}
const MIME: Record<string, string> = { webp: "image/webp", png: "image/png", jpg: "image/jpeg", gif: "image/gif", avif: "image/avif" };
const stored = (n: string) => (/_s\.\w+$/.test(n) ? n.replace(/_s(\.\w+)$/, "$1") : n);
export async function upload(r: Request, e: Editor) {
  const n = new URL(r.url).searchParams.get("name") ?? "";
  if (!n || !goodPicture(stored(n))) return no("name");
  const b = new Uint8Array(await r.arrayBuffer());
  if (b.length > MOST) return no("size", 413);
  const kind = kindOf(b);
  if (!kind || !n.endsWith(`.${kind}`)) return no("kind");
  let x: Response;
  try { x = await fetch(`${base()}/storage/v1/object/site/${n}`, { method: "POST", signal: AbortSignal.timeout(20_000), redirect: "error", headers: { apikey: key(), authorization: `Bearer ${e.token}`, "content-type": MIME[kind], "cache-control": "max-age=31536000", "x-upsert": "false" }, body: b }); } catch { throw new Down("Storage did not answer"); }
  if (x.status >= 500) throw new Down(`Storage answered ${x.status}`);
  return x.ok ? json({ name: n }) : why({ status: x.status === 400 ? 400 : x.status, body: await x.json().catch(() => null) });
}
/** Pictures come from this site's own address, so pages never load anything from elsewhere. A name is used once, so it can be kept for good. */
export async function picture(n: string) {
  const gone = () => new Response(null, { status: 404, headers: { "cache-control": "public, max-age=60" } });
  if (!goodPicture(stored(n)) || !n) return gone();
  const x = await fetch(`${base()}/storage/v1/object/public/site/${n}`, { signal: AbortSignal.timeout(15_000), redirect: "error" }).catch(() => null);
  if (!x) return new Response(null, { status: 503, headers: { "cache-control": "no-store" } });
  if (!x.ok) { await x.body?.cancel(); return gone(); }
  return new Response(x.body, { headers: { "content-type": MIME[n.split(".").pop()!], "cache-control": "public, max-age=31536000, s-maxage=31536000, immutable", "content-disposition": "inline" } });
}
