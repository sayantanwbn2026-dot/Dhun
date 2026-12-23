import { createFileRoute } from "@tanstack/react-router";
import { withCookies } from "@/server/auth.server";
import { json, read, safely, z } from "@/server/http.server";
import { nudge } from "@/server/jobs.server";
import { answer, messageList } from "@/server/messages.server";
import { staffOf } from "@/server/staff.server";

export const Route = createFileRoute("/api/desk/messages")({
  server: { handlers: {
    GET: ({ request }) => safely("messages", async () => {
      const staff = await staffOf(request);
      if (!staff) return json({ error: "login" }, 401);
      return withCookies(json({ messages: await messageList((new URL(request.url).searchParams.get("find") ?? "").slice(0, 254)) }), staff.set);
    }),
    /** Without words it only marks the message as done. */
    POST: ({ request }) => safely("messages", async () => {
      const staff = await staffOf(request);
      if (!staff) return json({ error: "login" }, 401);
      const input = await read(request, z.object({ id: z.number().int().positive(), text: z.string().trim().max(4000).default("") }), 20_000);
      if (input instanceof Response) return input;
      const problem = await answer(staff.who, input.id, input.text);
      nudge();
      return withCookies(problem ? json({ error: problem }, 409) : json({ ok: true }), staff.set);
    }),
  } },
});
