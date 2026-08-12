import { defineConfig } from "vite";
import { resolve } from "node:path";

/**
 * Builds the public changelog wall — Vitrin's one visitor-facing page, the
 * product's actual differentiator ("here is what you said, here is what I did").
 *
 * Separate from admin/vite.config.ts because this is PUBLIC: no noindex, open to
 * anyone, and it renders visitor-submitted comments. Every value goes through
 * textContent (see src/main.ts `h`) — there is no innerHTML path, so a comment
 * cannot become script.
 *
 * `base: "/wall/"` is load-bearing: the page is served under /wall (and aliased
 * to a pretty URL via vercel.json), so assets must resolve to /wall/assets/*.
 * Omitting it ships an index.html that asks for /assets/* → 404 → blank page,
 * exactly the bug that bit the admin dashboard once.
 */
export default defineConfig({
  root: resolve(import.meta.dirname, "."),
  base: "/wall/",
  resolve: {
    alias: { "@shared": resolve(import.meta.dirname, "../shared") },
  },
  build: {
    outDir: resolve(import.meta.dirname, "../dist/wall"),
    emptyOutDir: true,
    target: "es2022",
  },
});
