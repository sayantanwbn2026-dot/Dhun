// What the site's content may look like (src/content/schema.ts), ready to use outside the site.
import { fileURLToPath } from "node:url";
import { build } from "vite";

const src = fileURLToPath(new URL("../src", import.meta.url));
/** Built in memory: nothing is written to disk. */
export async function schema() {
  const made = await build({ configFile: false, logLevel: "error", resolve: { alias: { "@": src } }, publicDir: false, ssr: { noExternal: true }, build: { ssr: `${src}/content/schema.ts`, write: false, minify: false } });
  const { output } = Array.isArray(made) ? made[0] : made;
  return import(`data:text/javascript;base64,${Buffer.from(output[0].code).toString("base64")}`);
}
