import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Details, Page } from "@/account/parts";
import { SHOP } from "@/config";
import { loadMe, useMe } from "@/lib/me";
import { w } from "@/content/say";

const NEXT = ["/account", "/side-b", "/premium", "/desk", "/"] as const;
export const Route = createFileRoute("/welcome")({
  validateSearch: (s: Record<string, unknown>): { next?: string } => (NEXT.includes(s.next as never) ? { next: s.next as string } : {}),
  head: () => ({ meta: [{ title: w("Finish your account | {brand}", { brand: SHOP.brand }) }, { name: "robots", content: "noindex" }] }),
  component: Welcome,
});
function Welcome() {
  const { next } = Route.useSearch(), { status, me } = useMe(), navigate = useNavigate();
  const on = () => void navigate({ to: (NEXT.find((n) => n === next) ?? "/account") as "/account", replace: true });
  useEffect(() => { if (status === "out") void navigate({ to: "/sign-in", replace: true }); if (status === "in" && me?.complete) on(); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Page words={[w("nearly"), w("There")]} title={w("Three details and you're in")}>
      <ol className="ac-steps" aria-label={w("Making your account")}>
        <li data-done=""><i aria-hidden="true" />{w("Signed in")}<span className="sr-only">{w(", done")}</span></li><li aria-current="step"><i aria-hidden="true" />{w("Your details")}</li><li><i aria-hidden="true" />{w("Ready")}</li>
      </ol>
      {status === "down" ? <p>{w("We couldn't load this.")} <button type="button" className="link" onClick={() => void loadMe()}>{w("Try again")}</button></p>
        : me && !me.complete ? <><p className="quiet">{w("Signed in as {email}. We use your phone number only when something about an order needs a call or a message.", { email: me.email })}</p><Details me={me} save={w("Finish")} onSaved={on} /></>
        : <p className="quiet">{w("One moment.")}</p>}
    </Page>
  );
}
