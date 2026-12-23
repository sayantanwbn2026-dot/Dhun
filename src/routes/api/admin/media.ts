import { createFileRoute } from "@tanstack/react-router";
import { editing, upload } from "@/server/cms.server";
import { json, ours, safely } from "@/server/http.server";

export const Route = createFileRoute("/api/admin/media")({
  server: { handlers: { POST: ({ request }) => safely("cms", async () => (ours(request) ? editing(request, (e) => upload(request, e)) : json({ error: "origin" }, 403)), false) } },
});
