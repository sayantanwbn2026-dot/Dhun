import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { SignInPage } from "@/account/SignIn";
import { SHOP } from "@/config";
import { useMe } from "@/lib/me";

const PROBLEMS: Record<string, string> = {
  off: "Google sign-in isn't open yet. Use an email address, or buy without an account.",
  down: "Sign-in isn't answering right now. Try again in a minute.",
  cancelled: "You stopped before Google finished. Nothing was changed.",
  expired: "That sign-in took too long or was already used. Start again.",
  failed: "Google didn't confirm the sign-in. Try again.",
  blocked: "This account has been closed by the shop. Write to us if that's a mistake.",
  busy: "Too many tries. Wait ten minutes.",
};
export const Route = createFileRoute("/sign-in")({
  validateSearch: (s: Record<string, unknown>): { problem?: string; next?: string; make?: boolean } => ({
    ...(typeof s.problem === "string" && s.problem in PROBLEMS ? { problem: s.problem } : {}),
    ...(typeof s.next === "string" && /^\/[a-z-]*$/.test(s.next) ? { next: s.next } : {}),
    ...(s.make === true || s.make === 1 ? { make: true } : {}),
  }),
  head: () => ({ meta: [{ title: `Sign in | ${SHOP.brand}` }, { name: "robots", content: "noindex" }] }),
  component: SignIn,
});
function SignIn() {
  const { problem, next, make } = Route.useSearch(), { status, me } = useMe(), navigate = useNavigate();
  useEffect(() => { if (status === "in" && !problem) void navigate({ to: me?.complete ? "/account" : "/welcome", replace: true }); }, [status, me, problem, navigate]);
  return <SignInPage make={!!make} next={next} problem={problem && PROBLEMS[problem]} />;
}
