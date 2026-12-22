import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Details, Page } from "@/account/parts";
import { SHOP } from "@/config";
import { loadMe, useMe } from "@/lib/me";

const NEXT = ["/account", "/side-b", "/premium", "/desk", "/"] as const;
export const Route = createFileRoute("/welcome")({
  validateSearch: (s: Record<string, unknown>): { next?: string } => (NEXT.includes(s.next as never) ? { next: s.next as string } : {}),
  head: () => ({ meta: [{ title: `Finish your account | ${SHOP.brand}` }, { name: "robots", content: "noindex" }] }),
  component: Welcome,
});
function Welcome() {
  const { next } = Route.useSearch(), { status, me } = useMe(), navigate = useNavigate();
  const on = () => void navigate({ to: (NEXT.find((n) => n === next) ?? "/account") as "/account", replace: true });
  useEffect(() => { if (status === "out") void navigate({ to: "/sign-in", replace: true }); if (status === "in" && me?.complete) on(); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Page words={["nearly", "There"]} title="Three details and you're in">
      <ol className="ac-steps" aria-label="Making your account">
        <li data-done=""><i aria-hidden="true" />Signed in<span className="sr-only">, done</span></li><li aria-current="step"><i aria-hidden="true" />Your details</li><li><i aria-hidden="true" />Ready</li>
      </ol>
      {status === "down" ? <p>We couldn't load this. <button type="button" className="link" onClick={() => void loadMe()}>Try again</button></p>
        : me && !me.complete ? <><p className="quiet">Signed in as {me.email}. We use your phone number only when something about an order needs a call or a message.</p><Details me={me} save="Finish" onSaved={on} /></>
        : <p className="quiet">One moment.</p>}
    </Page>
  );
}
