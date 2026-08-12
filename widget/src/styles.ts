/**
 * The widget's entire stylesheet — one template string, injected into one
 * <style> element inside #vitrin-root (host-safe-widget §3).
 *
 * Two rules govern everything here:
 *
 *   1. Every colour and size reads a CSS custom property WITH A FALLBACK, e.g.
 *      `var(--vt-accent, #c73e2e)`. The `--vt-*` values are written onto the root
 *      element by theme.ts (`themeVars`), so the widget dresses itself to match
 *      the host. If theming fails, the fallback keeps it usable, never invisible.
 *
 *   2. Every selector is class-scoped under `.vitrin-*`. We never style a bare
 *      tag and never touch a host element. The root sets `all: initial` so the
 *      host's cascade cannot leak in and ours cannot leak out.
 *
 * Bytes: this string is the biggest single chunk of the bundle after logic
 * (bundle-budget). Selectors stay flat, values are never restated, and anything
 * cosmetic that costs real bytes is cut before anything functional.
 */

export const CSS = `
.vitrin-root, .vitrin-root * { box-sizing: border-box; }
.vitrin-root {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  pointer-events: none;
  font-family: var(--vt-font, system-ui, -apple-system, Segoe UI, Roboto, sans-serif);
  color: var(--vt-text, #16161a);
  -webkit-font-smoothing: antialiased;
}
.vitrin-root button { font: inherit; cursor: pointer; pointer-events: auto; }

/* --- critique-mode toggle --------------------------------------------------- */
.vitrin-toggle {
  position: fixed;
  right: 16px;
  bottom: 16px;
  min-height: 44px;
  padding: 0 16px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: 1px solid var(--vt-border, #e4e4e7);
  border-radius: var(--vt-radius, 999px);
  background: var(--vt-accent, #c73e2e);
  color: var(--vt-accent-text, #fff);
  font-size: 14px;
  font-weight: 600;
  box-shadow: 0 4px 16px rgba(0,0,0,.18);
  pointer-events: auto;
  /* Above the read-only "what changed" panel (.vitrin-view, z1) so tapping the
   * toggle straight from a viewed comment enters critique mode in one click —
   * but below the critique sheet (.vitrin-backdrop, z3), whose modal covers it. */
  z-index: 2;
}
.vitrin-toggle[aria-pressed="true"] { background: var(--vt-surface, #fff); color: var(--vt-text, #16161a); }
.vitrin-toggle:focus-visible { outline: 2px solid var(--vt-accent, #c73e2e); outline-offset: 2px; }

/* --- page dim (overlay element, never document.body.style) ------------------ */
.vitrin-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,.28);
  opacity: 0;
  transition: opacity var(--vt-dur, 200ms) ease;
  pointer-events: none;
}
.vitrin-overlay[data-on="1"] { opacity: 1; }

/* --- per-section affordance (shows aggregate count only) -------------------- */
.vitrin-aff {
  position: fixed;
  min-width: 44px;
  min-height: 44px;
  padding: 0 12px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transform: translate(-50%, -50%);
  border: 1px solid var(--vt-border, #e4e4e7);
  border-radius: 999px;
  background: var(--vt-surface, #fff);
  color: var(--vt-text, #16161a);
  font-size: 13px;
  font-weight: 600;
  box-shadow: 0 2px 10px rgba(0,0,0,.16);
}
.vitrin-aff:focus-visible { outline: 2px solid var(--vt-accent, #c73e2e); outline-offset: 2px; }
.vitrin-aff-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--vt-accent, #c73e2e); }

/* --- sheet (Layer 1 reasons, then Layer 2 text) ----------------------------- */
.vitrin-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,.4);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  pointer-events: auto;
  z-index: 3; /* critique sheet: a true modal, above the toggle */
}
/* Read-only "what changed" panel: sits BELOW the toggle so a viewer can jump
 * straight into critique mode without a dead first click (see .vitrin-toggle). */
.vitrin-backdrop.vitrin-view { z-index: 1; }
.vitrin-sheet {
  width: 100%;
  max-width: 460px;
  margin: 0 12px 12px;
  padding: 16px;
  border: 1px solid var(--vt-border, #e4e4e7);
  border-radius: var(--vt-radius, 14px);
  background: var(--vt-surface, #fff);
  box-shadow: 0 -8px 40px rgba(0,0,0,.24);
}
@media (min-width: 560px) { .vitrin-backdrop { align-items: center; } .vitrin-sheet { margin: 0; } }

.vitrin-sheet-head { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 12px; }
.vitrin-sheet-title { font-size: 15px; font-weight: 700; }
.vitrin-sheet-sub { font-size: 12px; color: var(--vt-muted, #6b6b73); }
.vitrin-close {
  min-width: 44px; min-height: 44px; border: 0; background: transparent;
  color: var(--vt-muted, #6b6b73); font-size: 20px; line-height: 1; border-radius: 8px;
}
.vitrin-close:focus-visible { outline: 2px solid var(--vt-accent, #c73e2e); }

.vitrin-reasons { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.vitrin-reason {
  min-height: 48px;
  display: flex; align-items: center; gap: 10px;
  padding: 0 12px;
  border: 1px solid var(--vt-border, #e4e4e7);
  border-radius: var(--vt-radius, 12px);
  background: var(--vt-surface, #fff);
  color: var(--vt-text, #16161a);
  font-size: 14px; font-weight: 600; text-align: left;
}
.vitrin-reason:hover { border-color: var(--vt-accent, #c73e2e); }
.vitrin-reason:focus-visible { outline: 2px solid var(--vt-accent, #c73e2e); outline-offset: 1px; }
.vitrin-reason[aria-pressed="true"] { background: var(--vt-accent, #c73e2e); color: var(--vt-accent-text, #fff); border-color: transparent; }
/* Left in a previous visit: muted, clearly "done" — never the bold accent of a
 * fresh in-session pick, so it can't read as "currently selected". */
.vitrin-reason.vitrin-done { opacity: .6; border-style: dashed; }
.vitrin-reason-emoji { font-size: 18px; }

/* --- Layer 2 (optional free text) ------------------------------------------- */
.vitrin-text { margin-top: 12px; }
.vitrin-textarea {
  width: 100%;
  min-height: 72px;
  padding: 10px;
  resize: vertical;
  border: 1px solid var(--vt-border, #e4e4e7);
  border-radius: var(--vt-radius, 10px);
  background: var(--vt-bg, #fff);
  color: var(--vt-text, #16161a);
  font: inherit; font-size: 14px;
}
.vitrin-textarea:focus-visible { outline: 2px solid var(--vt-accent, #c73e2e); }
.vitrin-row { display: flex; align-items: center; justify-content: space-between; margin-top: 8px; gap: 12px; }
.vitrin-count { font-size: 12px; color: var(--vt-muted, #6b6b73); }
.vitrin-send {
  min-height: 40px; padding: 0 16px;
  border: 0; border-radius: var(--vt-radius, 10px);
  background: var(--vt-accent, #c73e2e); color: var(--vt-accent-text, #fff);
  font-size: 14px; font-weight: 700;
}
.vitrin-send:disabled { opacity: .5; }
.vitrin-note { margin-top: 10px; font-size: 12px; color: var(--vt-muted, #6b6b73); }

/* --- undo affordance for the deferred Layer 1 send -------------------------- */
.vitrin-undo {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  margin-top: 12px; padding: 8px 8px 8px 14px;
  border: 1px solid var(--vt-border, #e4e4e7);
  border-radius: var(--vt-radius, 10px);
  background: var(--vt-surface, #fff);
  font-size: 13px; color: var(--vt-muted, #6b6b73);
}
.vitrin-undo[hidden] { display: none; }
.vitrin-undo-btn {
  min-height: 44px; padding: 0 14px;
  border: 1px solid var(--vt-border, #e4e4e7);
  border-radius: var(--vt-radius, 10px);
  background: transparent; color: var(--vt-accent, #c73e2e);
  font-size: 14px; font-weight: 700;
}
.vitrin-undo-btn:focus-visible { outline: 2px solid var(--vt-accent, #c73e2e); outline-offset: 1px; }

/* Honeypot: visually and semantically gone for humans, present for dumb bots. */
.vitrin-hp {
  position: absolute !important;
  left: -9999px !important;
  width: 1px; height: 1px;
  opacity: 0; pointer-events: none;
}

/* --- in-context "what changed" marker (critique mode OFF) ------------------- */
.vitrin-changes {
  position: fixed;
  min-height: 32px;
  padding: 0 12px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transform: translate(-50%, -50%);
  border: 1px solid var(--vt-accent, #2b4c7e);
  border-radius: 999px;
  background: var(--vt-surface, #fff);
  color: var(--vt-accent, #2b4c7e);
  font-size: 12px;
  font-weight: 600;
  box-shadow: 0 2px 10px rgba(0,0,0,.14);
}
.vitrin-changes:hover { background: var(--vt-accent, #2b4c7e); color: var(--vt-accent-text, #fff); }
.vitrin-changes:focus-visible { outline: 2px solid var(--vt-accent, #2b4c7e); outline-offset: 2px; }
.vitrin-changes-dot { font-size: 12px; }

/* --- read-only "what changed" panel (reuses .vitrin-backdrop/.vitrin-sheet) - */
.vitrin-changes-list { max-height: 60vh; overflow-y: auto; display: grid; gap: 10px; }
.vitrin-change {
  padding: 12px;
  border: 1px solid var(--vt-border, #e4e4e7);
  border-radius: var(--vt-radius, 12px);
  background: var(--vt-bg, #fff);
}
.vitrin-change-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 8px; }
.vitrin-chip {
  font-size: 12px; font-weight: 600; padding: 2px 8px; border-radius: 999px;
  background: var(--vt-surface, #fff); border: 1px solid var(--vt-border, #e4e4e7); color: var(--vt-text, #16161a);
}
.vitrin-change-date { font-size: 12px; color: var(--vt-muted, #6b6b73); }
.vitrin-change-crit {
  margin: 0 0 10px; padding: 2px 0 2px 10px;
  border-left: 3px solid var(--vt-accent, #2b4c7e);
  font-style: italic; color: var(--vt-muted, #6b6b73); font-size: 14px;
}
.vitrin-change-tag { font-size: 11px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: var(--vt-accent, #2b4c7e); }
.vitrin-change-text { margin: 4px 0 0; font-size: 14px; }
.vitrin-change-proof {
  display: inline-block; margin-top: 10px; font-size: 13px; font-weight: 600;
  color: var(--vt-accent, #2b4c7e); text-decoration: none; border-bottom: 1px solid currentColor;
}

/* --- one-time ?review=1 explainer ------------------------------------------- */
.vitrin-explain {
  position: fixed; right: 16px; bottom: 68px;
  max-width: 260px; padding: 12px 14px;
  border: 1px solid var(--vt-border, #e4e4e7);
  border-radius: var(--vt-radius, 12px);
  background: var(--vt-surface, #fff);
  color: var(--vt-text, #16161a);
  font-size: 13px; line-height: 1.4;
  box-shadow: 0 6px 24px rgba(0,0,0,.2);
  pointer-events: auto;
}

@media (prefers-reduced-motion: reduce) {
  .vitrin-overlay { transition: none; }
}
`;

/**
 * Injects the stylesheet exactly once, into the given root. Idempotent: a second
 * call is a no-op, so re-mounting never stacks <style> tags.
 */
export function injectStyles(root: HTMLElement): void {
  if (root.querySelector("style[data-vitrin]")) return;
  const style = document.createElement("style");
  style.setAttribute("data-vitrin", "");
  style.textContent = CSS;
  root.appendChild(style);
}
