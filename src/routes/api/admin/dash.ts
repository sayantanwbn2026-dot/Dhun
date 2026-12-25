import { createFileRoute } from "@tanstack/react-router";
import { editing } from "@/server/cms.server";
import { DashAsk, dash } from "@/server/dash.server";
import { read, safely } from "@/server/http.server";

/** The dashboard's questions. What is asked travels in the body, so no name or address ends up in a log. */
export const Route = createFileRoute("/api/admin/dash")({
  server: { handlers: { POST: ({ request }) => safely("dash", () => editing(request, async (e) => { const a = await read(request, DashAsk, 250_000); return a instanceof Response ? a : dash(e, a); })) } },
});
