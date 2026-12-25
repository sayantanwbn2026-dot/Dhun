import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { SignInPage } from "@/account/SignIn";
import { SHOP } from "@/config";
import { useMe } from "@/lib/me";
import { k, w } from "@/content/say";

const PROBLEMS: Record<string, string> = {
  off: k("Google sign-in isn't open yet. Use an email address, or buy without an account."),
  down: k("Sign-in isn't answering right now. Try again in a minute."),
  cancelled: k("You stopped before Google finished. Nothing was changed."),
  expired: k("That sign-in took too long or was already used. Start again."),
  failed: k("Google didn't confirm the sign-in. Try again."),
  blocked: k("This account has been closed by the shop. Write to us if that's a mistake."),
  busy: k("Too many tries. Wait ten minutes."),
};
export const Route = createFileRoute("/sign-in")({
  validateSearch: (s: Record<string, unknown>): { problem?: string; next?: string; make?: boolean } => ({
    ...(typeof s.problem === "string" && s.problem in PROBLEMS ? { problem: s.problem } : {}),
    ...(typeof s.next === "string" && /^\/[a-z-]*$/.test(s.next) ? { next: s.next } : {}),
    ...(s.make === true || s.make === 1 ? { make: true } : {}),
  }),
  head: () => ({ meta: [{ title: w("Sign in | {brand}", { brand: SHOP.brand }) }, { name: "robots", content: "noindex" }] }),
  component: SignIn,
});
function SignIn() {
  const { problem, next, make } = Route.useSearch(), { status, me } = useMe(), navigate = useNavigate();
  // Someone with a password link stays here to choose it, even when they are signed in.
  const [choosing] = useState(() => typeof location !== "undefined" && /[#&]type=recovery/.test(location.hash));
  useEffect(() => { if (status === "in" && !problem && !choosing) if (me?.owner) location.replace("/dashboard"); else void navigate({ to: me?.complete ? "/account" : "/welcome", replace: true }); }, [status, me, problem, choosing, navigate]);
  return <SignInPage make={!!make} next={next} problem={problem && w(PROBLEMS[problem])} />;
}
