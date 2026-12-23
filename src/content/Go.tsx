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
  // Side B may use the microphone and no other page may. The browser decides that when a page loads, so this one always loads.
  return <Link to={path || "/"} hash={hash} search={(prev: object) => prev} reloadDocument={path === "/side-b"} {...rest}>{children}</Link>;
}
