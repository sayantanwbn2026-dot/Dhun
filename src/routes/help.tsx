import { createFileRoute } from "@tanstack/react-router";
import { PageView } from "@/content/PageView";
import { keep, pageHead } from "@/content/head";
import { useContent } from "@/content/store";

export const Route = createFileRoute("/help")({
  head: () => pageHead("help"),
  headers: () => keep(),
  component: () => <PageView page={useContent().pages.help} />,
});
