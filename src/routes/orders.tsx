import { createFileRoute } from "@tanstack/react-router";
import { PageView } from "@/content/PageView";
import { keep, pageHead } from "@/content/head";
import { useContent } from "@/content/store";

export const Route = createFileRoute("/orders")({
  head: () => pageHead("orders"),
  headers: () => keep(),
  component: () => <PageView page={useContent().pages.orders} />,
});
