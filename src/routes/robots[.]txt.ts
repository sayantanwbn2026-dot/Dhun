import { createFileRoute } from "@tanstack/react-router";
import { keep } from "@/content/head";

export const Route = createFileRoute("/robots.txt")({
  server: { handlers: { GET: async ({ request }) => {
    const { siteUrl } = await import("@/server/env.server");
    const closed = ["/account", "/admin", "/api/", "/checkout", "/dashboard", "/desk", "/gift/", "/order/", "/preview", "/welcome"];
    return new Response(`User-agent: *\n${closed.map((p) => `Disallow: ${p}`).join("\n")}\nSitemap: ${siteUrl(request)}/sitemap.xml\n`, { headers: { "content-type": "text/plain; charset=utf-8", ...keep() } });
  } } },
});
