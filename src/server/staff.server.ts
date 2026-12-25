import { readCookie, session, write } from "./auth.server";
import { q } from "./db.server";
import { APART, env, hash, same, sign, siteUrl } from "./env.server";
import { enqueue } from "./outbox.server";

/** Named in the server's own settings. */
export const named = () => (env("DESK_STAFF") ?? "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
/** Everyone who may help with orders: those, and the ones the main account added on its dashboard. */
const listed = async (who: string) => named().includes(who) || (!APART && (await q("select 1 from staff where email = $1", [who])).length > 0);
const pack = (kind: string, who: string, minutes: number) => { const body = Buffer.from(JSON.stringify([who, Date.now() + minutes * 60_000])).toString("base64url"); return `${body}.${sign(kind, body)}`; };
async function unpack(kind: string, t: string | null | undefined) {
  const [body, mac] = (t ?? "").split(".");
  if (!body || !mac || !same(mac, sign(kind, body))) return null;
  const [who, until] = JSON.parse(Buffer.from(body, "base64url").toString()) as [string, number];
  // Taking someone off the list locks them out at once.
  return until > Date.now() && (await listed(who)) ? who : null;
}
export async function sendLogin(who: string) {
  if (await listed(who.toLowerCase())) await enqueue(q, "login", null, { to: who.toLowerCase(), href: `${siteUrl()}/desk#enter=${pack("desk-link", who.toLowerCase(), 15)}` });
}
export async function enter(r: Request, link: string) {
  const who = await unpack("desk-link", link);
  if (!who) return null;
  const used = await q("insert into limits (key, hits, until) values ($1, 1, now() + interval '20 minutes') on conflict (key) do nothing returning key", [hash(`login:${link}`)]);
  return used.length ? { who, cookie: write(r, "desk", pack("desk", who, 720), 43_200, "Strict") } : null;
}
/** Staff by sign-in link, or the main account. `set` holds renewed cookies to send back. */
export async function staffOf(r: Request): Promise<{ who: string; owner: boolean; set: string[] } | null> {
  const s = await session(r).catch(() => null);
  if (s?.me.owner) return { who: s.me.email, owner: true, set: s.set };
  const who = await whoIs(r);
  return who ? { who, owner: false, set: s?.set ?? [] } : null;
}
const whoIs = (r: Request) => unpack("desk", readCookie(r, "desk"));
