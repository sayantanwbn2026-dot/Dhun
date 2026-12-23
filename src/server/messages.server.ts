import { q, tx, type Row } from "./db.server";
import { enqueue } from "./outbox.server";
import { log } from "./orders.server";
import { staffList } from "./staff.server";

export type MessageIn = { email: string; topic: string; order: string; text: string };
/** Kept first, then the staff hear about it, in one go. An order number only counts as theirs when the address on it matches. */
export const leave = (m: MessageIn) => tx(async (q) => {
  const ref = m.order.replace(/[^0-9a-z]/gi, "").toUpperCase().slice(0, 20) || null;
  const [o] = ref ? await q("select id from orders where public_id = $1 and lower(email) = lower($2)", [ref, m.email]) : [];
  const [made] = await q("insert into messages (email, topic, order_ref, order_id, body) values ($1,$2,$3,$4,$5) returning id", [m.email, m.topic, ref, o?.id ?? null, m.text]);
  for (const to of staffList()) await enqueue(q, "message", null, { to, topic: m.topic, text: m.text.slice(0, 600) }, `message:${made.id}:${to}`);
});

/** Everything not answered yet, oldest first, or what matches a search. */
export async function messageList(find: string) {
  const term = find.trim();
  const rows = term
    ? await q("select m.*, o.public_id from messages m left join orders o on o.id = m.order_id where lower(m.email) = lower($1) or m.order_ref = upper($1) order by m.id desc limit 50", [term])
    : await q("select m.*, o.public_id from messages m left join orders o on o.id = m.order_id where m.status = 'open' order by m.id limit 200");
  return rows.map((m: Row) => ({
    id: m.id as number, email: m.email as string, topic: m.topic as string, text: m.body as string, at: m.created_at as Date,
    order: (m.public_id ?? null) as string | null, said: (m.public_id ? null : m.order_ref) as string | null,
    done: m.status === "done", answer: m.answer as string | null, by: m.answered_by as string | null,
  }));
}
export type Message = Awaited<ReturnType<typeof messageList>>[number];

export async function answer(who: string, id: number, text: string): Promise<string | null> {
  return tx(async (q) => {
    const [m] = await q("select * from messages where id = $1 for update", [id]);
    if (!m) return "This message is gone.";
    if (m.status === "done") return "Someone has already dealt with this one.";
    await q("update messages set status = 'done', answer = $2, answered_by = $3, done_at = now() where id = $1", [id, text || null, who]);
    if (text) await enqueue(q, "answer", null, { to: m.email, text, asked: m.body, order: m.order_ref }, `answer:${id}`);
    await log(q, who, text ? "Answered a message" : "Closed a message", m.order_id);
    return null;
  });
}
