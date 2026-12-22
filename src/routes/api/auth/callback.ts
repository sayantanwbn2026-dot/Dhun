import { createFileRoute } from "@tanstack/react-router";
import { finish } from "@/server/auth.server";
import { ipOf, safely } from "@/server/http.server";
import { under } from "@/server/orders.server";

export const Route = createFileRoute("/api/auth/callback")({
  server: { handlers: { GET: ({ request }) => safely("auth", async () =>
    (await under(`auth:${ipOf(request)}`, 30, 10)) ? finish(request) : new Response(null, { status: 302, headers: { location: "/sign-in?problem=busy" } })) } },
});
