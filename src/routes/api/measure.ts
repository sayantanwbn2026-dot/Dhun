import { createFileRoute } from "@tanstack/react-router";
import { PLAN_IDS } from "@/config";
import { countryOf, ipOf, json, read, safely, z } from "@/server/http.server";
import { NAMES, count, few } from "@/server/measure.server";

const Shape = z.object({ name: z.enum(NAMES), plan: z.enum(PLAN_IDS).optional(), method: z.enum(["card", "wallet", "crypto"]).optional(), device: z.enum(["phone", "desktop"]).optional(), reason: z.string().regex(/^[a-z_]{1,24}$/).optional(), seconds: z.number().int().min(0).max(86_400).optional() });
export const Route = createFileRoute("/api/measure")({
  server: { handlers: { POST: ({ request }) => safely("measure", async () => {
    const m = await read(request, Shape);
    if (m instanceof Response) return m;
    if (!few(ipOf(request))) return json({ error: "busy" }, 429);
    count({ ...m, country: countryOf(request) });
    return json({ ok: true });
  }) } },
});
