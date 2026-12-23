import { createRouter } from "@tanstack/react-router";
import { Broken } from "@/components/ui/Broken";
import { dehydrate, hydrate } from "@/content/store";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  return createRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultErrorComponent: Broken,
    // What the owner changed travels with the page, and is in place before anything draws.
    dehydrate, hydrate,
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
