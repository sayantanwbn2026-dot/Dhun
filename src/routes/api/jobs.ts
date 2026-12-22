import { createFileRoute } from "@tanstack/react-router";
import { env, same } from "@/server/env.server";
import { json, safely } from "@/server/http.server";
import { sweep } from "@/server/jobs.server";
import { flush } from "@/server/measure.server";
import { drain } from "@/server/outbox.server";

// For hosts that stop the process between requests. Call it every minute with JOBS_KEY.
export const Route = createFileRoute("/api/jobs")({
  server: { handlers: { POST: ({ request }) => safely("jobs", async () => {
    const key = env("JOBS_KEY");
    if (!key || !same(request.headers.get("authorization") ?? "", `Bearer ${key}`)) return json({ error: "not found" }, 404);
    await sweep(); await flush();
    return json({ sent: await drain() });
  }) } },
});
