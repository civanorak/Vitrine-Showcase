import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

/**
 * Test config. Mirrors the two things widget/vite.config.ts provides that the
 * source depends on but vitest does not supply by default:
 *   - the `@shared` alias, and
 *   - the compile-time `define` constants (so `__VITRIN_DEBUG__` etc. resolve).
 */
export default defineConfig({
  resolve: {
    alias: { "@shared": resolve(import.meta.dirname, "shared") },
  },
  define: {
    __VITRIN_VERSION__: JSON.stringify("0.0.0-test"),
    __VITRIN_DEBUG__: "false",
  },
});
