import { createFileRoute } from "@tanstack/react-router";
import { PageView } from "@/content/PageView";
import { keep, pageHead } from "@/content/head";
import { useContent } from "@/content/store";

export const Route = createFileRoute("/questions")({
  head: () => pageHead("questions"),
  headers: () => keep(),
  component: () => <PageView page={useContent().pages.questions} />,
});
