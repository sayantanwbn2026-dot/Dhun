import { createFileRoute } from "@tanstack/react-router";
import { APART } from "@/server/env.server";
import { email, ipOf, json, read, safely, z } from "@/server/http.server";
import { nudge } from "@/server/jobs.server";
import { sendLinks, tokenOf, under } from "@/server/orders.server";
import { brought, take } from "@/server/practice.server";

/** Sends someone the links to their own orders. The answer never says whether there were any. */
export const Route = createFileRoute("/api/find")({
  server: { handlers: { POST: ({ request }) => safely("find", async () => {
    const input = await read(request, z.object({ email }));
    if (input instanceof Response) return input;
    if (!(await under(`find:${ipOf(request)}`, 8, 10))) return json({ error: "busy" }, 429);
    if (APART) {
      await take(request);
      const o = brought(request);
      return json({ ok: true, practice: true, orders: o && String(o.email).toLowerCase() === input.email.toLowerCase() && o.paid_at ? [{ id: o.public_id, href: `/order/${o.public_id}?t=${tokenOf(o.public_id)}` }] : [] });
    }
    // Past the limit for one address it stays quiet, so nobody can fill someone's inbox.
    if (await under(`find:${input.email.toLowerCase()}`, 3, 60)) { await sendLinks(input.email); nudge(); }
    return json({ ok: true });
  }) } },
});
