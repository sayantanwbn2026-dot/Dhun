import { createFileRoute } from "@tanstack/react-router";
import { SHOP } from "@/config";
import { open } from "@/server/env.server";
import { countryOf, json, safely } from "@/server/http.server";
import { down } from "@/server/pay/index.server";

export const Route = createFileRoute("/api/shop")({
  server: { handlers: { GET: ({ request }) => safely("shop", async () => json({ open: open(), down: down(), mode: SHOP.mode, country: countryOf(request) })) } },
});
