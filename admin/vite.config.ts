import { defineConfig } from "vite";
import { resolve } from "node:path";

/**
 * Builds the owner dashboard SPA. Separate from widget/vite.config.ts on purpose:
 * the widget is a byte-budgeted IIFE injected into someone else's page; this is a
 * first-party app served from Vitrin's own origin, under no size budget and free
 * to ship a normal module graph.
 *
 * `@shared` resolves to the same shared/types.ts the widget and api use, so the
 * Pin/Reason contract has exactly one definition across all three surfaces.
 *
 * In dev, a proxy forwards /api/* to the local dev harness (scripts/dev-admin.mjs)
 * so the dashboard talks to real Neon-backed endpoint cores before Vercel exists.
 */
export default defineConfig({
  root: resolve(import.meta.dirname, "."),
  // Dashboard is served under /admin, so assets must resolve to /admin/assets/*.
  // Without this, the built HTML references /assets/* (404) and the SPA never mounts.
  base: "/admin/",
  resolve: {
    alias: { "@shared": resolve(import.meta.dirname, "../shared") },
  },
  server: {
    port: 5174,
    proxy: { "/api": "http://localhost:8787" },
  },
  build: {
    outDir: resolve(import.meta.dirname, "../dist/admin"),
    emptyOutDir: true,
    target: "es2022",
  },
});
