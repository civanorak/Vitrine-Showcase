/**
 * Bootstrap — the widget's single entry point, built into dist/v1.js as one IIFE.
 *
 * The host installs it with exactly one line and nothing else:
 *   <script defer src="https://<vitrin>.vercel.app/v1.js" data-vitrin-site="civanorak"></script>
 *
 * Boot sequence:
 *   1. find our own <script data-vitrin-site> and read the site id + the origin to talk to
 *   2. detect the host theme and inject the stylesheet into an isolated root
 *   3. GET /api/config for reasons + counts (fall back to an empty config so the
 *      widget still boots if the API is unreachable — never throw)
 *   4. wire the sheet and critique-mode toggle, mount, flush any queued pins
 *   5. log a one-line handshake (Phase 0 definition of done)
 *
 * Every entry point is wrapped so a failure means the widget is silently absent
 * and the host page is untouched (host-safe-widget §1).
 */

import type { SiteConfig } from "@shared/types";
import { detectTheme, themeVars } from "./theme";
import { injectStyles } from "./styles";
import { createApi } from "./api";
import { createSheet } from "./sheet";
import { createMode } from "./mode";
import { createChanges } from "./changes";
import { discoverAnchors } from "./anchors";

const DEBUG = __VITRIN_DEBUG__;

/** Boundary wrapper: the widget must never throw into the host page. */
const safe = <T extends unknown[]>(fn: (...a: T) => void) =>
  (...a: T): void => {
    try { fn(...a); } catch (e) { if (DEBUG) console.warn("[vitrin]", e); }
  };

/** Locates our own script tag and the data-vitrin-site it carries. The attribute
 *  is vitrin-namespaced on purpose: a bare `data-site` is used by other embedded
 *  scripts (analytics widgets), and matching it would read a foreign site id on
 *  a page that carries one. `document.currentScript` is null under `defer`, so we
 *  match on the attribute instead. */
function findScript(): HTMLScriptElement | null {
  return document.querySelector<HTMLScriptElement>("script[data-vitrin-site]");
}

/** The origin the API lives on = the origin this bundle was served from. Works
 *  for both hosted and self-hosted deployments. */
function apiBase(script: HTMLScriptElement): string {
  try {
    return new URL(script.src, location.href).origin;
  } catch {
    return location.origin;
  }
}

function boot(): void {
  if (window.__vitrin) return; // already booted — idempotent

  const script = findScript();
  const site = script?.getAttribute("data-vitrin-site")?.trim();
  if (!script || !site) {
    if (DEBUG) console.warn("[vitrin] no <script data-vitrin-site> found — not mounting");
    return;
  }

  const base = apiBase(script);
  const api = createApi(base);
  const review = new URLSearchParams(location.search).get("review") === "1";
  const source: "organic" | "seed" = review ? "seed" : "organic";

  // Isolated root: all injected DOM lives here, styles are namespaced under it,
  // and `all: initial` in the stylesheet stops the host cascade from leaking in.
  const root = document.createElement("div");
  root.className = "vitrin-root";
  root.setAttribute("style", themeVars(detectTheme()));
  injectStyles(root);
  document.body.appendChild(root);

  // Debug handle — the only global we set (host-safe-widget §2).
  window.__vitrin = { version: __VITRIN_VERSION__, site, base, review };

  api.flushOutbox();

  void mountWithConfig(root, api, site, source, review);
}

async function mountWithConfig(
  root: HTMLElement,
  api: ReturnType<typeof createApi>,
  site: string,
  source: "organic" | "seed",
  review: boolean,
): Promise<void> {
  const fetched = await api.getConfig(site);
  // Fall back to an empty-but-valid config so the widget boots even when the API
  // is unreachable. With no reasons the sheet has nothing to submit, but the
  // toggle mounts and the host page is unaffected.
  const config: SiteConfig = fetched ?? { site, reasons: [], counts: {} };

  const page = location.pathname || "/";
  const anchors = discoverAnchors();
  const openSheet = createSheet({ root, config, api, page, source });

  // In-context "what changed here" markers live only while critique mode is OFF;
  // when it turns on, hand the page over to the input affordances and back again.
  let changes: ReturnType<typeof createChanges> | null = null;
  // Track the live mode state, not `review`: the changelog fetch below can resolve
  // AFTER the visitor has already entered critique mode, and markers must not pop
  // up over the input affordances in that race.
  let modeOn = review;
  const mode = createMode({
    root, config, openSheet, review,
    onToggle: (on) => { modeOn = on; if (on) changes?.hide(); else changes?.show(); },
  });
  mode.mount();

  console.info(
    `[vitrin] v${__VITRIN_VERSION__} ready — site=${site}, sections=${anchors.length}, reasons=${config.reasons.length}${fetched ? "" : " (offline)"}`,
  );

  // Published changes are public (D5 exception) and fetched after the critique
  // path is already mounted, so this never delays Layer 1. Markers show only if
  // the page is not already in critique mode (?review=1 starts on).
  const cl = await api.getChangelog(site, review);
  if (cl && Array.isArray(cl.entries) && cl.entries.length > 0) {
    changes = createChanges({ root, config, changelog: cl, anchors });
    if (!modeOn) changes.show();
    if (__VITRIN_DEBUG__) console.info(`[vitrin] in-context changes on ${changes.count} section(s)`);
  }
}

// Run after the DOM is parsed. Under `defer` this is already true, but guard for
// direct/eager inclusion so we never touch document.body before it exists.
const start = safe(boot);
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", start, { once: true });
} else {
  start();
}
