import type { ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { HeadContent, Outlet, Scripts, createRootRoute } from "@tanstack/react-router";
import { CheckoutHost } from "@/shop/Host";
import { validateShopSearch } from "@/lib/shop";
import css from "@/styles/app.css?url";

export const Route = createRootRoute({
  // Plan and country follow the visitor from page to page.
  validateSearch: validateShopSearch,
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" },
      { name: "theme-color", content: "#0d0d0f" },
      { title: "Dhun: Spotify Premium from India, for less than you pay at home" },
      {
        name: "description",
        content:
          "Compare what Spotify Premium costs in your country with our price for 1, 3 or 12 months. Independent reseller, not affiliated with Spotify.",
      },
      { property: "og:title", content: "Less pricey Spotify Premium, from India" },
      { property: "og:description", content: "See what you pay at home, and what the same months cost with us." },
      { property: "og:type", content: "website" },
    ],
    links: [
      { rel: "stylesheet", href: css },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
    ],
  }),
  shellComponent: Shell,
  component: () => <MotionConfig reducedMotion="user"><Outlet /><CheckoutHost /></MotionConfig>,
  notFoundComponent: () => (
    <main className="notfound">
      <h1 className="head">This page isn't here.</h1>
      <p><a className="link" href="/">Go to the front page</a></p>
    </main>
  ),
});

function Shell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
