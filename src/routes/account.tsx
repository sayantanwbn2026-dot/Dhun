import { useEffect, useRef } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { SignButton } from "@/account/AccountLink";
import { Beats, Home, Orders, useBeats } from "@/account/Dashboard";
import { Settings } from "@/account/Settings";
import { VIEWS, type View } from "@/account/views";
import { SHOP } from "@/config";
import { loadMe, useMe, type MeView } from "@/lib/me";

export const Route = createFileRoute("/account")({
  validateSearch: (s: Record<string, unknown>): { view?: View } => (s.view !== "home" && VIEWS.some((v) => v.id === s.view) ? { view: s.view as View } : {}),
  head: () => ({ meta: [{ title: `Your account | ${SHOP.brand}` }, { name: "robots", content: "noindex" }] }),
  component: Account,
});

function Account() {
  const { status, me } = useMe(false), navigate = useNavigate();
  useEffect(() => { void loadMe(true); }, []);
  useEffect(() => { if (status === "out") void navigate({ to: "/sign-in", replace: true }); if (status === "in" && me && !me.complete) void navigate({ to: "/welcome", replace: true }); }, [status, me, navigate]);
  return (
    <div className="me">
      <header className="me-bar">
        <Link className="logo" to="/">{SHOP.brand}</Link>
        <nav aria-label="Site"><Link to="/premium">What you get</Link><Link to="/side-b">Side B</Link></nav>
        <SignButton />
      </header>
      {me?.complete ? <Inside me={me} /> : (
        <main className="me-main me-wait ac">
          {status === "down" ? <><h1 className="title">We couldn't load your account</h1><p className="quiet">Nothing is lost. It may be your connection or ours.</p><button type="button" className="btn" onClick={() => void loadMe(true)}>Try again</button></>
            : <><h1 className="sr-only">Your account</h1><p className="quiet" role="status">One moment.</p></>}
        </main>)}
    </div>
  );
}
function Inside({ me }: { me: MeView }) {
  const { view = "home" } = Route.useSearch(), { orders } = useMe(false), beats = useBeats();
  const title = useRef<HTMLHeadingElement>(null), first = useRef(true);
  useEffect(() => { if (first.current) first.current = false; else title.current?.focus({ preventScroll: true }); }, [view]);
  return (
    <>
      <nav className="me-nav" aria-label="Your account">
        <ul>
          {VIEWS.map((v) => <li key={v.id}><Link to="/account" search={v.id === "home" ? {} : { view: v.id }} activeOptions={{ exact: true }}>{v.label}</Link></li>)}
          {me.owner && <li className="me-desk"><Link to="/desk">Shop desk</Link></li>}
        </ul>
      </nav>
      <main className="me-main ac">
        <h1 className="head" ref={title} tabIndex={-1}>{view === "home" ? `Hello, ${me.name!.split(" ")[0]}` : VIEWS.find((v) => v.id === view)!.label}</h1>
        {view === "home" ? <Home orders={orders} beats={beats} /> : view === "orders" ? <Orders orders={orders} /> : view === "beats" ? <Beats beats={beats} /> : <Settings me={me} orders={orders} beats={beats} />}
      </main>
    </>
  );
}
