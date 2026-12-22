import { createFileRoute } from "@tanstack/react-router";
import { SHOP } from "@/config";
import { json, read, safely, z } from "@/server/http.server";
import { nudge } from "@/server/jobs.server";
import { five } from "@/server/measure.server";
import { deskAct, deskList } from "@/server/orders.server";
import { whoIs } from "@/server/staff.server";

const Shape = z.object({ id: z.string().max(20), act: z.enum(["deliver", "refund", "resend", "release"]), text: z.string().trim().max(2000).default("") });
export const Route = createFileRoute("/api/desk/")({
  server: { handlers: {
    GET: ({ request }) => safely("desk", async () => {
      const who = whoIs(request);
      if (!who) return json({ error: "login" }, 401);
      return json({ who, method: SHOP.delivery.method, orders: await deskList(new URL(request.url).searchParams.get("find") ?? ""), five: await five() });
    }),
    POST: ({ request }) => safely("desk", async () => {
      const who = whoIs(request);
      if (!who) return json({ error: "login" }, 401);
      const input = await read(request, Shape);
      if (input instanceof Response) return input;
      const problem = await deskAct(who, input.id, input.act, input.text);
      nudge();
      return problem ? json({ error: problem }, 409) : json({ ok: true });
    }),
  } },
});
