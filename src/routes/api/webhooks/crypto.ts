import { createFileRoute } from "@tanstack/react-router";
import { safely } from "@/server/http.server";
import { hook } from "@/server/hook.server";

export const Route = createFileRoute("/api/webhooks/crypto")({
  server: { handlers: { POST: ({ request }) => safely("webhook", () => hook(request, "crypto")) } },
});
