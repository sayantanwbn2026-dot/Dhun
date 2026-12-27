import { mediaUrl } from "./Pic";
import { sayPlain } from "./say";
import { cardOf, content, pathOf } from "./store";
import type { PageCard } from "./types";

/** Everyone gets the same page, so the CDN keeps it. Publishing in /admin throws every copy away (cms.server.ts). */
const KEEP: Record<string, string> = { "cache-control": "public, max-age=0, s-maxage=120, stale-while-revalidate=86400", "vercel-cache-tag": "site" };
/** A page drawn while the database couldn't be asked may lack what the owner changed, so nobody keeps that one. */
export const keep = (): Record<string, string> => (content.sure ? KEEP : { "cache-control": "no-store" });

/** What search engines and shared links show. */
export function pageHead(name: string, p: PageCard | undefined = cardOf(name)) {
  if (!p) return { meta: [], links: [] };
  const title = sayPlain(p.title || p.name), text = sayPlain(p.text), image = p.image || content.site.share, at = content.origin && content.origin + pathOf(name);
  return {
    meta: [
      { title }, { property: "og:title", content: title },
      ...(text ? [{ name: "description", content: text }, { property: "og:description", content: text }] : []),
      ...(content.origin ? [{ property: "og:image", content: content.origin + (image ? mediaUrl(image) : "/share.jpg") }, { name: "twitter:card", content: "summary_large_image" }] : []),
      ...(at ? [{ property: "og:url", content: at }] : []),
      ...(p.find ? [] : [{ name: "robots", content: "noindex" }]),
    ],
    // One address for each page, whatever plan, country or spelling is in the one that was opened.
    links: at && p.find ? [{ rel: "canonical", href: at }] : [],
  };
}
