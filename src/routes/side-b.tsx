import { createFileRoute } from "@tanstack/react-router";
import { KEEP, pageHead } from "@/content/head";
import Start from "@/side/Start";

/** The page in front of Side B's tools. */
export const Route = createFileRoute("/side-b")({
  head: () => pageHead("side-b"),
  headers: () => KEEP,
  component: () => <div className="sb-page"><Start /></div>,
});
