import { createFileRoute } from "@tanstack/react-router";
import { SHOP } from "@/config";
import { db } from "@/server/db.server";
import { APART, open, ways } from "@/server/env.server";
import { countryOf, json, safely } from "@/server/http.server";
import { after } from "@/server/jobs.server";
import { down } from "@/server/pay/index.server";

export const Route = createFileRoute("/api/shop")({
  server: { handlers: { GET: ({ request }) => safely("shop", async () => {
    if (APART) after(new Promise((go) => setTimeout(go, 50)).then(db)); // someone opened checkout, so have it ready
    const w = ways(), up = { card: w.card && !down("card"), crypto: w.crypto && !down("crypto") };
    return json({ open: open(), down: !up.card && !up.crypto, ways: up, mode: SHOP.mode, country: countryOf(request) });
  }) } },
});
