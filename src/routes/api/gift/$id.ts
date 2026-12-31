import { createFileRoute } from "@tanstack/react-router";
import { giftView, openGift } from "@/server/gift.server";
import { email, json, read, safely, z } from "@/server/http.server";
import { nudge } from "@/server/jobs.server";
import { setAccount } from "@/server/orders.server";
import { give, take } from "@/server/practice.server";

const Shape = z.object({ key: z.string().max(100), email });
/** The page someone gets as a gift. The only thing they can do is say which Spotify account it's for. */
export const Route = createFileRoute("/api/gift/$id")({
  server: { handlers: {
    GET: ({ request, params }) => safely("gift", async () => { await take(request); const o = await openGift(params.id, request.headers.get("x-order-key")); return o ? json(await giftView(o)) : json({ error: "not found" }, 404); }),
    POST: ({ request, params }) => safely("gift", async () => {
      const input = await read(request, Shape);
      if (input instanceof Response) return input;
      await take(request);
      const o = await openGift(params.id, input.key);
      if (!o) return json({ error: "not found" }, 404);
      if (!(await giftView(o)).needsAccount) return json({ error: "used" }, 409);
      await setAccount(o, input.email); nudge();
      return json(await giftView((await openGift(params.id, input.key))!), 200, await give(request, params.id));
    }),
  } },
});
