import { createFileRoute } from "@tanstack/react-router";
import { PageView } from "@/content/PageView";
import { keep, pageHead } from "@/content/head";
import { useContent } from "@/content/store";

// Describes what this software does. Have it read by someone who knows the law where the business is.
export const Route = createFileRoute("/privacy")({
  head: () => pageHead("privacy"),
  headers: () => keep(),
  component: () => <PageView page={useContent().pages.privacy} />,
});
