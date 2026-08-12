// @vitest-environment jsdom
/**
 * Boot smoke test — the Phase 0 definition of done, proven in a headless DOM:
 * an empty widget boots and logs a handshake, without throwing into the host
 * page. The live-portfolio version of this check waits on deployment (owner:
 * Neon + Vercel); this proves the boot logic itself.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { SiteConfig } from "@shared/types";

const CONFIG: SiteConfig = {
  site: "civanorak",
  reasons: [{ key: "begendim", emoji: "👍", label: "beğendim" }],
  counts: { hero: 3 },
};

function stubFetch(): void {
  globalThis.fetch = vi.fn(async () =>
    ({ ok: true, json: async () => CONFIG }) as unknown as Response,
  );
}

function installHost(): void {
  document.body.innerHTML =
    '<section data-vitrin-section="hero"><h2>Merhaba</h2></section>';
  const s = document.createElement("script");
  s.setAttribute("data-vitrin-site", "civanorak");
  s.src = "https://vitrin.example/v1.js";
  document.head.appendChild(s);
}

describe("widget boot", () => {
  beforeEach(() => {
    vi.resetModules();
    document.head.innerHTML = "";
    document.body.innerHTML = "";
    delete (window as { __vitrin?: unknown }).__vitrin;
    stubFetch();
    installHost();
  });

  it("boots, sets the debug handle, and logs a handshake without throwing", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});

    await import("./index"); // module auto-boots on import (readyState=complete)
    await vi.waitFor(() => expect(document.querySelector(".vitrin-toggle")).not.toBeNull());

    // The only global we set (host-safe-widget §2).
    expect(window.__vitrin).toMatchObject({ site: "civanorak" });

    // Isolated root + namespaced toggle mounted under <body>.
    const root = document.querySelector(".vitrin-root");
    expect(root).not.toBeNull();
    expect(root?.parentElement).toBe(document.body);

    // Handshake line (Phase 0 DoD).
    expect(info).toHaveBeenCalledWith(expect.stringContaining("[vitrin]"));
    expect(info).toHaveBeenCalledWith(expect.stringContaining("ready"));
  });

  it("still boots when the API is unreachable (offline fallback)", async () => {
    globalThis.fetch = vi.fn(async () => { throw new Error("network down"); });
    const info = vi.spyOn(console, "info").mockImplementation(() => {});

    await import("./index");
    await vi.waitFor(() => expect(document.querySelector(".vitrin-toggle")).not.toBeNull());

    // Boots with an empty config; the handshake marks it offline.
    expect(info).toHaveBeenCalledWith(expect.stringContaining("offline"));
  });
});
