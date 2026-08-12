/**
 * Section discovery and positioning.
 *
 * A pin is anchored to a *section id*, never to a pixel coordinate (D3 / D-A4).
 * Pixel anchors are the classic failure mode of annotation tools: they break on
 * resize, on mobile, and on any content edit. A section id survives all three
 * because it is a promise the host author made, not a measurement we took.
 *
 * The host opts a region in by marking it:
 *
 *   <section data-vitrin-section="hero"> … </section>
 *
 * Positions are read with getBoundingClientRect() *at the moment they are used*
 * and never cached — see `rectOf`. The portfolio's `#systems` track moves with
 * translate3d, so a cached offset there would point at empty space one frame
 * later (host-safe-widget §4).
 */

export interface Anchor {
  /** Stable id from data-vitrin-section — this is what a pin stores. */
  readonly id: string;
  /** Human label for the sheet header. Heading text if we can find it, else the
   *  id. Sent as `sectionLabel` so a later rename doesn't orphan the pin. */
  readonly label: string;
  /** The live element. Positions are derived from it on demand, never stored. */
  readonly el: HTMLElement;
}

const SELECTOR = "[data-vitrin-section]";

/** Headings we treat as a section's title, best-first. */
const HEADING_SELECTOR = "h1, h2, h3, [role='heading']";

/**
 * Derives a readable label for a section without dragging the whole DOM subtree
 * into it. Priority: explicit data-vitrin-label → aria-label → first heading's
 * text → the id itself. Text is trimmed and clamped so a stray long heading
 * can't bloat the sheet.
 */
function labelFor(el: HTMLElement, id: string): string {
  const explicit = el.getAttribute("data-vitrin-label") ?? el.getAttribute("aria-label");
  if (explicit && explicit.trim()) return clamp(explicit.trim());

  const heading = el.querySelector<HTMLElement>(HEADING_SELECTOR);
  const text = heading?.textContent?.trim();
  if (text) return clamp(text);

  return id;
}

const MAX_LABEL = 60;
const clamp = (s: string): string => (s.length > MAX_LABEL ? s.slice(0, MAX_LABEL - 1) + "…" : s);

/**
 * Finds every opted-in section on the page, in document order. Silently skips
 * any element with a blank id — an empty data-vitrin-section is a host authoring
 * mistake, not a reason to break. Duplicate ids keep the first occurrence, since
 * the id is meant to be unique and a pin can only point at one place.
 */
export function discoverAnchors(root: ParentNode = document): readonly Anchor[] {
  const seen = new Set<string>();
  const out: Anchor[] = [];

  for (const el of root.querySelectorAll<HTMLElement>(SELECTOR)) {
    const id = el.getAttribute("data-vitrin-section")?.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, label: labelFor(el, id), el });
  }
  return out;
}

/**
 * Current viewport-relative rectangle of an anchor. Call this in the same frame
 * you position something against it — never keep the result across a scroll,
 * resize, or animation frame (host-safe-widget §4).
 */
export function rectOf(a: Anchor): DOMRect {
  return a.el.getBoundingClientRect();
}

/** True when any part of the anchor is within the current viewport. */
export function isInView(a: Anchor): boolean {
  const r = rectOf(a);
  const h = window.innerHeight || document.documentElement.clientHeight;
  return r.bottom > 0 && r.top < h;
}
