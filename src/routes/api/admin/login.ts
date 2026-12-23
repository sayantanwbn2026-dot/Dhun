import { createFileRoute } from "@tanstack/react-router";
import { LoginAsk, login } from "@/server/cms.server";
import { read, safely } from "@/server/http.server";

export const Route = createFileRoute("/api/admin/login")({
  server: { handlers: { POST: ({ request }) => safely("cms", async () => { const a = await read(request, LoginAsk); return a instanceof Response ? a : login(request, a); }, false) } },
});
