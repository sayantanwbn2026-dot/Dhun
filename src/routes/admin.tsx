import { createFileRoute, redirect } from "@tanstack/react-router";
import css from "@/styles/admin.css?url";
import Admin from "@/admin/Admin";

/** The owner's editor. Drawn only in the browser, and only after signing in. */
export const Route = createFileRoute("/admin")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { at?: string; s?: string } => ({
    ...(typeof s.at === "string" && /^[a-z0-9:-]{1,80}$/.test(s.at) ? { at: s.at } : {}),
    ...(typeof s.s === "string" && /^[a-z0-9:-]{1,40}$/.test(s.s) ? { s: s.s } : {}),
  }),
  // Emails sent before the dashboard had its own address still point here.
  beforeLoad: ({ search: { at, s } }) => { if (at && /^(chats|customers|orders)$/.test(at)) throw redirect({ to: "/dashboard", search: { at, s }, replace: true }); },
  head: () => ({ meta: [{ title: "Edit the site" }, { name: "robots", content: "noindex" }], links: [{ rel: "stylesheet", href: css }] }),
  component: Page,
});
function Page() {
  const { at, s } = Route.useSearch(), navigate = Route.useNavigate();
  return <Admin at={at ?? "page:home"} sec={s ?? ""} go={(to, sec) => void navigate({ search: { at: to, ...(sec ? { s: sec } : {}) }, resetScroll: false })} />;
}
