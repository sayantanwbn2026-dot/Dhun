import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { wordList } from "./scripts/words.mts";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  build: { outDir: process.env.BUILD_DIR ?? "dist" },
  // The database runs from node_modules: it loads its own files at run time.
  ssr: { external: ["@electric-sql/pglite", "pg"] },
  plugins: [
    tailwindcss(),
    // Every page is drawn on request, from what the owner published at /admin. The CDN keeps the copies.
    tanstackStart(),
    react(),
    wordList(),
  ],
});
