import { createFileRoute } from "@tanstack/react-router";
import { forget, signedIn, withCookies } from "@/server/auth.server";
import { supa } from "@/server/supa.server";
import { APART } from "@/server/env.server";
import { json, read, safely, z } from "@/server/http.server";
import { unlink } from "@/server/orders.server";

export const Route = createFileRoute("/api/me/delete")({
  server: { handlers: { POST: ({ request }) => safely("me", async () => {
    const input = await read(request, z.object({ sure: z.literal(true) }));
    if (input instanceof Response) return input;
    return signedIn(request, async (s) => {
      if (s.me.owner) return json({ error: "main" }, 403); // only in the Supabase dashboard
      const r = await supa("/rest/v1/rpc/delete_me", { token: s.token, body: {} });
      if (r.status >= 300) return json({ error: "server" }, 500);
      if (!APART) await unlink(s.me.id);
      s.set = []; // no renewed cookies after this
      return withCookies(json({ ok: true }), forget(request));
    });
  }) } },
});
