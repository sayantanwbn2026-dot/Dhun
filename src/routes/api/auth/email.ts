import { createFileRoute } from "@tanstack/react-router";
import { byEmail, EmailAsk } from "@/server/auth.server";
import { ipOf, json, read, safely } from "@/server/http.server";
import { hash } from "@/server/env.server";
import { under } from "@/server/orders.server";

export const Route = createFileRoute("/api/auth/email")({
  server: { handlers: { POST: ({ request }) => safely("auth", async () => {
    const input = await read(request, EmailAsk);
    if (input instanceof Response) return input;
    // By visitor, and by address, so neither one person nor many can keep guessing at an account.
    const who = hash(input.do === "link" || input.do === "new" ? input.ticket : input.email.toLowerCase()).slice(0, 32);
    if (!(await under(`auth:${ipOf(request)}`, 30, 10)) || !(await under(`auth-${input.do}:${who}`, input.do === "in" ? 10 : 6, 15))) return json({ error: "busy" }, 429);
    return byEmail(request, input);
  }) } },
});
