import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { PageView } from "@/content/PageView";
import { KEEP, pageHead } from "@/content/head";
import { content, useContent } from "@/content/store";
import type { PageDoc } from "@/content/types";

/** The blocks of one page the owner made. Everything else about the site is already here. */
const getPage = createServerFn({ method: "GET" }).validator((slug: string) => String(slug).slice(0, 60)).handler(async ({ data }): Promise<string | null> => {
  const { pageOf } = await import("@/server/content.server");
  const p = await pageOf(data);
  return p ? JSON.stringify(p) : null;
});

export const Route = createFileRoute("/$slug")({
  loader: async ({ params }) => {
    const p = await getPage({ data: params.slug });
    if (!p) throw notFound();
    const page = JSON.parse(p) as PageDoc;
    content.pages[params.slug] = page;
    return page;
  },
  head: ({ params, loaderData }) => (loaderData ? pageHead(params.slug, loaderData) : {}),
  headers: () => KEEP,
  component: Page,
});
function Page() {
  const page = Route.useLoaderData(), { slug } = Route.useParams();
  useContent();
  return <PageView key={slug} page={page} />;
}
