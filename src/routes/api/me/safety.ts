import { createFileRoute } from "@tanstack/react-router";
import { safety, SafetyAsk, signedIn } from "@/server/auth.server";
import { json, read, safely } from "@/server/http.server";
import { under } from "@/server/orders.server";

export const Route = createFileRoute("/api/me/safety")({
  server: { handlers: { POST: ({ request }) => safely("me", async () => {
    const input = await read(request, SafetyAsk);
    if (input instanceof Response) return input;
    return signedIn(request, async (s) => (await under(`safety:${s.me.id}`, 6, 15)) ? safety(request, s, input) : json({ error: "busy" }, 429));
  }) } },
});
