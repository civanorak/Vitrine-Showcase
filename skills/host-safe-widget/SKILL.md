---
name: host-safe-widget
description: Rules for writing Vitrin's embeddable widget so it cannot damage the site it is installed on. Use for any work under widget/ — DOM injection, styling, event listeners, section anchoring, error handling, or the bootstrap contract. Also use when reviewing widget code or debugging behaviour that only appears on the live host site.
---

# Host-safe widget rules

Vitrin runs inside **someone else's page**. That page has its own CSS, its own
scripts, its own layout, and an owner who will remove the script tag the moment
it causes a problem. Everything below follows from that.

The install contract is exactly one line, and it must stay that way:

```html
<script defer src="https://<vitrin>.vercel.app/v1.js" data-vitrin-site="civanorak"></script>
```

If a feature ever requires a second line, a config file, or a change inside the
host's own code, the feature is wrong (`docs/DECISIONS.md` D-A1).

## 1 · Never throw

A thrown error in the widget can break the host page's own scripts. Wrap each
entry point — bootstrap, event handlers, network callbacks — so failure means
*the widget is silently absent* and the host page is untouched.

```ts
const safe = <T extends unknown[]>(fn: (...a: T) => void) =>
  (...a: T) => { try { fn(...a); } catch (e) { if (DEBUG) console.warn("[vitrin]", e); } };
```

Never `alert`, never block, never retry in a loop. A failed pin is acceptable; a
broken host page is not.

## 2 · One root, one namespace, no globals

- All injected DOM lives under a single `#vitrin-root` appended to `<body>`.
- Every class is prefixed `.vitrin-`. Never style a bare tag, never touch a host
  element's `class`, `style`, or attributes.
- The only global is `window.__vitrin` (debug handle). Nothing else.
- Never modify `document.body.style` — including `overflow`. Dimming the page
  uses an overlay element, not a change to the host's own styles.

## 3 · Styles: injected string, custom properties, fallbacks

One `<style>` tag, one template string. Every colour and size reads a custom
property **with a fallback**, so the host can theme the widget and nothing breaks
if they don't:

```css
.vitrin-pin { color: var(--vitrin-accent, #c73e2e); }
```

Set `all: initial` on the root container rather than fighting inherited host
styles rule by rule.

## 4 · Anchoring: sections, measured at time of need

- Sections are discovered by `[data-vitrin-section]`. Never derive an anchor from
  pixel coordinates — those break on resize, on mobile, and on any content edit
  (D-A4).
- Read positions with `getBoundingClientRect()` **when needed**. Never cache
  offsets.
- `#systems` on the host portfolio moves via `translate3d` on a sticky track.
  Any position read there must happen in the same frame it is used. If panel
  detection is unreliable on a device, fall back to treating the whole section as
  one anchor — a coarse pin beats a wrong pin.

## 5 · Do not cost the host anything

- `defer`; no work before `DOMContentLoaded`.
- No layout shift. The widget must not change host geometry when it mounts —
  position affordances with `position: fixed`/`absolute`, never by inserting
  elements into the host's flow.
- Scroll and touch listeners are `{ passive: true }`.
- `IntersectionObserver`/`ResizeObserver` over scroll polling. Disconnect them
  when critique mode turns off.
- Honour `prefers-reduced-motion` — the host portfolio already does; match it.

## 6 · Layer 1 stays sacred

The reason sheet is **one tap**. No captcha, no fields, no waiting, no network
round trip before the UI confirms (optimistic update; the insert happens in the
background and may cold-start).

All friction — honeypot, Turnstile, tighter rate limits — belongs to Layer 2, the
optional free-text step (D6/D-I2). Never move any of it earlier.

## 7 · Visitors see counts, never contents

Aggregate counts are the only pin data rendered to a visitor. Contents are not
merely hidden with CSS — **they must never enter the response** from
`/api/config`. If pin text is reachable in the browser at all, D5 is broken and
the product's premise with it.

## 8 · Accessibility is not optional

Toggle and sheet are keyboard-operable, focus is trapped inside the open sheet
and restored on close, `Esc` closes it. Reason buttons are real `<button>`
elements with accessible names. Tap targets ≥ 44×44 px — most traffic arrives via
the LinkedIn in-app WebView on phones.
