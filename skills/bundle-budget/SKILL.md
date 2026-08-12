---
name: bundle-budget
description: Enforce Vitrin's widget size budget. Use whenever adding a dependency, importing a module, or finishing any change under widget/ — and always before proposing a commit that touches widget code. Also use when the user asks about bundle size, gzip size, or whether a library is "worth it".
---

# Widget bundle budget

**Hard limit: `dist/v1.js` ≤ 15 KB gzipped. Zero runtime dependencies.**

This is not a style preference. The widget loads on someone else's site, on a
phone, over mobile data, before the visitor has decided they care. Every kilobyte
is borrowed from the host site's performance, and the host owner did not agree to
pay it.

## Measure, never estimate

```bash
npm run build
gzip -c dist/v1.js | wc -c        # this number is the budget
```

Report the real number. "Should be fine" is not a measurement. If the check has
not been run since the last change under `widget/`, run it before saying anything
about size.

## Thresholds

| gzipped | verdict |
|---|---|
| ≤ 12 KB | healthy — headroom for Phase B element-level anchoring |
| 12–15 KB | at limit — a new feature must now remove something |
| > 15 KB | **broken.** Do not commit. Cut; do not negotiate. |

## Rejected by default — do not import these

| Want | Instead |
|---|---|
| `html2canvas` / screenshot libs (40 KB+) | Nothing. Screenshots were rejected outright — `docs/DECISIONS.md` D-D3 |
| A CSS-in-JS library | A plain template string injected into one `<style>` tag |
| `uuid` | `crypto.randomUUID()` with a five-line manual fallback |
| A date library | Send raw timestamps; format in the dashboard, which has no budget |
| A DOM/query helper | `querySelector`, `closest`, `matches` |
| A fetch wrapper | `fetch` |
| A polyfill bundle | Nothing. Target is last-2-evergreen + iOS Safari ≥ 16 (spec §9) |

If a dependency genuinely seems unavoidable, state its gzipped cost **and what
you propose to delete to pay for it**. A dependency added without naming its
price is a budget violation regardless of the final number.

## Where the bytes usually go

1. **Injected CSS** — the largest chunk after logic. Keep selectors flat, reuse
   custom properties, never restate a value.
2. **Emoji and label strings** — these arrive from `/api/config` at runtime and
   must never be hardcoded. Per-site reason sets are configurable by design (D6).
3. **Defensive wrappers** — the widget must never throw on a host page, but wrap
   once at the boundary, not around every call.

## The dashboard is not the widget

`admin/` has no size budget — it is a private page for one authenticated user.
Do not apply these rules there, and do not let dashboard convenience code leak
into `widget/`.
