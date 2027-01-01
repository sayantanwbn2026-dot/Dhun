import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { PageView } from "@/content/PageView";
import { keep, pageHead } from "@/content/head";
import { content, useContent } from "@/content/store";
import type { PageDoc } from "@/content/types";

/** The blocks of one page the owner made. Everything else about the site is already here. */
const getPage = createServerFn({ method: "GET" }).validator((slug: string) => String(slug).slice(0, 60)).handler(async ({ data }): Promise<string | null> => {
  const { pageOf } = await import("@/server/content.server");
  const p = await pageOf(data);
  return p ? JSON.stringify(p) : null;
});

/** What people type or remember, and the page that is meant. A page the owner made under one of these names comes first. */
const MEANT = new Map(Object.entries({
  pricing: "/plans", price: "/prices", countries: "/prices", gifts: "/gift", "gift-card": "/gift", plan: "/plans", buy: "/plans", shop: "/plans", spotify: "/premium", features: "/premium", faq: "/questions", faqs: "/questions", contact: "/help", support: "/help", chat: "/help",
  guide: "/guides", "how-to": "/guides", refund: "/refunds", tos: "/terms", login: "/sign-in", signin: "/sign-in", "log-in": "/sign-in", signup: "/sign-in", "sign-up": "/sign-in", register: "/sign-in", order: "/orders", sideb: "/side-b", home: "/", index: "/", "index.html": "/",
}));

export const Route = createFileRoute("/$slug")({
  loader: async ({ params }) => {
    const p = await getPage({ data: params.slug });
    if (!p) {
      const to = MEANT.get(params.slug.toLowerCase());
      throw to ? redirect({ to, search: (prev: object) => prev, replace: true, statusCode: 308 }) : notFound();
    }
    const page = JSON.parse(p) as PageDoc;
    content.pages[params.slug] = page;
    return page;
  },
  head: ({ params, loaderData }) => (loaderData ? pageHead(params.slug, loaderData) : {}),
  headers: () => keep(),
  component: Page,
});
function Page() {
  const page = Route.useLoaderData(), { slug } = Route.useParams();
  useContent();
  return <PageView key={slug} page={page} />;
}
