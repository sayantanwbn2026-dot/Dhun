import { createFileRoute } from "@tanstack/react-router";
import { PageView } from "@/content/PageView";
import { KEEP, pageHead } from "@/content/head";
import { useContent } from "@/content/store";

export const Route = createFileRoute("/plans")({
  head: () => pageHead("plans"),
  headers: () => KEEP,
  component: () => <PageView page={useContent().pages.plans} />,
});
