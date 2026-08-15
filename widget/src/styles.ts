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
  /* One elevation and one editorial-label recipe, defined once and reused — the
   * bundle-budget rule: never restate a value. --vt-elev is a print-soft shadow,
   * not the heavy app drop-shadow this widget used to wear. */
  --vt-elev: 0 6px 24px rgba(23,21,18,.12);
}
.vitrin-root button { font: inherit; cursor: pointer; pointer-events: auto; }

/* The editorial voice of the chrome is a mono, uppercase, wide-tracked micro-label.
 * It has no shared class because each label already has its own (--sub, --count,
 * --tag …); the recipe below is repeated by hand on each so the markup stays put. */

/* --- critique-mode toggle --------------------------------------------------- */
.vitrin-toggle {
  position: fixed;
  right: 16px;
  bottom: 16px;
  min-height: 44px;
  padding: 0 18px;
  display: inline-flex;
  align-items: center;
  gap: 9px;
  border: 1px solid transparent;
  border-radius: var(--vt-radius, 999px);
  background: var(--vt-accent, #c73e2e);
  color: var(--vt-accent-text, #fff);
  font-family: var(--vt-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 11px; font-weight: 600; letter-spacing: .12em; text-transform: uppercase;
  box-shadow: var(--vt-elev);
  pointer-events: auto;
  /* Above the read-only "what changed" panel (.vitrin-view, z1) so tapping the
   * toggle straight from a viewed comment enters critique mode in one click —
   * but below the critique sheet (.vitrin-backdrop, z3), whose modal covers it. */
  z-index: 2;
}
/* A small dot echoes the mockup's toggle and gives the mono label an anchor. */
.vitrin-toggle::before {
  content: ""; width: 7px; height: 7px; border-radius: 50%;
  background: currentColor; opacity: .9;
}
/* ON = withdrawn to an outline pill (mockup's on-state): the assertive fill did
 * its job recruiting the tap; once engaged it should recede, not shout. */
.vitrin-toggle[aria-pressed="true"] {
  background: var(--vt-surface, #fff);
  color: var(--vt-accent, #c73e2e);
  border-color: var(--vt-accent, #c73e2e);
}
.vitrin-toggle:focus-visible { outline: 2px solid var(--vt-accent, #c73e2e); outline-offset: 2px; }

/* --- page dim (overlay element, never document.body.style) ------------------ */
.vitrin-overlay {
  position: fixed;
  inset: 0;
  background: rgba(23,21,18,.24);
  opacity: 0;
  transition: opacity var(--vt-dur, 200ms) ease;
  pointer-events: none;
}
.vitrin-overlay[data-on="1"] { opacity: 1; }

/* --- per-section affordance (an invitation to critique, not a score) -------- */
.vitrin-aff {
  position: fixed;
  min-width: 44px;
  min-height: 44px;
  padding: 0 14px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  transform: translate(-50%, -50%);
  border: 1px dashed var(--vt-accent, #c73e2e);
  border-radius: 999px;
  background: var(--vt-surface, #fff);
  color: var(--vt-accent, #c73e2e);
  font-family: var(--vt-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 15px; font-weight: 600; line-height: 1;
  box-shadow: var(--vt-elev);
  transition: background var(--vt-dur, 160ms) ease, color var(--vt-dur, 160ms) ease;
}
.vitrin-aff:hover { background: var(--vt-accent, #c73e2e); color: var(--vt-accent-text, #fff); border-style: solid; }
.vitrin-aff:hover .vitrin-aff-dot { background: var(--vt-accent-text, #fff); }
.vitrin-aff:focus-visible { outline: 2px solid var(--vt-accent, #c73e2e); outline-offset: 2px; }
.vitrin-aff-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--vt-accent, #c73e2e); }

/* --- sheet (Layer 1 reasons, then Layer 2 text) ----------------------------- */
.vitrin-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(23,21,18,.32);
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
  max-width: 440px;
  margin: 0 12px 12px;
  padding: 18px 18px 16px;
  border: 1px solid var(--vt-border, #e4e4e7);
  border-radius: var(--vt-radius, 14px);
  background: var(--vt-surface, #fff);
  box-shadow: var(--vt-elev);
  animation: vitrin-rise var(--vt-dur, 220ms) cubic-bezier(.16,1,.3,1) both;
}
@keyframes vitrin-rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@media (min-width: 560px) { .vitrin-backdrop { align-items: center; } .vitrin-sheet { margin: 0; } }

/* A hairline under the head separates the label zone from the choices, the way
 * the portfolio rules its section headers. */
.vitrin-sheet-head {
  display: flex; align-items: flex-start; justify-content: space-between;
  gap: 12px; padding-bottom: 12px; margin-bottom: 14px;
  border-bottom: 1px solid var(--vt-border, #e4e4e7);
}
.vitrin-sheet-title { font-size: 16px; font-weight: 700; line-height: 1.25; }
/* The subtitle is the editorial eyebrow; markup sets its text, this makes it a label. */
.vitrin-sheet-sub {
  font-family: var(--vt-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 10px; font-weight: 500; letter-spacing: .14em; text-transform: uppercase;
  color: var(--vt-muted, #6b6b73); margin-top: 6px;
}
.vitrin-close {
  flex: none;
  min-width: 44px; min-height: 44px; margin: -6px -8px 0 0;
  border: 0; background: transparent;
  color: var(--vt-muted, #6b6b73); font-size: 22px; line-height: 1; border-radius: 999px;
}
.vitrin-close:hover { color: var(--vt-text, #16161a); }
.vitrin-close:focus-visible { outline: 2px solid var(--vt-accent, #c73e2e); }

/* Reasons are pill chips that wrap like set type — not a rigid 2-column grid.
 * Each still clears the 44px tap minimum via padding (host-safe §8). */
.vitrin-reasons { display: flex; flex-wrap: wrap; gap: 8px; }
.vitrin-reason {
  min-height: 44px;
  display: inline-flex; align-items: center; gap: 8px;
  padding: 0 15px;
  border: 1px solid var(--vt-border, #e4e4e7);
  border-radius: 999px;
  background: var(--vt-bg, #fff);
  color: var(--vt-text, #16161a);
  font-size: 14px; font-weight: 500; text-align: left;
  transition: border-color var(--vt-dur, 160ms) ease, background var(--vt-dur, 160ms) ease;
}
.vitrin-reason:hover { border-color: var(--vt-accent, #c73e2e); background: var(--vt-surface, #fff); }
.vitrin-reason:focus-visible { outline: 2px solid var(--vt-accent, #c73e2e); outline-offset: 1px; }
.vitrin-reason[aria-pressed="true"] { background: var(--vt-accent, #c73e2e); color: var(--vt-accent-text, #fff); border-color: transparent; }
/* Left in a previous visit: muted, clearly "done" — never the bold accent of a
 * fresh in-session pick, so it can't read as "currently selected". */
.vitrin-reason.vitrin-done { opacity: .55; border-style: dashed; }
.vitrin-reason-emoji { font-size: 17px; }

/* --- Layer 2 (optional free text) ------------------------------------------- */
.vitrin-text { margin-top: 14px; }
.vitrin-textarea {
  width: 100%;
  min-height: 76px;
  padding: 11px 12px;
  resize: vertical;
  border: 1px solid var(--vt-border, #e4e4e7);
  border-radius: var(--vt-radius, 10px);
  background: var(--vt-bg, #fff);
  color: var(--vt-text, #16161a);
  font: inherit; font-size: 14px; line-height: 1.5;
}
.vitrin-textarea:focus-visible { outline: 2px solid var(--vt-accent, #c73e2e); outline-offset: 0; }
.vitrin-row { display: flex; align-items: center; justify-content: space-between; margin-top: 10px; gap: 12px; }
.vitrin-count {
  font-family: var(--vt-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 11px; letter-spacing: .06em; color: var(--vt-muted, #6b6b73);
}
.vitrin-send {
  min-height: 40px; padding: 0 18px;
  border: 0; border-radius: 999px;
  background: var(--vt-accent, #c73e2e); color: var(--vt-accent-text, #fff);
  font-size: 13px; font-weight: 700; letter-spacing: .02em;
}
.vitrin-send:disabled { opacity: .45; }
.vitrin-note { margin-top: 10px; font-size: 12px; line-height: 1.45; color: var(--vt-muted, #6b6b73); }

/* --- undo affordance for the deferred Layer 1 send -------------------------- */
.vitrin-undo {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  margin-top: 14px; padding: 7px 7px 7px 15px;
  border: 1px dashed var(--vt-border, #e4e4e7);
  border-radius: 999px;
  background: var(--vt-bg, #fff);
}
.vitrin-undo[hidden] { display: none; }
.vitrin-undo-text {
  font-family: var(--vt-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 10.5px; letter-spacing: .12em; text-transform: uppercase; color: var(--vt-muted, #6b6b73);
}
.vitrin-undo-btn {
  min-height: 40px; padding: 0 16px;
  border: 0; border-radius: 999px;
  background: transparent; color: var(--vt-accent, #c73e2e);
  font-size: 13px; font-weight: 700;
}
.vitrin-undo-btn:hover { text-decoration: underline; }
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
  padding: 0 13px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  transform: translate(-50%, -50%);
  border: 1px solid var(--vt-accent, #2b4c7e);
  border-radius: 999px;
  background: var(--vt-surface, #fff);
  color: var(--vt-accent, #2b4c7e);
  font-family: var(--vt-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 10.5px; font-weight: 600; letter-spacing: .08em;
  box-shadow: var(--vt-elev);
}
.vitrin-changes:hover { background: var(--vt-accent, #2b4c7e); color: var(--vt-accent-text, #fff); }
.vitrin-changes:focus-visible { outline: 2px solid var(--vt-accent, #2b4c7e); outline-offset: 2px; }
.vitrin-changes-dot { font-size: 12px; }

/* --- read-only "what changed" panel (reuses .vitrin-backdrop/.vitrin-sheet) - */
.vitrin-changes-list { max-height: 60vh; overflow-y: auto; display: grid; gap: 10px; }
.vitrin-change {
  padding: 14px;
  border: 1px solid var(--vt-border, #e4e4e7);
  border-radius: var(--vt-radius, 12px);
  background: var(--vt-bg, #fff);
}
.vitrin-change-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
.vitrin-chip {
  font-size: 12px; font-weight: 600; padding: 3px 10px; border-radius: 999px;
  background: var(--vt-surface, #fff); border: 1px solid var(--vt-border, #e4e4e7); color: var(--vt-text, #16161a);
}
.vitrin-change-date {
  font-family: var(--vt-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 10.5px; letter-spacing: .06em; color: var(--vt-muted, #6b6b73);
}
/* The critique itself, set as a pulled quote — the editorial heart of the panel. */
.vitrin-change-crit {
  margin: 0 0 12px; padding: 2px 0 2px 12px;
  border-left: 2px solid var(--vt-accent, #2b4c7e);
  font-style: italic; color: var(--vt-text, #16161a); font-size: 15px; line-height: 1.45;
}
.vitrin-change-tag {
  font-family: var(--vt-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 10px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: var(--vt-accent, #2b4c7e);
}
.vitrin-change-text { margin: 5px 0 0; font-size: 14px; line-height: 1.5; }
.vitrin-change-proof {
  display: inline-block; margin-top: 12px;
  font-family: var(--vt-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 11px; letter-spacing: .04em;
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
  font-size: 13px; line-height: 1.45;
  box-shadow: var(--vt-elev);
  pointer-events: auto;
}

@media (prefers-reduced-motion: reduce) {
  .vitrin-overlay { transition: none; }
  .vitrin-sheet { animation: none; }
  .vitrin-aff, .vitrin-reason { transition: none; }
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
