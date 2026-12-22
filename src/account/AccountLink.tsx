import { Link } from "@tanstack/react-router";
import { useMe } from "@/lib/me";

/** The way in, or the way to your own page. */
export function AccountLink({ className }: { className?: string }) {
  const { status } = useMe();
  return status === "in" ? <Link className={className} to="/account">Account</Link> : <Link className={className} to="/sign-in">Sign in</Link>;
}
/** The same, as the button in the top right corner of every page. */
export function SignButton() {
  const { status } = useMe();
  return <AccountLink className={`btn sign${status === "in" ? " btn-line" : ""}`} />;
}
