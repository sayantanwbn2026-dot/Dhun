import { pass, readCookie, session, withCookies, write } from "./auth.server";
import { q } from "./db.server";
import { APART, random } from "./env.server";
import { ipOf, json, z, email } from "./http.server";
import { nudge } from "./jobs.server";
import { under } from "./orders.server";
import { enqueue } from "./outbox.server";
import { staffList } from "./staff.server";
import { Down, supa } from "./supa.server";

/*
  The visitor's side of the chat. It is kept in Supabase, whose rules decide which one chat a visitor can read
  (supabase/migrations). Someone signed in has their account's. Anyone else has the one whose secret sits in an
  HttpOnly cookie here, so no script and no link can hand it to another person.
*/
export type Line = { id: number; us: boolean; text: string; at: string };
export type Chat = { email: string | null; account: boolean; unread: number; messages: Line[] };
const DAYS = 60 * 60 * 24 * 180;
/** Tells pages only that there is a chat, so everyone else's pages never ask. */
const talking = (r: Request, on: boolean) => write(r, "x", "", 0).replace(/^\S+;/, `dhun_talk=${on ? 1 : ""};`).replace("; HttpOnly", "").replace("Max-Age=0", `Max-Age=${on ? DAYS : 0}`);
const WHY: Record<string, [string, number]> = { chat_slow: ["slow", 429], chat_wait: ["wait", 429], chat_busy: ["busy", 503], chat_size: ["size", 400], chat_email: ["email", 400], chat_main: ["main", 403], blocked: ["blocked", 403] };
const refusal = (body: unknown) => { const [error, status] = WHY[(body as { message?: string } | null)?.message ?? ""] ?? ["server", 500]; return json({ error }, status); };
const down = (e: unknown) => { if (e instanceof Down) { console.error("[chat]", e.message); return json({ error: "down" }, 503); } throw e; };

export async function readChat(r: Request) {
  const secret = readCookie(r, "chat"), u = new URL(r.url).searchParams;
  try {
    const p = await pass(r);
    if (p.main) return withCookies(json({ main: true, chat: null }), p.set);
    if (!p.token && !secret) return withCookies(json({ chat: null }), /dhun_talk=1/.test(r.headers.get("cookie") ?? "") ? [talking(r, false)] : []);
    const a = await supa<Chat | null>("/rest/v1/rpc/chat_read", { ...(p.token ? { token: p.token } : {}), body: { secret, since: Math.max(0, Math.trunc(Number(u.get("since")) || 0)), looking: u.get("look") === "1" } });
    if (a.status >= 300) return a.status === 401 ? json({ chat: null }) : refusal(a.body);
    // Written before signing in, and in their account's chat from now on.
    const set = [...p.set, ...(p.token && secret ? [write(r, "chat", "", 0)] : []), talking(r, !!a.body)];
    return withCookies(json({ chat: a.body }), set);
  } catch (e) { return down(e); }
}

export const ChatAsk = z.union([
  z.object({ text: z.string().trim().min(1).max(2000), page: z.string().max(80).regex(/^\/[\w/-]*$/).optional() }),
  z.object({ email: z.union([z.literal(""), email]) }),
]);
export async function writeChat(r: Request, a: z.infer<typeof ChatAsk>) {
  try {
    if (!(await under(`chat:${ipOf(r)}`, 60, 10))) return json({ error: "slow" }, 429);
    // The database would refuse a stranger's pass as well. Asking here first gives a clean answer.
    const s = r.headers.get("cookie")?.includes("dhun_") ? await session(r) : null, had = readCookie(r, "chat"), secret = had ?? (s ? null : random(32));
    if (s?.me.owner) return withCookies(json({ error: "main" }, 403), s.set);
    // Starting one chat after another would use up the room other guests need.
    if (!s && !had && !(await under(`chat-new:${ipOf(r)}`, 8, 60))) return json({ error: "slow" }, 429);
    const to = s ? { token: s.token } : {};
    if ("email" in a) {
      const x = await supa<boolean>("/rest/v1/rpc/chat_email", { ...to, body: { address: a.email, secret } });
      return x.status < 300 ? json({ ok: x.body }) : refusal(x.body);
    }
    const x = await supa<Line & { first: boolean }>("/rest/v1/rpc/chat_say", { ...to, body: { words: a.text, secret, from_page: a.page ?? null } });
    if (x.status >= 300) return withCookies(refusal(x.body), s?.set ?? []);
    const { first, ...line } = x.body;
    if (first && !APART) { for (const who of staffList()) await enqueue(q, "message", null, { to: who, text: a.text.slice(0, 600) }); nudge(); }
    return withCookies(json({ line }), [...(s?.set ?? []), s ? (had ? write(r, "chat", "", 0) : "") : write(r, "chat", secret!, DAYS), talking(r, true)].filter(Boolean));
  } catch (e) { return down(e); }
}
