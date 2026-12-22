import { createFileRoute } from "@tanstack/react-router";
import { safely } from "@/server/http.server";
import { hook } from "@/server/hook.server";

export const Route = createFileRoute("/api/webhooks/payment")({
  server: { handlers: { POST: ({ request }) => safely("webhook", () => hook(request)) } },
});
