import { putBack } from "./files";
import { filesOf, type Piece } from "./model";
import { decode, encode } from "./recipe";
import { starter } from "./starters";
import { store } from "./store";

/*
  EVERY PROJECT MADE IN THIS BROWSER
  The studio writes the open one here while it changes, so starting a new one
  never takes the place of an old one. The start page lists them. `sideb.now`
  is the id of the open one, or "-" when nothing worth keeping is open.
*/
export type Kept = { id: string; name: string; at: number; recipe: string };
export const newPiece = () => `p${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
export const read = (recipe: string) => decode(recipe, 3e6);

function base<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T | undefined>((done) => {
    try {
      const r = indexedDB.open("sideb-pieces", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("pieces", { keyPath: "id" });
      r.onerror = () => done(undefined);
      r.onsuccess = () => { const db = r.result, t = db.transaction("pieces", mode), q = run(t.objectStore("pieces")); t.oncomplete = () => { db.close(); done(q.result); }; t.onerror = t.onabort = () => { db.close(); done(undefined); }; };
    } catch { done(undefined); }
  });
}
export const put = (k: Kept) => base("readwrite", (s) => s.put(k));
export const get = (id: string) => base<Kept | undefined>("readonly", (s) => s.get(id));
/** Newest first. Null when this browser keeps nothing at all, which isn't the same as an empty list. */
export async function all(): Promise<Kept[] | null> { const l = await base<Kept[]>("readonly", (s) => s.getAll()); return l ? l.filter((k) => typeof k?.id === "string" && typeof k.recipe === "string").sort((a, b) => b.at - a.at) : null; }

/** What was open last is always in the browser's quick memory. This makes sure the list has it too, also for pieces from before there was a list. */
export async function sync(): Promise<Kept[] | null> {
  const recipe = store.get("piece"), list = await all(); if (!recipe || !list) return list;
  let now = store.get("now");
  if (now === "-") return list;
  if (!now) { if (recipe === encode(starter(0))) return list; now = newPiece(); store.set("now", now); }
  const was = list.find((k) => k.id === now); if (was?.recipe === recipe) return list;
  const p = read(recipe); if (!p) return list;
  await put({ id: now, name: p.name, at: Date.now(), recipe }); return all();
}
/** The next page that opens the studio finds this one in it. */
export function show(k: Pick<Kept, "id" | "recipe">) { store.set("piece", k.recipe); store.set("now", k.id); }
/** Puts a piece in the list, or finds it there when it is already in it. */
export async function add(p: Piece): Promise<Kept> {
  const recipe = encode(p), was = (await all())?.find((k) => k.recipe === recipe); if (was) return was;
  const k = { id: newPiece(), name: p.name, at: Date.now(), recipe }; await put(k); return k;
}
export async function rename(k: Kept, name: string) {
  const p = read(k.recipe); name = name.trim().slice(0, 40); if (!p || !name || name === k.name) return;
  const recipe = encode({ ...p, name }); await put({ ...k, name, recipe }); if (store.get("now") === k.id) store.set("piece", recipe);
}
export async function copy(k: Kept, name: string) { const p = read(k.recipe); if (p) { const n = { ...p, name: name.slice(0, 40) }; await put({ id: newPiece(), name: n.name, at: Date.now(), recipe: encode(n) }); } }
export async function drop(k: Kept) { await base("readwrite", (s) => s.delete(k.id)); if (store.get("now") === k.id) { store.set("piece", ""); store.set("now", ""); } }
/** Every sound of this device a listed piece plays. */
export const sounds = (list: Kept[]) => list.flatMap((k) => read(k.recipe)?.layers.flatMap(filesOf) ?? []);
/** A file chosen on the start page waits here until the studio has opened. */
export async function hand(f: File) { store.set("ask", "file"); await putBack("hand", f); }
