import { createFileRoute } from "@tanstack/react-router";
import { q } from "@/server/db.server";
import { email, ipOf, json, read, safely, z } from "@/server/http.server";
import { under } from "@/server/orders.server";

export const Route = createFileRoute("/api/notify")({
  server: { handlers: { POST: ({ request }) => safely("notify", async () => {
    const input = await read(request, z.object({ email }));
    if (input instanceof Response) return input;
    if (!(await under(`notify:${ipOf(request)}`, 5, 10))) return json({ error: "busy" }, 429);
    await q("insert into waiting (email) values ($1) on conflict do nothing", [input.email]);
    return json({ ok: true });
  }) } },
});
