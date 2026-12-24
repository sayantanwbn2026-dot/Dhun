import { createFileRoute } from "@tanstack/react-router";
import { q } from "@/server/db.server";
import { env, open, same } from "@/server/env.server";
import { json, safely } from "@/server/http.server";
import { down } from "@/server/pay/index.server";

export const Route = createFileRoute("/api/health")({
  server: { handlers: { GET: ({ request }) => safely("health", async () => {
    // Whether it works is for everyone. How the shop is doing is for whoever holds the key.
    const sent = request.headers.get("authorization") ?? "", ours = [env("JOBS_KEY"), env("CRON_SECRET")].some((key) => key && same(sent, `Bearer ${key}`));
    try {
      const [r] = await q("select (select count(*)::int from outbox where sent_at is null) mail, (select count(*)::int from outbox where sent_at is null and next_try_at is null) stuck, (select count(*)::int from events where processed_at is null) events");
      const ok = !down() && r.stuck === 0;
      return json(ours ? { ok, database: "up", payments: open() ? (down() ? "down" : "up") : "off", queue: r } : { ok }, ok ? 200 : 503);
    } catch { return json(ours ? { ok: false, database: "down" } : { ok: false }, 503); }
  }) } },
});
