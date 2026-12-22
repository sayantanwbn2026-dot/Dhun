import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  build: { outDir: process.env.BUILD_DIR ?? "dist" },
  // The database runs from node_modules: it loads its own files at run time.
  ssr: { external: ["@electric-sql/pglite", "pg"] },
  plugins: [
    tailwindcss(),
    // Pages that never change per visitor are built as plain HTML, so a CDN can
    // serve them without touching the server. The rest is rendered on request.
    tanstackStart({
      prerender: { enabled: true, crawlLinks: false, autoStaticPathsDiscovery: false },
      pages: [{ path: "/" }, { path: "/premium" }, { path: "/side-b" }],
    }),
    react(),
  ],
});
