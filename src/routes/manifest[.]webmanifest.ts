import { createFileRoute } from "@tanstack/react-router";
import { SHOP } from "@/config";
import { keep } from "@/content/head";
import { mediaUrl, sizeOf } from "@/content/Pic";
import { sayPlain } from "@/content/say";
import { content } from "@/content/store";

/** What a phone shows when someone puts the shop on their home screen. */
export const Route = createFileRoute("/manifest.webmanifest")({
  server: { handlers: { GET: async () => {
    await (await import("@/server/content.server")).fresh();
    const { icon } = content.site, own = icon ? sizeOf(icon) : null, ink = content.design.colours.ink;
    const icons = icon ? [{ src: mediaUrl(icon), sizes: own ? `${own.w}x${own.h}` : "any" }] : [192, 512].map((n) => ({ src: `/icon-${n}.png`, sizes: `${n}x${n}`, type: "image/png", purpose: "any maskable" }));
    return new Response(JSON.stringify({ name: SHOP.brand, short_name: SHOP.brand, description: sayPlain(content.pages.home.text), start_url: "/", display: "standalone", background_color: ink, theme_color: ink, icons }), { headers: { "content-type": "application/manifest+json; charset=utf-8", ...keep() } });
  } } },
});
