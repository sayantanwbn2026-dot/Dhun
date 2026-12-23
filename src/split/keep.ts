/*
  Songs that were taken apart stay in this browser, so opening one again takes a
  moment instead of minutes. The newest three. Nothing is sent anywhere.
*/
export type Kept = { id: string; name: string; artist: string; at: number; frames: number; loud: number; peaks: Uint8Array[]; parts: Blob[] };
export type Card = Pick<Kept, "id" | "name" | "artist" | "at" | "frames">;
const MOST = 3;
function base<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T | undefined>((done) => {
    try {
      const r = indexedDB.open("split", 1);
      r.onupgradeneeded = () => { r.result.createObjectStore("songs", { keyPath: "id" }); r.result.createObjectStore("cards", { keyPath: "id" }); };
      r.onerror = () => done(undefined);
      r.onsuccess = () => { const db = r.result, t = db.transaction(["songs", "cards"], mode); let q: IDBRequest<T>; try { q = run(t.objectStore("songs")); } catch { db.close(); return done(undefined); } t.oncomplete = () => { db.close(); done(q.result); }; t.onerror = t.onabort = () => { db.close(); done(undefined); }; };
    } catch { done(undefined); }
  });
}
const cards = <T,>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>) => base(mode, (s) => run(s.transaction.objectStore("cards")));
export const list = async () => (((await cards("readonly", (s) => s.getAll())) ?? []) as Card[]).sort((a, b) => b.at - a.at);
export const open = (id: string) => base("readonly", (s) => s.get(id)) as Promise<Kept | undefined>;
export const drop = (id: string) => base("readwrite", (s) => { s.transaction.objectStore("cards").delete(id); return s.delete(id); });
/** False when this browser has no room for it. */
export async function keep(k: Kept) {
  for (const c of (await list()).filter((c) => c.id !== k.id).slice(MOST - 1)) await drop(c.id);
  const { id, name, artist, at, frames } = k, done = await base("readwrite", (s) => { s.transaction.objectStore("cards").put({ id, name, artist, at, frames }); return s.put(k); });
  return done !== undefined;
}
