import { createFileRoute } from "@tanstack/react-router";
import { leave } from "@/server/auth.server";
import { read, safely, z } from "@/server/http.server";

export const Route = createFileRoute("/api/auth/out")({
  server: { handlers: { POST: ({ request }) => safely("auth", async () => {
    const input = await read(request, z.object({}));
    return input instanceof Response ? input : leave(request);
  }) } },
});
