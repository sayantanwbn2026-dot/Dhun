import { createFileRoute } from "@tanstack/react-router";
import { json, safely } from "@/server/http.server";
import { reviews } from "@/server/reviews.server";

/** The same for everyone, so it's kept for two minutes. */
export const Route = createFileRoute("/api/reviews")({
  server: { handlers: { GET: () => safely("reviews", async () => json(await reviews(), 200, { "cache-control": "public, max-age=60, s-maxage=120" })) } },
});
