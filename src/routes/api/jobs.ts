import { createFileRoute } from "@tanstack/react-router";
import { env, same } from "@/server/env.server";
import { json, safely } from "@/server/http.server";
import { sweep } from "@/server/jobs.server";
import { flush } from "@/server/measure.server";
import { drain } from "@/server/outbox.server";

const run = (request: Request) => safely("jobs", async () => {
  const sent = request.headers.get("authorization") ?? "";
  if (![env("JOBS_KEY"), env("CRON_SECRET")].some((key) => key && same(sent, `Bearer ${key}`))) return json({ error: "not found" }, 404);
  await sweep(); await flush();
  return json({ sent: await drain() });
});
// Vercel calls it once a day with CRON_SECRET. For hosts that stop the process between requests. Call it every minute with JOBS_KEY.
export const Route = createFileRoute("/api/jobs")({
  server: { handlers: { POST: ({ request }) => run(request), GET: ({ request }) => run(request) } },
});
