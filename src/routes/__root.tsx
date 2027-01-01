import { useEffect, type ReactNode } from "react";
import { Notice } from "@/components/ui/Notice";
import { MotionConfig } from "framer-motion";
import { HeadContent, Outlet, Scripts, createRootRoute } from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { End } from "@/components/sections/End";
import { Frame } from "@/components/ui/Frame";
import { BarAgain, SiteBar } from "@/components/ui/SiteBar";
import { Go } from "@/content/Go";
import { mediaUrl } from "@/content/Pic";
import { designCss } from "@/content/design";
import { sayPlain, useSay } from "@/content/say";
import { content, useContent } from "@/content/store";
import { SHOP } from "@/config";
import { ChatHost } from "@/chat/ChatHost";
import { SearchHost } from "@/components/ui/SearchHost";
import { TuneHost } from "@/components/ui/Tune";
import { CheckoutHost } from "@/shop/Host";
import { validateShopSearch } from "@/lib/shop";
import sans from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";
import mono from "@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url";
import css from "@/styles/app.css?url";

/** The server reads what the owner has published before it draws. The browser gets it with the page. */
const ready = createIsomorphicFn().server(async () => { await (await import("@/server/content.server")).fresh(); }).client(async () => {});

export const Route = createRootRoute({
  // Plan and country follow the visitor from page to page.
  validateSearch: validateShopSearch,
  beforeLoad: () => ready(),
  // The router only says that a page is missing on the match itself.
  head: ({ match: { _notFound: lost } }) => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" },
      { name: "theme-color", content: content.design.colours.ink },
      ...(lost ? [{ title: `${sayPlain(content.site.lost.title).replace(/\.$/, "")} | ${SHOP.brand}` }, { name: "robots", content: "noindex" }] : [{ title: sayPlain(content.pages.home.title) }, { name: "description", content: sayPlain(content.pages.home.text) }]),
      { property: "og:type", content: "website" },
    ],
    links: [
      { rel: "stylesheet", href: css },
      // Asked for with the page, not once the styles have been read.
      ...[sans, mono].map((href) => ({ rel: "preload", as: "font", type: "font/woff2", href, crossOrigin: "anonymous" as const })),
      content.site.icon ? { rel: "icon", href: mediaUrl(content.site.icon) } : { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "apple-touch-icon", href: content.site.icon ? mediaUrl(content.site.icon) : "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
  }),
  shellComponent: Shell,
  component: Site,
  notFoundComponent: Lost,
});

function Site() {
  const { design } = useContent();
  // An emailed link that Supabase sends to the front page instead still ends up where it is understood.
  useEffect(() => { if (location.pathname === "/" && /[#&](refresh_token|error_code)=/.test(location.hash)) location.replace(`/sign-in${location.hash}`); }, []);
  return <MotionConfig reducedMotion={design.motion ? "user" : "always"}><Notice /><Outlet /><BarAgain /><ChatHost /><TuneHost /><SearchHost /><CheckoutHost /></MotionConfig>;
}
function Lost() {
  const { site } = useContent(), say = useSay();
  return (
    <>
      <SiteBar />
      <main id="main">
        <Frame label={say(site.lost.title)} rules="2" className="gb gb-action lost">
          <div className="cols"><h1 className="head ab">{say(site.lost.title)}</h1><div className="cd gb-act"><p className="gb-btns"><Go className="btn" to="/">{say(site.lost.link)}</Go></p></div></div>
        </Frame>
      </main>
      <End />
    </>
  );
}
/** The owner's colours and sizes, over the ones in tokens.css. */
function Design() {
  const text = designCss(useContent().design);
  return text ? <style dangerouslySetInnerHTML={{ __html: text }} /> : null;
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
        <Design />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
