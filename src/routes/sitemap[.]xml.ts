import { createFileRoute } from "@tanstack/react-router";
import { keep } from "@/content/head";
import { content, pathOf } from "@/content/store";

/** Every page the owner lets search engines list, always up to date. */
export const Route = createFileRoute("/sitemap.xml")({
  server: { handlers: { GET: async ({ request }) => {
    await (await import("@/server/content.server")).fresh();
    const { siteUrl } = await import("@/server/env.server"), at = siteUrl(request);
    const names = [...Object.keys(content.pages), ...Object.keys(content.cards)].filter((n, i, all) => all.indexOf(n) === i && (content.pages[n] ?? content.cards[n]).find);
    for (const n of ["studio", "guitar", "splitter", "tuner"]) if (!names.includes(n)) names.push(n);
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${names.map((n) => `<url><loc>${esc(at + pathOf(n))}</loc></url>`).join("\n")}\n</urlset>\n`, { headers: { "content-type": "application/xml; charset=utf-8", ...keep() } });
  } } },
});
