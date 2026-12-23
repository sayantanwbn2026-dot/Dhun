import type { AnchorHTMLAttributes, ReactNode } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import type { To } from "./types";

type P = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { to: To; children?: ReactNode };
/** A link to wherever the owner pointed it: a page, a part of a page, another site, an email address or a phone number. */
export function Go({ to, children, ...rest }: P) {
  const here = useLocation({ select: (l) => l.pathname });
  if (!to) return null;
  if (!to.startsWith("/")) return <a href={to} {...(/^https?:/.test(to) ? { target: "_blank", rel: "noopener noreferrer" } : {})} {...rest}>{children}</a>;
  const [path, hash] = to.split("#");
  // On the page it is already on, a link to a part of it just moves there.
  if (hash && (path || "/") === here) return <a href={`#${hash}`} {...rest}>{children}</a>;
  // Some pages may use the microphone or shared memory and the others may not. The browser decides that when a page loads, so these always load.
  return <Link to={path || "/"} hash={hash} search={(prev: object) => prev} reloadDocument={/^\/(side-b|studio|guitar|splitter|tuner)$/.test(path)} {...rest}>{children}</Link>;
}
