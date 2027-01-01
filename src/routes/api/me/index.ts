import { createFileRoute } from "@tanstack/react-router";
import { COUNTRIES } from "@/lib/countries";
import { signedIn, type Me, type Session } from "@/server/auth.server";
import { supa } from "@/server/supa.server";
import { json, read, safely, z } from "@/server/http.server";
import { ordersOf, under } from "@/server/orders.server";
import { none, take } from "@/server/practice.server";

/** What the page may know. Order links are only made for the person they belong to. */
const show = ({ me, suggested, ways }: Pick<Session, "me" | "suggested" | "ways">) => ({ email: me.email, name: me.name, country: me.country, city: me.city, phone: me.phone, complete: !!me.completed_at || me.owner, owner: me.owner, main: !!me.main, since: me.created_at, suggested, ways });
export type MeView = ReturnType<typeof show>;

const words = (min: number) => z.string().max(200).transform((s) => s.replace(/\p{C}/gu, "").replace(/\s+/g, " ").trim()).pipe(z.string().min(min).max(80));
const Details = z.object({ name: words(2), city: words(1), country: z.string().refine((c) => COUNTRIES.some((x) => x.code === c)), phone: z.string().regex(/^\+[1-9]\d{6,14}$/) });

export const Route = createFileRoute("/api/me/")({
  server: { handlers: {
    GET: ({ request }) => safely("me", () => signedIn(request, async (s) =>
      json({ me: show(s), ...(new URL(request.url).searchParams.has("orders") ? { orders: none(request) ? [] : await take(request).then(() => ordersOf(s.me.id, s.me.email)).catch((e: Error) => { console.error("[me] orders", e.message.slice(0, 80)); return null; }) } : {}) }))),
    POST: ({ request }) => safely("me", async () => {
      const input = await read(request, Details);
      if (input instanceof Response) return input;
      return signedIn(request, async (s) => {
        if (!(await under(`me:${s.me.id}`, 20, 10))) return json({ error: "busy" }, 429);
        const r = await supa<Me[]>(`/rest/v1/profiles?id=eq.${s.me.id}`, { method: "PATCH", token: s.token, body: input, prefer: "return=representation" });
        if (r.status !== 200 || !r.body?.[0]) return json({ error: "shape" }, 400);
        return json({ me: show({ ...s, me: { ...r.body[0], owner: s.me.owner, main: s.me.main } }) });
      });
    }),
  } },
});
