import { useEffect, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Split } from "@/account/Split";
import { Start } from "@/account/Start";
import { SHOP } from "@/config";
import { loadMe, signOut, useMe } from "@/lib/me";
import { w } from "@/content/say";

const NEXT = ["/account", "/side-b", "/studio", "/premium", "/desk", "/"] as const;
export const Route = createFileRoute("/welcome")({
  validateSearch: (s: Record<string, unknown>): { next?: string; at?: number } => ({ ...(NEXT.includes(s.next as never) ? { next: s.next as string } : {}), ...(s.at === 1 || s.at === 2 || s.at === 3 ? { at: s.at } : {}) }),
  head: () => ({ meta: [{ title: w("Finish your account | {brand}", { brand: SHOP.brand }) }, { name: "robots", content: "noindex" }] }),
  component: Welcome,
});
function Welcome() {
  const { next, at } = Route.useSearch(), { status, me } = useMe(), navigate = useNavigate(), [ready, setReady] = useState(false), [stuck, setStuck] = useState(false);
  const on = () => void navigate({ to: (NEXT.find((n) => n === next) ?? "/account") as "/account", replace: true });
  // Answers live on this page only, so a fresh visit starts at the first question.
  useEffect(() => { if (at) void navigate({ to: "/welcome", search: next ? { next } : {}, replace: true }).then(() => setReady(true)); else setReady(true); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (status === "out") void navigate({ to: "/sign-in", replace: true }); if (status === "in" && me?.complete) on(); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Split only words={[w("nearly"), w("There")]} corner={<Link className="btn btn-line" to="/">{w("Finish later")}</Link>}
      foot={<><span className="wl-who">{me ? w("Signed in as {email}", { email: me.email }) : ""}</span>{me && <button type="button" className="wl-out" onClick={() => void signOut().then((ok) => setStuck(!ok))}>{stuck ? w("Try again") : w("Sign out")}</button>}</>}>
      {status === "down" ? <p className="si-sub">{w("We couldn't load this.")} <button type="button" className="link" onClick={() => void loadMe()}>{w("Try again")}</button></p>
        : me && ready && !me.complete ? <Start me={me} onSaved={on} />
        : <p className="si-sub quiet" role="status">{w("One moment.")}</p>}
    </Split>
  );
}
