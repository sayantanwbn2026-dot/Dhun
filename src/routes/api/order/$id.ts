import { createFileRoute } from "@tanstack/react-router";
import { json, safely } from "@/server/http.server";
import { find, fresh, view } from "@/server/orders.server";

export const Route = createFileRoute("/api/order/$id")({
  server: { handlers: { GET: ({ request, params }) => safely("order", async () => {
    const o = await find(params.id, new URL(request.url).searchParams.get("t"));
    return o ? json(await view(await fresh(o))) : json({ error: "not found" }, 404);
  }) } },
});
