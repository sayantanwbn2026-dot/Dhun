import { useSyncExternalStore } from "react";
import { FIXED } from "@/content/defaults";
import { SMALL, smallOf } from "@/content/Pic";
import { cleanDoc, same } from "@/content/schema";
import { put } from "@/content/store";
import type { Docs, PageCard, PageDoc } from "@/content/types";

/*
  What is open in /admin. Every change is kept on the server a moment after it
  is made, as a draft only the editor can see. Publishing makes drafts live.
*/
export type Doc = { live: unknown; at: string | null; draft: unknown; rev: number; saved: string | null };
export type Picture = { name: string; at: string; size: number };
type Step = { id: string; from: unknown; to: unknown; at: number; tag: string };
export const st = {
  phase: "wait" as "wait" | "out" | "in" | "down",
  who: "", docs: {} as Record<string, Doc>, now: {} as Record<string, unknown>,
  busy: 0, trouble: "" as "" | "down" | "newer" | "size",
  undo: [] as Step[], redo: [] as Step[],
  pictures: null as Picture[] | null,
  toast: "",
  /** How many chats have something new in them. */
  fresh: 0,
  /** What Orders looks for when it is opened from a customer. Kept out of the address. */
  seek: "",
};
let version = 0;
const subs = new Set<() => void>();
const drew = () => { version++; subs.forEach((f) => f()); };
export const useAdmin = () => { useSyncExternalStore((f) => { subs.add(f); return () => void subs.delete(f); }, () => version, () => version); return st; };

/* ---------- talking to the server ---------- */
export class Refused extends Error { constructor(public why: string) { super(why); } }
async function send<T>(url: string, body?: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch(url, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); } catch { throw new Refused("down"); }
  const out = await r.json().catch(() => ({ error: "down" })) as T & { error?: string };
  if (!r.ok) { if (out.error === "login" && st.phase === "in") { st.phase = "out"; drew(); } throw new Refused(out.error ?? "down"); }
  return out;
}
export const ask = <T,>(body: unknown) => send<T>("/api/admin", body);
/** Customers and chats. What is asked goes in the body, so no name or address ends up in a log. */
export const shop = <T,>(body: unknown) => send<T>("/api/admin/shop", body);
/** The orders, which staff see at /desk too. */
export async function desk<T>(find: string): Promise<T> {
  let r: Response;
  try { r = await fetch("/api/desk", { headers: { "x-find": encodeURIComponent(find) } }); } catch { throw new Refused("down"); }
  if (!r.ok) throw new Refused(r.status === 401 ? "login" : "down");
  return (await r.json()) as T;
}
let toastTimer = 0;
export const say = (text: string) => { st.toast = text; clearTimeout(toastTimer); toastTimer = window.setTimeout(() => { st.toast = ""; drew(); }, 4500); drew(); };
export const REASONS: Record<string, string> = {
  down: "The server didn't answer. Check your connection and try again.", failed: "That didn't work. Try again.", login: "Sign in again to carry on.",
  taken: "That address is already used. Choose another.", size: "That is too large to save.", newer: "This was changed in another window. Load the newest version first.",
  kind: "That file isn't a picture this site can show. Use a JPG, PNG, WebP, GIF or AVIF.", fixed: "This page is part of the shop, so it can't be removed.",
};
export const reason = (e: unknown) => REASONS[(e as Refused).why] ?? REASONS.failed;

export async function open() {
  try {
    const { docs, who } = await send<{ docs: Record<string, Doc>; who: string }>("/api/admin");
    Object.assign(st, { docs, who, phase: "in", undo: [], redo: [], trouble: "", now: Object.fromEntries(Object.entries(docs).map(([id, d]) => [id, d.draft ?? d.live])) });
    hereToo("shop"); hereToo("countries");
  } catch (e) { st.phase = (e as Refused).why === "login" ? "out" : "down"; }
  drew();
}
export async function login(email: string, password: string) { await send("/api/admin/login", { email, password }); await open(); }
export async function leave() { await flush(); await ask({ do: "out" }).catch(() => {}); st.phase = "out"; st.pictures = null; drew(); }

/* ---------- new messages ---------- */
let bell = 0;
export const setFresh = (n: number) => { if (n !== st.fresh) { st.fresh = n; drew(); } };
/** Looks for new chats while the editor is open, and says so on the screen's corner if that was asked for. */
export function listen() {
  const look = async () => {
    try {
      const { unread } = await shop<{ unread: number }>({ do: "count" });
      if (unread > st.fresh && document.hidden && "Notification" in window && Notification.permission === "granted") new Notification("Someone wrote to you", { body: "Open Chats to answer.", tag: "chat" });
      setFresh(unread);
    } catch { /* the next look tries again */ }
    bell = window.setTimeout(() => void look(), document.hidden ? 60_000 : 20_000);
  };
  void look();
  return () => clearTimeout(bell);
}

/* ---------- changing ---------- */
export const isChanged = (id: string) => { const d = st.docs[id]; return !!d && (d.at === null && !FIXED.includes(id.slice(5)) && id.startsWith("page:") ? true : !same(st.now[id], d.live)); };
export const changed = () => Object.keys(st.docs).filter(isChanged);
const timers = new Map<string, number>(), running = new Map<string, Promise<void>>();

/** The forms show what "{price}" will read as, so changed prices count here before they are published. */
const hereToo = (id: string) => { if (id === "shop" || id === "countries") put({ [id]: cleanDoc(id, st.now[id]) } as Docs); };
/** A save waits for a publish that is under way, or the two would trip over each other. */
let going: Promise<unknown> | null = null;

function set(id: string, to: unknown) {
  st.now = { ...st.now, [id]: to };
  hereToo(id);
  clearTimeout(timers.get(id));
  timers.set(id, window.setTimeout(() => void save(id), 700));
  drew();
}
/** `tag` says which box is being typed in, so a whole sentence is undone at once and not letter by letter. */
export function change(id: string, to: unknown, tag = "") {
  const from = st.now[id], last = st.undo.at(-1), t = Date.now();
  if (same(from, to)) return;
  if (tag && last?.id === id && last.tag === tag && t - last.at < 1500) { last.to = to; last.at = t; }
  else st.undo = [...st.undo.slice(-99), { id, from, to, at: t, tag }];
  st.redo = [];
  set(id, to);
}
export function undo() { const s = st.undo.at(-1); if (!s) return null; st.undo = st.undo.slice(0, -1); st.redo = [...st.redo, { ...s, at: 0 }]; set(s.id, s.from); return s.id; }
export function redo() { const s = st.redo.at(-1); if (!s) return null; st.redo = st.redo.slice(0, -1); st.undo = [...st.undo, { ...s, at: 0 }]; set(s.id, s.to); return s.id; }

async function save(id: string): Promise<void> {
  clearTimeout(timers.get(id)); timers.delete(id);
  while (going) await going.catch(() => {});
  const before = running.get(id);
  if (before) { await before; return waiting(id) ? save(id) : undefined; }
  if (!st.docs[id] || !waiting(id)) return;
  const work = (async () => {
    const d = st.docs[id], what = st.now[id], own = d.at === null && id.startsWith("page:") && !FIXED.includes(id.slice(5));
    st.busy++; drew();
    try {
      const { rev } = await ask<{ rev: number }>({ do: "save", id, body: !own && same(what, d.live) ? null : what, rev: d.rev });
      st.docs = { ...st.docs, [id]: { ...d, draft: rev ? what : null, rev, saved: new Date().toISOString() } };
      st.trouble = "";
    } catch (e) { const why = (e as Refused).why; st.trouble = why === "newer" || why === "size" ? why : "down"; if (why === "down") timers.set(id, window.setTimeout(() => void save(id), 6000)); }
    st.busy--; drew();
  })();
  running.set(id, work);
  await work;
  running.delete(id);
  if (waiting(id) && !st.trouble) return save(id);
}
/** True while the server doesn't have the newest version of this part. */
const waiting = (id: string) => { const d = st.docs[id]; return !!d && !same(st.now[id], d.draft ?? d.live); };
export const unsaved = () => Object.keys(st.docs).some(waiting);
export async function flush() { await Promise.all(Object.keys(st.docs).filter(waiting).map(save)); }

/** Puts these parts on the site, all together. */
export async function publish(ids: string[]) {
  await flush();
  if (st.trouble) throw new Refused(st.trouble);
  const docs = Object.fromEntries(ids.filter((id) => st.docs[id]?.rev).map((id) => [id, st.docs[id].rev]));
  if (!Object.keys(docs).length) return;
  const work = going = ask<{ at: string }>({ do: "publish", docs });
  try {
    const { at } = await work;
    for (const id of Object.keys(docs)) st.docs[id] = { live: st.docs[id].draft, at, draft: null, rev: 0, saved: null };
    st.docs = { ...st.docs };
  } finally { going = null; }
  say(ids.length === 1 ? "Published. The site shows it now." : `Published ${ids.length} changes. The site shows them now.`);
}
export const discard = (id: string) => change(id, structuredClone(st.docs[id].live));

/* ---------- pages ---------- */
export const pageIds = () => Object.keys(st.docs).filter((id) => id.startsWith("page:")).sort((a, b) => { const x = FIXED.indexOf(a.slice(5)), y = FIXED.indexOf(b.slice(5)); return x >= 0 && y >= 0 ? x - y : x >= 0 ? -1 : y >= 0 ? 1 : pageOf(a).name.localeCompare(pageOf(b).name); });
export const pageOf = (id: string) => st.now[id] as PageDoc;
export const own = (id: string) => id.startsWith("page:") && !FIXED.includes(id.slice(5));
/** What the pages that list other pages need to know about each one the owner made. */
export const cards = (): Record<string, PageCard> => Object.fromEntries(pageIds().filter(own).map((id) => { const { blocks: _, ...card } = pageOf(id); return [id.slice(5), card]; }));
export async function addPage(slug: string, page: PageDoc) {
  const id = `page:${slug}`, body = cleanDoc(id, page);
  if (st.docs[id]) throw new Refused("taken");
  const { rev } = await ask<{ rev: number }>({ do: "save", id, body, rev: 0 });
  st.docs = { ...st.docs, [id]: { live: body, at: null, draft: body, rev, saved: new Date().toISOString() } };
  st.now = { ...st.now, [id]: body };
  drew();
  return id;
}
const without = <T,>(o: Record<string, T>, id: string) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== id));
const forgetSteps = (id: string) => { st.undo = st.undo.filter((s) => s.id !== id); st.redo = st.redo.filter((s) => s.id !== id); };
export async function removePage(id: string) {
  await flush(); await ask({ do: "remove", id });
  st.docs = without(st.docs, id); st.now = without(st.now, id); forgetSteps(id); say("Page deleted.");
}
export async function movePage(id: string, slug: string) {
  await flush();
  const to = `page:${slug}`;
  await ask({ do: "move", from: id.slice(5), to: slug });
  forgetSteps(id); await open(); say("The page has its new address.");
  return to;
}

/* ---------- pictures ---------- */
export async function loadPictures(force = false) { if (st.pictures && !force) return; st.pictures = (await ask<{ pictures: Picture[] }>({ do: "pictures" })).pictures; drew(); }
/** Where a picture is used, by the name of the page or part. */
export const usedIn = (name: string) => Object.keys(st.now).filter((id) => JSON.stringify(st.now[id]).includes(name) || JSON.stringify(st.docs[id].live).includes(name));
export async function dropPicture(name: string) { await ask({ do: "drop", names: [name] }); st.pictures = st.pictures?.filter((p) => p.name !== name) ?? null; say("Picture deleted."); }

const WIDE = 2200;
/** Large photos are made smaller here, before they are sent, so pages stay quick for visitors. */
export async function addPicture(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp|gif|avif|heic|heif|bmp)$/.test(file.type)) throw new Refused("kind");
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => { throw new Refused("kind"); });
  const base = (file.name.replace(/\.\w+$/, "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "picture") + "-" + Math.random().toString(36).slice(2, 7);
  const draw = async (most: number) => {
    const k = Math.min(1, most / bmp.width), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k)), c = document.createElement("canvas");
    c.width = w; c.height = h;
    const x = c.getContext("2d")!; x.imageSmoothingQuality = "high"; x.drawImage(bmp, 0, 0, w, h);
    const make = (type: string, q?: number) => new Promise<Blob | null>((r) => c.toBlob(r, type, q));
    // Some browsers can't write WebP and hand back a PNG instead.
    let b = await make("image/webp", 0.86); if (b && b.type !== "image/webp" && file.type === "image/jpeg") b = await make("image/jpeg", 0.86);
    if (!b) throw new Refused("kind");
    return { b, w, h, ext: { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" }[b.type] ?? "png" };
  };
  // Moving pictures would lose their movement on the way through, so they go as they are.
  const as = file.type === "image/gif" ? { b: file as Blob, w: bmp.width, h: bmp.height, ext: "gif" } : await draw(WIDE);
  const name = `${base}_${as.w}x${as.h}.${as.ext}`;
  const put = async (n: string, b: Blob) => {
    const r = await fetch(`/api/admin/media?name=${n}`, { method: "POST", headers: { "content-type": "application/octet-stream" }, body: b }).catch(() => { throw new Refused("down"); });
    if (!r.ok) throw new Refused(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "failed");
  };
  if (as.b.size > 4_300_000) throw new Refused("size");
  if (as.w > SMALL) { const s = as.ext === "gif" ? { b: as.b } : await draw(SMALL); await put(smallOf(name), s.b); }
  await put(name, as.b);
  st.pictures = [{ name, at: new Date().toISOString(), size: as.b.size }, ...(st.pictures ?? [])];
  drew();
  return name;
}
