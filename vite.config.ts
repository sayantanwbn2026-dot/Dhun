import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { wordList } from "./scripts/words.mts";

export default defineConfig({
  resolve: {
    alias: [
      { find: "@", replacement: fileURLToPath(new URL("./src", import.meta.url)) },
      // The song splitter gives the network runner its files itself. These versions don't carry a second copy.
      { find: /^onnxruntime-web\/(wasm|webgpu)$/, replacement: fileURLToPath(new URL("./node_modules/onnxruntime-web/dist/ort.$1.min.mjs", import.meta.url)) },
    ],
  },
  worker: { format: "es" },
  // The song splitter shares memory between its workers, which a browser allows on a page that is cut off from others. server.mjs does this for the built site.
  server: { headers: { "cross-origin-opener-policy": "same-origin", "cross-origin-embedder-policy": "require-corp" } },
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
