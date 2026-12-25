import { createFileRoute } from "@tanstack/react-router";
import css from "@/styles/admin.css?url";
import more from "@/styles/dash.css?url";
import Dash from "@/dash/Dash";

/** The main account's own side of the shop: orders, clients and numbers. Drawn only in the browser, and only after signing in. */
export const Route = createFileRoute("/dashboard")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { at?: string; s?: string } => ({
    ...(typeof s.at === "string" && /^[a-z]{1,20}$/.test(s.at) ? { at: s.at } : {}),
    ...(typeof s.s === "string" && /^[A-Za-z0-9-]{1,40}$/.test(s.s) ? { s: s.s } : {}),
  }),
  head: () => ({ meta: [{ title: "Dashboard" }, { name: "robots", content: "noindex" }], links: [{ rel: "stylesheet", href: css }, { rel: "stylesheet", href: more }] }),
  component: Page,
});
function Page() {
  const { at, s } = Route.useSearch(), navigate = Route.useNavigate();
  return <Dash at={at ?? "home"} sec={s ?? ""} go={(to, sec) => void navigate({ search: { ...(to === "home" ? {} : { at: to }), ...(sec ? { s: sec } : {}) }, resetScroll: false })} />;
}
