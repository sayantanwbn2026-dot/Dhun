import { createFileRoute } from "@tanstack/react-router";
import { email, ipOf, json, read, safely, z } from "@/server/http.server";
import { nudge } from "@/server/jobs.server";
import { deskLog, under } from "@/server/orders.server";
import { enter, sendLogin } from "@/server/staff.server";

export const Route = createFileRoute("/api/desk/login")({
  server: { handlers: { POST: ({ request }) => safely("login", async () => {
    const input = await read(request, z.union([z.object({ email }), z.object({ link: z.string().max(500) })]));
    if (input instanceof Response) return input;
    if (!(await under(`login:${ipOf(request)}`, 10, 10))) return json({ error: "busy" }, 429);
    if ("email" in input) { await sendLogin(input.email); nudge(); return json({ ok: true }); }
    const got = await enter(request, input.link);
    if (!got) return json({ error: "link" }, 401);
    await deskLog(got.who, "Signed in");
    return json({ ok: true }, 200, { "set-cookie": got.cookie });
  }) } },
});
