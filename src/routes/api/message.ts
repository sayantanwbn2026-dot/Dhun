import { createFileRoute } from "@tanstack/react-router";
import { APART } from "@/server/env.server";
import { email, ipOf, json, read, safely, z } from "@/server/http.server";
import { nudge } from "@/server/jobs.server";
import { leave } from "@/server/messages.server";
import { under } from "@/server/orders.server";

const Shape = z.object({ email, topic: z.string().trim().max(80).default(""), order: z.string().trim().max(20).default(""), text: z.string().trim().min(1).max(4000) });
export const Route = createFileRoute("/api/message")({
  server: { handlers: { POST: ({ request }) => safely("message", async () => {
    const input = await read(request, Shape, 20_000);
    if (input instanceof Response) return input;
    if (!(await under(`message:${ipOf(request)}`, 5, 10))) return json({ error: "busy" }, 429);
    if (APART) return json({ ok: true, practice: true }); // nothing written there would be seen by anyone, and the page says so
    await leave(input);
    nudge();
    return json({ ok: true });
  }) } },
});
