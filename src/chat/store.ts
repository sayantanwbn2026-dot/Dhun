import { useSyncExternalStore } from "react";
import type { Chat, Line } from "@/server/chat.server";
import { ask, send } from "@/shop/api";
import { k, w } from "@/content/say";
export type { Line };

/*
  The visitor's one chat with the shop. The button, the panel and the Help page all show this same one.
  It asks often while someone is looking, seldom while they aren't, and never for a visitor who has no chat.
*/
type State = { phase: "new" | "asking" | "ready" | "down" | "main"; open: boolean; chat: Chat | null; start: string; unread: number };
let s: State = { phase: "new", open: false, chat: null, start: "", unread: 0 };
const START = s, subs = new Set<() => void>();
const set = (p: Partial<State>) => { s = { ...s, ...p }; subs.forEach((f) => f()); };
export const useChat = () => useSyncExternalStore((f) => { subs.add(f); return () => void subs.delete(f); }, () => s, () => START);

/** Opens the chat over the page. `start` is put in the box when nothing has been typed yet. */
export const openChat = (start = "") => set({ open: true, start });
export const closeChat = () => set({ open: false });

/** Cookies that say only "there may be a chat". Everyone else's pages never ask. */
const maybe = () => /(?:^|;\s*)dhun_(?:talk|in)=1/.test(document.cookie);
/** How many places on the page are showing the chat right now. */
let looking = 0, timer = 0, running: Promise<void> | null = null, quiet = Date.now();
const last = () => s.chat?.messages.at(-1)?.id ?? 0;

const merge = (old: Line[], more: Line[]) => (more.length ? [...old, ...more.filter((m) => !old.some((o) => o.id === m.id))].sort((a, b) => a.id - b.id) : old);
function look(): Promise<void> {
  return (running ??= (async () => {
    clearTimeout(timer);
    const seen = looking > 0 && !document.hidden, since = last();
    try {
      const r = await ask(`/api/chat?since=${since}${seen ? "&look=1" : ""}`, { signal: AbortSignal.timeout(12_000) });
      if (!r.ok) throw new Error();
      const { chat, main } = (await r.json()) as { chat: Chat | null; main?: boolean };
      if (chat?.messages.length) quiet = Date.now();
      set(main ? { phase: "main", chat: null, unread: 0 } : { phase: "ready", chat: chat && { ...chat, messages: merge(s.chat?.messages ?? [], chat.messages) }, unread: seen ? 0 : (chat?.unread ?? 0) });
    } catch { if (s.phase !== "ready") set({ phase: "down" }); }
    running = null; plan();
  })());
}
function plan() {
  clearTimeout(timer);
  if (s.phase === "main" || (!s.chat && s.phase === "ready" && !looking)) return;
  const calm = Date.now() - quiet > 180_000;
  timer = window.setTimeout(() => void look(), document.hidden ? 90_000 : looking ? (s.chat ? (calm ? 15_000 : 4000) : 60_000) : s.chat && !calm ? 12_000 : 45_000);
}
/** For the button: finds out once whether an answer is waiting. */
export const begin = () => { if (s.phase === "new" && maybe()) { set({ phase: "asking" }); void look(); } };
/** Call while the chat is on the screen. Gives back how to stop. */
export function watch() {
  looking++; quiet = Date.now();
  if (s.phase === "new" || s.phase === "down") set({ phase: "asking" });
  void look().then(() => { if (s.unread && looking) void look(); });
  return () => { looking--; plan(); };
}
export const again = () => { set({ phase: "asking" }); void look(); };
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => { if (!document.hidden && (looking || s.chat)) void look(); });

const SAY: Record<string, string> = {
  slow: k("That was a lot of messages. Wait a few minutes, then send it again."),
  wait: k("We have your messages. You can write more once we've answered."),
  busy: k("The chat is very busy right now. Try again in a few minutes."),
  size: k("That message is too long. Send it in two parts."),
  email: k("That doesn't look like a working email address."),
  blocked: k("This account has been closed by the shop."),
  main: k("You're signed in as the main account, so there is nobody to write to."),
  down: k("Not sent. Check your connection and try again."),
};
const why = (error?: string) => w(SAY[error ?? ""] ?? SAY.down);

/** Empty when it went through, or else what to tell them. */
export async function say(text: string): Promise<string> {
  const page = /^\/[\w/-]*$/.test(location.pathname) ? location.pathname.slice(0, 80) : undefined;
  const r = await send<{ line?: Line; error?: string }>("/api/chat", { text, page }).catch(() => null), line = r?.body.line;
  if (!line) return why(r?.body.error);
  quiet = Date.now();
  set({ phase: "ready", unread: 0, chat: { email: null, account: false, ...s.chat, unread: 0, messages: merge(s.chat?.messages ?? [], [line]) } });
  void look();
  return "";
}
export async function leaveEmail(email: string): Promise<string> {
  const r = await send<{ ok?: boolean; error?: string }>("/api/chat", { email }).catch(() => null);
  if (!r?.body.ok) return why(r?.body.error);
  if (s.chat) set({ chat: { ...s.chat, email: email || null } });
  return "";
}
