import { createFileRoute } from "@tanstack/react-router";
import { SHOP } from "@/config";
import { APART } from "@/server/env.server";
import { json, read, safely, wanted, z } from "@/server/http.server";
import { nudge } from "@/server/jobs.server";
import { five } from "@/server/measure.server";
import { deskAct, deskList } from "@/server/orders.server";
import { withCookies } from "@/server/auth.server";
import { staffOf } from "@/server/staff.server";

const Shape = z.object({ id: z.string().max(20), act: z.enum(["deliver", "refund", "part", "decline", "resend", "release"]), text: z.string().trim().max(2000).default("") });
export const Route = createFileRoute("/api/desk/")({
  server: { handlers: {
    GET: ({ request }) => safely("desk", async () => {
      const staff = await staffOf(request);
      if (!staff) return json({ error: "login" }, 401);
      return withCookies(json({ who: staff.who, owner: staff.owner, practice: APART, method: SHOP.delivery.method, orders: await deskList(wanted(request)), five: await five() }), staff.set);
    }),
    POST: ({ request }) => safely("desk", async () => {
      const staff = await staffOf(request);
      if (!staff) return json({ error: "login" }, 401);
      const input = await read(request, Shape);
      if (input instanceof Response) return input;
      const problem = await deskAct(staff.who, input.id, input.act, input.text);
      nudge();
      return withCookies(problem ? json({ error: problem }, 409) : json({ ok: true }), staff.set);
    }),
  } },
});
