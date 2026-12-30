/** Bundles the web app into public/app.js. */
import { build } from "esbuild";

await build({
  entryPoints: ["src/web/main.ts"], outfile: "public/app.js", bundle: true, format: "esm", target: "es2023",
  minify: true, sourcemap: false, legalComments: "none", logLevel: "warning",
});
