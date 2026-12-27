import { createFileRoute } from "@tanstack/react-router";
import { keep, pageHead } from "@/content/head";
import { SideB, sideHead } from "@/side/Gate";
import Start from "@/side/Start";

/** The page in front of Side B's tools. */
export const Route = createFileRoute("/side-b")({
  head: () => sideHead(pageHead("side-b")),
  headers: () => keep(),
  component: () => <SideB><div className="sb-page"><Start /></div></SideB>,
});
