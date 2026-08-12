---
name: prelaunch-check
description: The gate Vitrin must pass before the owner posts on LinkedIn. Use when the user says they are ready to launch, ship, demo, go live, or post — and whenever asked whether the project is ready. Also use to distinguish the repeatable build-in-public post from the one-shot launch post.
---

# Pre-launch gate

The LinkedIn launch post **cannot be repeated**. It is the single best
distribution moment this project gets. If the widget is broken, invisible, or
confusing that day, the moment is spent and does not come back.

So: "ship fast, fix later" is the wrong strategy here, and saying "looks ready"
without running this list is a failure of the job.

## First — which post is this?

| | Build-in-public post | Launch post |
|---|---|---|
| Content | "I'm building this" + mockups | "It's live, come critique me" |
| Repeatable | Yes, as often as he likes | **No — one shot** |
| Gate | None. Available today. | Everything below |
| Purpose | Recruit the 5–6 private testers who seed the changelog | The actual distribution moment |

If the user is impatient, point at the build-in-public post. It costs nothing,
burns nothing, and is on the critical path anyway.

## The gate

Nothing below is optional. Report pass/fail per line with what was actually
observed — not what should happen.

### Flow
- [ ] Pin saved from a **real phone**, not a desktop responsive emulator
- [ ] Reason sheet is one tap; no captcha, no field, no delay in Layer 1
- [ ] Layer 2 (free text) submits, and skipping it also works
- [ ] Duplicate tap shows the "already pinned" state and fires no request
- [ ] Counts on the page update after a pin

### Devices — the WebView is the real target
- [ ] iOS Safari
- [ ] Android Chrome
- [ ] **LinkedIn in-app WebView** — where most launch traffic actually lands
- [ ] Portrait and landscape
- [ ] Tap targets ≥ 44×44 px with critique mode on

### `#systems` — highest-risk area
The host portfolio's systems section scrolls horizontally via `translate3d` on a
sticky track. It is the most likely thing to break.
- [ ] Pin affordances track the panels while scrolling, desktop
- [ ] Section behaves on mobile, where the horizontal mode is disabled
- [ ] Panel-level anchors resolve (`systems/orkestra`, `systems/agora`), or the
      whole-section fallback engages cleanly

### Leak test — non-negotiable
- [ ] No `new` or `dismissed` pin content appears in any public API response
- [ ] No `visitor_id`, `ip_hash`, or user agent in any public payload
- [ ] `/api/config` returns counts only
- [ ] Raw IP appears nowhere in the database or the logs

### Content — an empty wall is worse than no wall
- [ ] Changelog has **3–5 published entries**, seeded by private testers via
      `?review=1`
- [ ] At least one published critique is genuinely unflattering. A wall that
      looks curated-to-flatter destroys credibility, which is the only
      differentiator the product has.
- [ ] Each entry has a written response; at least one has a commit link
- [ ] Counter reads correctly

### Host site
- [ ] Portfolio changed by exactly one `<script>` line (plus the changelog section)
- [ ] Widget absent = portfolio still perfect. Test by blocking `v1.js`.
- [ ] No console errors on the host page
- [ ] No layout shift when the widget mounts

## If anything fails

Say so plainly and do not soften it. The correct response to a failed line is to
fix it, not to note it as a caveat and post anyway. The whole point of writing
this gate in advance was to stop launch-day optimism from overriding it.
