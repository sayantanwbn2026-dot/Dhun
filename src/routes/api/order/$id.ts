import { createFileRoute } from "@tanstack/react-router";
import { json, safely } from "@/server/http.server";
import { find, fresh, view } from "@/server/orders.server";
import { give, take } from "@/server/practice.server";

export const Route = createFileRoute("/api/order/$id")({
  server: { handlers: { GET: ({ request, params }) => safely("order", async () => {
    await take(request);
    const o = await find(params.id, new URL(request.url).searchParams.get("t"));
    return o ? json(await view(await fresh(o)), 200, await give(request, o.public_id)) : json({ error: "not found" }, 404);
  }) } },
});
