import { useSyncExternalStore } from "react";
import { dash, seen, st, type Refused } from "@/admin/state";
import type { Todo } from "@/server/dash.server";

/* What waits for the main account. Every screen of the dashboard counts from here. */
export const now = {
  todo: null as Todo | null,
  /** What Orders looks for when it is opened from somewhere else. Kept out of the address. */
  seek: "",
};
let version = 0, bell = 0;
const subs = new Set<() => void>();
const drew = () => { version++; subs.forEach((f) => f()); };
export const useNow = () => { useSyncExternalStore((f) => { subs.add(f); return () => void subs.delete(f); }, () => version, () => version); return now; };

export async function look() {
  const t = await dash<Todo>({ do: "todo" }), was = now.todo;
  if (was && document.hidden && "Notification" in window && Notification.permission === "granted") {
    if (t.unread > was.unread) new Notification("Someone wrote to you", { body: "Open Chats to answer.", tag: "chat" });
    if (t.deliver > was.deliver) new Notification("A new order is waiting", { body: "Open Orders to deliver it.", tag: "order" });
  }
  now.todo = t; drew();
  return t;
}
/** Only what the server says after signing in decides who gets in. */
export async function enter() {
  try { const { who } = await look(); seen({ who, phase: "in" }); } catch (e) { seen({ phase: (e as Refused).why === "login" ? "out" : "down" }); }
}
export const setUnread = (n: number) => { if (now.todo && now.todo.unread !== n) { now.todo = { ...now.todo, unread: n }; drew(); } };
/** Looks again while the dashboard is open, and tells the screen's corner if that was asked for. */
export function keepLooking() {
  let gone = false;
  const next = () => { bell = window.setTimeout(async () => { if (st.phase === "in") await look().catch(() => { /* the next look tries again */ }); if (!gone) next(); }, document.hidden ? 60_000 : 20_000); };
  next();
  return () => { gone = true; clearTimeout(bell); };
}
