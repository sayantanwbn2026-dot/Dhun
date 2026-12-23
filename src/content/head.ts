import { mediaUrl } from "./Pic";
import { sayPlain } from "./say";
import { cardOf, content, pathOf } from "./store";
import type { PageCard } from "./types";

/** Everyone gets the same page, so the CDN keeps it. Publishing in /admin throws every copy away (cms.server.ts). */
export const KEEP: Record<string, string> = { "cache-control": "public, max-age=0, s-maxage=120, stale-while-revalidate=86400", "vercel-cache-tag": "site" };

/** What search engines and shared links show. */
export function pageHead(name: string, p: PageCard | undefined = cardOf(name)) {
  if (!p) return {};
  const title = sayPlain(p.title || p.name), text = sayPlain(p.text), image = p.image || content.site.share;
  return {
    meta: [
      { title }, { property: "og:title", content: title },
      ...(text ? [{ name: "description", content: text }, { property: "og:description", content: text }] : []),
      ...(image && content.origin ? [{ property: "og:image", content: content.origin + mediaUrl(image) }, { name: "twitter:card", content: "summary_large_image" }] : []),
      ...(content.origin ? [{ property: "og:url", content: content.origin + pathOf(name) }] : []),
      ...(p.find ? [] : [{ name: "robots", content: "noindex" }]),
    ],
  };
}
