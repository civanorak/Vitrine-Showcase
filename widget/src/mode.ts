/**
 * Critique mode — the on/off layer the visitor toggles.
 *
 * OFF by default. A small fixed toggle turns it on; `?review=1` turns it on
 * automatically and marks every pin from the session as `source='seed'` so
 * seeded pins never count toward the Phase A gate (shared/types PinSource).
 *
 * When ON:
 *   - a dim overlay ELEMENT covers the page (never document.body.style —
 *     host-safe-widget §2),
 *   - each opted-in section shows one affordance bubble carrying its AGGREGATE
 *     COUNT ONLY (D5: contents are never rendered to a visitor),
 *   - tapping a bubble opens the input sheet for that section.
 *
 * Affordances are positioned with getBoundingClientRect() every frame they may
 * have moved (scroll/resize), never from cached offsets — the portfolio's
 * `#systems` track slides under translate3d and a cached position would be wrong
 * one frame later (host-safe-widget §4). All listeners are passive and are
 * removed the moment mode turns off.
 */

import type { SiteConfig } from "@shared/types";
import type { Anchor } from "./anchors";
import { discoverAnchors, rectOf, isInView } from "./anchors";
import { closeSheet } from "./sheet";

const EXPLAIN_KEY = "vitrin_explain_seen";

export interface ModeContext {
  readonly root: HTMLElement;
  readonly config: SiteConfig;
  readonly openSheet: (a: Anchor) => void;
  /** true when ?review=1 — start ON and show the one-time explainer. */
  readonly review: boolean;
  /** Fired whenever critique mode flips. Lets index.ts hand the page back and
   *  forth between "leave feedback" (on) and "see what changed" (off). */
  readonly onToggle?: (on: boolean) => void;
}

interface Affordance {
  readonly anchor: Anchor;
  readonly btn: HTMLButtonElement;
}

export function createMode(ctx: ModeContext) {
  let on = false;
  let affordances: Affordance[] = [];
  let raf = 0;
  let dirty = false;

  const overlay = document.createElement("div");
  overlay.className = "vitrin-overlay";

  const toggle = document.createElement("button");
  toggle.className = "vitrin-toggle";
  toggle.type = "button";
  toggle.setAttribute("aria-pressed", "false");
  toggle.textContent = "Eleştir";

  // --- positioning ----------------------------------------------------------

  // A frame is scheduled only when something may have moved (markDirty). When the
  // page is still, no rAF is queued and the loop idles — no per-frame work while
  // critique mode merely sits open (widget review, MEDIUM).
  const markDirty = () => { dirty = true; scheduleFrame(); };

  function scheduleFrame(): void {
    if (raf || !on) return;
    raf = requestAnimationFrame(frame);
  }

  function frame(): void {
    raf = 0;
    if (!on || !dirty) return;
    dirty = false;
    for (const { anchor, btn } of affordances) {
      if (!isInView(anchor)) { btn.style.display = "none"; continue; }
      const r = rectOf(anchor); // measured at time of need — never cached
      btn.style.display = "";
      btn.style.left = `${Math.round(r.left + r.width / 2)}px`;
      // Sit just inside the top edge of the section, clamped to the viewport so a
      // section taller than the screen still shows its bubble.
      const top = Math.min(Math.max(r.top + 28, 44), window.innerHeight - 28);
      btn.style.top = `${Math.round(top)}px`;
    }
  }

  // --- affordance lifecycle -------------------------------------------------

  function buildAffordances(): void {
    const anchors = discoverAnchors();
    affordances = anchors.map((anchor) => {
      const btn = document.createElement("button");
      btn.className = "vitrin-aff";
      btn.type = "button";
      // No per-section pin count here: a raw number reads like a score and mildly
      // anchors the next critic. Just an invitation to leave feedback.
      btn.setAttribute("aria-label", `${anchor.label} bölümüne geri bildirim bırak`);
      btn.append(dot(), text("+"));
      btn.addEventListener("click", () => ctx.openSheet(anchor));
      ctx.root.append(btn);
      return { anchor, btn };
    });
  }

  function teardownAffordances(): void {
    for (const { btn } of affordances) btn.remove();
    affordances = [];
  }

  const dot = () => {
    const d = document.createElement("span");
    d.className = "vitrin-aff-dot";
    d.setAttribute("aria-hidden", "true");
    return d;
  };
  const text = (s: string) => document.createTextNode(s);

  // --- on/off ---------------------------------------------------------------

  function setOn(next: boolean): void {
    if (next === on) return;
    on = next;
    toggle.setAttribute("aria-pressed", String(on));
    toggle.textContent = on ? "Bitir" : "Eleştir";
    overlay.setAttribute("data-on", on ? "1" : "0");

    if (on) {
      buildAffordances();
      window.addEventListener("scroll", markDirty, { passive: true });
      window.addEventListener("resize", markDirty, { passive: true });
      markDirty(); // position once, then idle until something moves
    } else {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      window.removeEventListener("scroll", markDirty);
      window.removeEventListener("resize", markDirty);
      teardownAffordances();
      closeSheet();
    }
    ctx.onToggle?.(on);
  }

  toggle.addEventListener("click", () => setOn(!on));

  // --- one-time ?review=1 explainer -----------------------------------------

  function maybeExplain(): void {
    let seen = false;
    try { seen = localStorage.getItem(EXPLAIN_KEY) === "1"; } catch { /* storage blocked */ }
    if (seen) return;

    const box = document.createElement("div");
    box.className = "vitrin-explain";
    box.setAttribute("role", "status");
    box.textContent = "İnceleme modu açık. Bir bölümün balonuna dokunup geri bildirim bırakabilirsin.";
    ctx.root.append(box);
    const dismiss = () => {
      box.remove();
      try { localStorage.setItem(EXPLAIN_KEY, "1"); } catch { /* non-fatal */ }
    };
    box.addEventListener("click", dismiss);
    setTimeout(dismiss, 6000);
  }

  /** Mounts the toggle and overlay. Call once after the root is in the DOM. */
  function mount(): void {
    ctx.root.append(overlay, toggle);
    if (ctx.review) {
      setOn(true);
      maybeExplain();
    }
  }

  return { mount };
}
