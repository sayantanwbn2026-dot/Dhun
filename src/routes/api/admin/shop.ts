import { createFileRoute } from "@tanstack/react-router";
import { editing } from "@/server/cms.server";
import { read, safely } from "@/server/http.server";
import { ShopAsk, shop } from "@/server/shop.server";

export const Route = createFileRoute("/api/admin/shop")({
  server: { handlers: { POST: ({ request }) => safely("shop", () => editing(request, async (e) => { const a = await read(request, ShopAsk, 20_000); return a instanceof Response ? a : shop(e, a); }), false) } },
});
