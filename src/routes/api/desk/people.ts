import { createFileRoute } from "@tanstack/react-router";
import { signedIn, type Me } from "@/server/auth.server";
import { supa } from "@/server/supa.server";
import { json, read, safely, z } from "@/server/http.server";
import { deskLog } from "@/server/orders.server";

// Customers' phone numbers are for the owner alone. A staff sign-in link does not open this.
export type Person = Omit<Me, "owner">;
export const Route = createFileRoute("/api/desk/people")({
  server: { handlers: {
    GET: ({ request }) => safely("people", () => signedIn(request, async (s) => {
      if (!s.me.owner) return json({ error: "owner" }, 403);
      const r = await supa<Person[]>("/rest/v1/rpc/people", { token: s.token, body: { find: (new URL(request.url).searchParams.get("find") ?? "").slice(0, 100) } });
      return r.status === 200 ? json({ people: r.body, you: s.me.id }) : json({ error: "server" }, 500);
    })),
    POST: ({ request }) => safely("people", async () => {
      const input = await read(request, z.object({ id: z.uuid(), blocked: z.boolean() }));
      if (input instanceof Response) return input;
      return signedIn(request, async (s) => {
        if (!s.me.owner) return json({ error: "owner" }, 403);
        const r = await supa<boolean>("/rest/v1/rpc/set_blocked", { token: s.token, body: { person: input.id, on_: input.blocked } });
        if (r.status !== 200 || r.body !== true) return json({ error: "server" }, 409);
        await deskLog(s.me.email, `${input.blocked ? "Blocked" : "Unblocked"} account ${input.id}`);
        return json({ ok: true });
      });
    }),
  } },
});
