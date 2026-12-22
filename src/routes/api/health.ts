import { createFileRoute } from "@tanstack/react-router";
import { q } from "@/server/db.server";
import { open } from "@/server/env.server";
import { json, safely } from "@/server/http.server";
import { down } from "@/server/pay/index.server";

export const Route = createFileRoute("/api/health")({
  server: { handlers: { GET: () => safely("health", async () => {
    try {
      const [r] = await q("select (select count(*)::int from outbox where sent_at is null) mail, (select count(*)::int from outbox where sent_at is null and next_try_at is null) stuck, (select count(*)::int from events where processed_at is null) events");
      const ok = !down() && r.stuck === 0;
      return json({ ok, database: "up", payments: open() ? (down() ? "down" : "up") : "off", queue: r }, ok ? 200 : 503);
    } catch { return json({ ok: false, database: "down" }, 503); }
  }) } },
});
