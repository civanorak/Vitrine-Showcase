import { defineConfig } from "vite";
import { resolve } from "node:path";

/**
 * Builds the whole widget into ONE self-executing file: dist/v1.js
 *
 * Constraints that this config exists to enforce (skills/bundle-budget):
 *   - single IIFE, no module graph shipped to the host page
 *   - zero runtime dependencies
 *   - <= 15 KB gzipped  (verify with `npm run size`, never by eye)
 *
 * The host site loads it with exactly one line:
 *   <script defer src=".../v1.js" data-vitrin-site="civanorak"></script>
 */
export default defineConfig({
  root: resolve(import.meta.dirname, "."),
  resolve: {
    alias: { "@shared": resolve(import.meta.dirname, "../shared") },
  },
  build: {
    outDir: resolve(import.meta.dirname, "../dist"),
    emptyOutDir: true,
    target: "es2022", // last-2-evergreen + iOS Safari >= 16 (spec §9)
    cssCodeSplit: false,
    reportCompressedSize: true,
    lib: {
      entry: resolve(import.meta.dirname, "src/index.ts"),
      name: "__vitrinBoot",
      formats: ["iife"],
      fileName: () => "v1.js",
    },
    rollupOptions: {
      output: {
        // No globals leak except window.__vitrin, set explicitly in index.ts.
        extend: false,
        inlineDynamicImports: true,
      },
    },
    minify: "esbuild",
  },
  define: {
    __VITRIN_VERSION__: JSON.stringify(process.env.npm_package_version ?? "0.0.0"),
    __VITRIN_DEBUG__: JSON.stringify(process.env.NODE_ENV !== "production"),
  },
});
