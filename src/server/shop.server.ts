import { why, type Editor } from "./cms.server";
import { q } from "./db.server";
import { APART } from "./env.server";
import { json, z } from "./http.server";
import { nudge } from "./jobs.server";
import { buyers, ordersOf, unlink, type MyOrder } from "./orders.server";
import { enqueue } from "./outbox.server";
import { supa } from "./supa.server";
import type { Line } from "./chat.server";

/*
  The main account's customers and chats. Every call goes to the database with the main account's own pass, and the
  database refuses it from anyone else, so this file never has to be the lock. What is asked travels in the body, never
  in an address, because addresses end up in logs.
*/
export type ChatRow = { id: string; person: string | null; name: string | null; email: string | null; guest: boolean; page: string | null; done: boolean; last_at: string; last: string | null; last_us: boolean; unread: number };
export type ChatList = { open: number; unread: number; chats: ChatRow[] };
export type OpenChat = { id: string; person: string | null; name: string | null; blocked: boolean; email: string | null; guest: boolean; page: string | null; done: boolean; seen: string | null; since: string; messages: Line[] };
export type PersonRow = { id: string; name: string | null; email: string; phone: string | null; city: string | null; country: string | null; blocked: boolean; complete: boolean; created_at: string; last_in: string | null; labels: string[]; noted: boolean };
export type Show = "all" | "new" | "unfinished" | "blocked";
export type People = { total: number; counts: Record<Show, number>; labels: string[]; people: PersonRow[] };
export type Person = Omit<PersonRow, "noted"> & { note: string; ways: string[]; signed_in: number; pieces: number; chat: string | null };
export type Buyer = Awaited<ReturnType<typeof buyers>>[number];
export type PersonOrder = Omit<MyOrder, "href">;

const id = z.uuid(), find = z.string().max(200).default("");
export const ShopAsk = z.discriminatedUnion("do", [
  z.object({ do: z.literal("count") }),
  z.object({ do: z.literal("chats"), find, show: z.enum(["open", "done", "all"]) }),
  z.object({ do: z.literal("chat"), id, since: z.number().int().min(0).default(0) }),
  z.object({ do: z.literal("answer"), id, text: z.string().trim().min(1).max(2000) }),
  z.object({ do: z.literal("with"), person: id }),
  z.object({ do: z.literal("close"), id, done: z.boolean() }),
  z.object({ do: z.literal("drop"), id }),
  z.object({ do: z.literal("people"), find, show: z.enum(["all", "new", "unfinished", "blocked"]), label: z.string().max(24).default(""), skip: z.number().int().min(0).default(0), take: z.number().int().min(1).max(1000).default(50) }),
  z.object({ do: z.literal("buyers"), find }),
  z.object({ do: z.literal("person"), id }),
  z.object({ do: z.literal("note"), id, note: z.string().max(4000), labels: z.array(z.string().trim().min(1).max(24)).max(8) }),
  z.object({ do: z.literal("block"), id, on: z.boolean() }),
  z.object({ do: z.literal("leave"), id }),
  z.object({ do: z.literal("erase"), id }),
]);
export async function shop(e: Editor, a: z.infer<typeof ShopAsk>): Promise<Response> {
  const rpc = async <T>(fn: string, body: unknown) => supa<T>(`/rest/v1/rpc/${fn}`, { token: e.token, body });
  const out = async (fn: string, body: unknown, name: string) => { const r = await rpc<unknown>(fn, body); return r.status >= 300 ? why(r) : r.body === null || r.body === false ? json({ error: "gone" }, 404) : json({ [name]: r.body }); };
  switch (a.do) {
    case "count": return out("chat_count", {}, "unread");
    case "chats": return out("chats", { find: a.find, show_: a.show }, "list");
    case "chat": return out("chat_open", { chat: a.id, since: a.since }, "chat");
    case "answer": {
      const r = await rpc<(Line & { tell: string | null }) | null>("chat_answer", { chat: a.id, words: a.text });
      if (r.status >= 300) return why(r);
      if (!r.body) return json({ error: "gone" }, 404);
      const { tell, ...line } = r.body;
      // They aren't looking, so it goes to their inbox too. A practice shop sends no emails.
      if (tell && !APART) { await enqueue(q, "answer", null, { to: tell, text: a.text }); nudge(); }
      return json({ line, mailed: !!tell && !APART });
    }
    case "with": return out("chat_with", { person: a.person }, "id");
    case "close": return out("chat_close", { chat: a.id, done_: a.done }, "ok");
    case "drop": return out("chat_delete", { chat: a.id }, "ok");
    case "people": return out("customers", { find: a.find, show_: a.show, label: a.label, skip_: a.skip, take_: a.take }, "list");
    case "buyers": {
      const r = await rpc<number>("chat_count", {}); // the orders are in the shop's own database, so first make sure who is asking
      return r.status >= 300 ? why(r) : json({ practice: APART, buyers: APART ? [] : await buyers(a.find) });
    }
    case "person": {
      const r = await rpc<Person | null>("customer", { person: a.id });
      if (r.status >= 300) return why(r);
      if (!r.body) return json({ error: "gone" }, 404);
      const orders: PersonOrder[] = APART ? [] : (await ordersOf(r.body.id, r.body.email)).map(({ href: _, ...o }) => o);
      return json({ person: r.body, orders, practice: APART });
    }
    case "note": return out("customer_save", { person: a.id, note_: a.note, labels_: a.labels }, "ok");
    case "block": return out("set_blocked", { person: a.id, on_: a.on }, "ok");
    case "leave": return out("customer_out", { person: a.id }, "ok");
    case "erase": {
      const r = await rpc<boolean>("customer_delete", { person: a.id });
      if (r.status >= 300) return why(r);
      if (!r.body) return json({ error: "gone" }, 404);
      if (!APART) await unlink(a.id);
      return json({ ok: true });
    }
  }
}
