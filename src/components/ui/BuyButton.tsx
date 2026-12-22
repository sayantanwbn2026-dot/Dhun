import type { ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import type { PlanId } from "@/config";
import { shopUi } from "@/shop/ui";

/**
 * The one way to order. It is a plain link to the checkout page, so it works
 * before any script has loaded. Once the checkout is ready it opens over the
 * page instead, and Back closes it.
 */
export function BuyLink({ plan, className = "btn", children }: { plan: PlanId; className?: string; children: ReactNode }) {
  const navigate = useNavigate();
  return (
    <Link className={className} to="/checkout" search={(prev) => ({ ...prev, plan })} preload={false}
      onClick={(e) => {
        if (!shopUi.ready || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        void navigate({ to: ".", search: (prev) => ({ ...prev, plan }), state: (s) => ({ ...s, checkout: true }), resetScroll: false });
      }}>{children}</Link>
  );
}
