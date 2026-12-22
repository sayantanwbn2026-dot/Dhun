import { useEffect } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Page } from "@/account/parts";
import { SHOP } from "@/config";
import { useMe } from "@/lib/me";

const PROBLEMS: Record<string, string> = {
  off: "Accounts aren't open yet. You can still buy without one.",
  down: "Sign-in isn't answering right now. Try again in a minute.",
  cancelled: "You stopped before Google finished. Nothing was changed.",
  expired: "That sign-in took too long or was already used. Start again.",
  failed: "Google didn't confirm the sign-in. Try again.",
  blocked: "This account has been closed by the shop. Write to us if that's a mistake.",
  busy: "Too many tries. Wait ten minutes.",
};
export const Route = createFileRoute("/sign-in")({
  validateSearch: (s: Record<string, unknown>): { problem?: string; next?: string } => ({
    ...(typeof s.problem === "string" && s.problem in PROBLEMS ? { problem: s.problem } : {}),
    ...(typeof s.next === "string" && /^\/[a-z-]*$/.test(s.next) ? { next: s.next } : {}),
  }),
  head: () => ({ meta: [{ title: `Sign in | ${SHOP.brand}` }, { name: "robots", content: "noindex" }] }),
  component: SignIn,
});
function SignIn() {
  const { problem, next } = Route.useSearch(), { status, me } = useMe(), navigate = useNavigate();
  useEffect(() => { if (status === "in" && !problem) void navigate({ to: me?.complete ? "/account" : "/welcome", replace: true }); }, [status, me, problem, navigate]);
  return (
    <Page words={["come", "Inside"]} title="Sign in or make an account">
      {problem && <p className="ac-problem" role="alert">{PROBLEMS[problem]}</p>}
      <p className="quiet">Your orders in one place, and the beats you make on Side B kept for you.</p>
      <a className="btn ac-google" href={`/api/auth/google${next ? `?next=${encodeURIComponent(next)}` : ""}`}><Google />Continue with Google</a>
      <ul className="ac-list">
        <li>We get your name and email address from Google. Never your password.</li>
        <li>You add your country, city and phone number next.</li>
        <li>You can delete your account whenever you like.</li>
      </ul>
      <p className="ac-foot"><Link className="link" to="/privacy">What we keep and why</Link></p>
    </Page>
  );
}
const Google = () => (
  <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-3.100-.4-4.500H24v8.500h11.800c-.5 2.800-2.100 5.100-4.400 6.700v5.500h7.100c4.200-3.800 6.600-9.500 6.600-16.200z" /><path fill="#34A853" d="M24 46c5.900 0 10.900-2 14.500-5.300l-7.100-5.500c-2 1.300-4.500 2.100-7.400 2.100-5.700 0-10.500-3.900-12.300-9H4.400v5.700C8 41.100 15.400 46 24 46z" /><path fill="#FBBC05" d="M11.700 28.200c-.4-1.300-.7-2.700-.7-4.200s.3-2.900.7-4.200v-5.700H4.400C2.900 17.100 2 20.400 2 24s.9 6.900 2.400 9.900l7.300-5.700z" /><path fill="#EA4335" d="M24 10.800c3.200 0 6.100 1.100 8.400 3.300l6.300-6.300C34.900 4.200 29.900 2 24 2 15.400 2 8 6.900 4.400 14.100l7.300 5.700c1.800-5.200 6.600-9 12.300-9z" /></svg>
);
