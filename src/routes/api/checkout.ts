import { createFileRoute } from "@tanstack/react-router";
import { PLAN_IDS } from "@/config";
import { session, withCookies } from "@/server/auth.server";
import { TEST, env } from "@/server/env.server";
import { countryOf, email, ipOf, json, read, safely, z } from "@/server/http.server";
import { checkout } from "@/server/orders.server";
import { give, take } from "@/server/practice.server";
import { COIN_IDS } from "@/shop/pay/coins";

// A price is not part of this. If one is sent it is dropped without being read.
const Shape = z.object({ plan: z.enum(PLAN_IDS), currency: z.enum(["USD", "EUR", "GBP"]), email, coin: z.enum(COIN_IDS).optional(), key: z.string().regex(/^[\w-]{20,64}$/) });
const CODE = { closed: 503, down: 503, busy: 429, restart: 409, price: 400, coin: 409, paid: 409, checking: 409 };

export const Route = createFileRoute("/api/checkout")({
  server: { handlers: { POST: ({ request }) => safely("checkout", async () => {
    const input = await read(request, Shape);
    if (input instanceof Response) return input;
    // Being signed in only adds the order to their account. If that can't be checked, the sale goes on.
    const s = request.headers.get("cookie")?.includes("dhun_") ? await session(request).catch(() => null) : null;
    await take(request);
    const out = await checkout(input, { ip: ipOf(request), country: countryOf(request), limited: !(TEST && env("RATE_LIMIT") === "off"), userId: s?.me.owner ? null : s?.me.id });
    return withCookies(json(out, out.ok ? 200 : CODE[out.error], "id" in out ? await give(request, out.id) : {}), s?.set ?? []);
  }) } },
});
