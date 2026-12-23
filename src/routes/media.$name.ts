import { createFileRoute } from "@tanstack/react-router";
import { picture } from "@/server/cms.server";

export const Route = createFileRoute("/media/$name")({
  server: { handlers: { GET: ({ params }) => picture(params.name) } },
});
