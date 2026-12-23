import { createFileRoute } from "@tanstack/react-router";
import { EditAsk, edit, editing, everything } from "@/server/cms.server";
import { read, safely } from "@/server/http.server";

export const Route = createFileRoute("/api/admin/")({
  server: { handlers: {
    GET: ({ request }) => safely("cms", () => editing(request, everything), false),
    POST: ({ request }) => safely("cms", () => editing(request, async (e) => { const a = await read(request, EditAsk, 420_000); return a instanceof Response ? a : edit(request, e, a); }), false),
  } },
});
