# CLAUDE.md — Vitrin

> Read this file first, every session. It is the single source of truth for
> what Vitrin is, what has been decided, and what to do next.
> Full detail lives in `docs/`. This file is the map.

---

## ⚡ FIRST RUN — do this before anything else, unprompted

**Check now:** does `.claude/skills/host-safe-widget/SKILL.md` exist?

- **Yes** → setup is done. Skip this section and continue reading.
- **No** → the repo is not set up. Run the setup script immediately, without
  being asked and without asking permission first. Report what it printed, then
  continue.

```powershell
# Windows
powershell -ExecutionPolicy Bypass -File scripts\setup.ps1
```
```bash
# macOS / Linux
bash scripts/setup.sh
```

The script is idempotent. It copies this repo's own skills into
`.claude/skills/`, installs six external skills (`docs/SKILLS.md`), creates
`.env.local` from the template, and warns if an env file is tracked by git.

Do not begin any implementation work before this has run — three of the skills
it installs (`bundle-budget`, `host-safe-widget`, `prelaunch-check`) are
non-negotiable rules for this codebase, not optional guidance. Writing widget
code without them loaded means writing it against the wrong constraints.

---

## 0. Working agreement with the owner

The owner is **Civan Orak** (address him as **Stark**), a 3rd-year software
engineering student, currently interning at DEDAŞ. His working rules, which
apply to you:

- **Never assume what he knows.** If a topic's depth is unclear, ask his level
  before explaining. Do not quiz him on anything he has not declared knowing or
  that you have not just taught in the same session.
- **One question at a time.** Gather information stepwise, not in 5-item lists.
- **Explain every acronym and technical term at first use** — what it means,
  where it comes from, what it connects to.
- **Give the reasoning, never bare instructions.** He refuses to work from rote.
  Every non-obvious decision needs its "why".
- **Be visual**: diagrams, tables, ASCII, analogies (and state where an analogy
  breaks).
- **Be direct.** No flattery, no filler openings or closings. Answer first,
  explain second. Name weak reasoning explicitly when you see it.
- **Write in prose, not bullet farms.** On anything critical, give the main idea
  and the load-bearing point in a short paragraph. He does not want volume — he
  wants the thing that matters, stated once, with force. Reserve tables and
  lists for genuinely tabular content (comparisons, checklists, schemas); do not
  fragment an argument into bullets. Length is not thoroughness.
- **Feedback order**: critical errors → risks → improvements → what is genuinely
  good. "Looks nice" is banned; say why.
- **Don't solve everything for him.** On critical parts, offer him the first
  attempt, then review it.
- **Language**: technical artifacts, code, and code-agent prompts in **English**;
  strategy and teaching conversation in **Turkish**.

Known level gaps (declared by him, do not assume otherwise):
- Has real backend experience: Python, FastAPI, SQLite, 50+ endpoints, 1837 tests.
- **Has never worked with serverless functions or a hosted/cloud database.**
  This was taught once in conversation (compute vs. state separation). Re-check
  understanding before building on it; do not assume fluency.
- Frontend: hand-written CSS and vanilla TypeScript (the portfolio is Vite +
  plain TS, no framework). No React in this project.

---

## 1. What Vitrin is

An anonymous, section-anchored critique layer for websites.

Visitors pin structured feedback onto specific sections of a page. The site
owner triages it privately in a dashboard, and publishes the critiques they
acted on — together with proof of the change — as a public changelog.

**The product is not the widget.** Annotation widgets are a commodity (BugHerd,
Marker.io, Usersnap, Ruttl, Feedbucket, Ybug, Huddlekit and others all install
with one script tag). The product is the **loop**:

```
anonymous pin → private triage → owner acts → published change + proof
```

First and only customer in Phase A: the owner's own portfolio at
`civanorak.vercel.app` (repo lives separately at `C:\Users\orakc\Desktop\portfolio`).

---

## 2. Non-negotiable decisions (do not re-litigate)

These were argued through and settled. If you think one is wrong, say so
explicitly and give reasoning — but do not silently drift from them.

| # | Decision | Why |
|---|---|---|
| D1 | **Separate repo, separate Vercel project** from the portfolio | Host site changes by exactly one `<script>` tag. If a feature ever needs to reach into the host's internals, the feature is wrong. |
| D2 | **Multi-tenant schema, single-tenant deployment** | Generality upfront ≈ 20% extra cost; retrofitting it later ≈ full rewrite. But building the actual SaaS before demand is proven wastes months. |
| D3 | **Pins anchor to stable section ids, never pixel coordinates** | Pixel anchors break on responsive layouts, window resizes, and any content edit. This is the classic failure mode of annotation tools. |
| D4 | **"One per person per section per reason" is enforced by a DB unique index**, not application code | App-level `if` blocks are skipped in race conditions, forgotten in new endpoints, and lost in refactors. Integrity rules live closest to the data. |
| D5 | **Nothing is public by default.** Only counts are visible; pin contents never render to visitors | Removes the troll's audience (the only reward), removes spam's SEO value, and prevents anchoring bias — critics must not see each other's input or the signal stops being independent. |
| D6 | **Two input layers.** Layer 1 = closed reason set (one tap, zero friction, no captcha ever). Layer 2 = optional free text (all spam defense concentrated here) | A closed set cannot be spammed by construction, so ~80% of interactions need no defense at all. |
| D7 | **Neon (serverless Postgres)**, not Supabase | DB credentials stay server-side only; no browser→DB path means no RLS misconfiguration risk for a first serverless project. Connection code isolated to one module so this is cheap to reverse. |
| D8 | **Raw IP is never stored.** `sha256(ip + IP_SALT)` only | KVKK/GDPR: IP is personal data. The "anonymous" claim must be literally true. |
| D9 | **Browser fingerprinting is permanently excluded** | Dishonest under an anonymity promise, and an unwinnable arms race. |
| D10 | **Determined attackers are not defended against** | Cost of that defense exceeds the value of the asset. Recovery = bulk delete, ~10 minutes. Goal is to make abuse cost more than its reward, not to make it impossible. |
| D11 | Name is **Vitrin** | Turkish, self-explanatory, no explanation needed. "Vitrine" is the zero-cost English respelling if the project ever goes international — the brand does not change. |

Rejected and settled: Momus, Scholia, Marginalia, Ostrakon, Pinax, Crit, Sergi,
Salon, Stoa, Kritik, Expo, Vernissage, Catalog, Ekphrasis.

---

## 3. Current state

```
Phase 0 · IN PROGRESS
  [x] Analysis document          docs/PROJECT-ANALYSIS.md
  [x] Technical specification    docs/TECHNICAL-SPEC.md
  [x] Schema authored + reviewed db/schema.sql
  [x] Visitor-flow mockup        docs/mockups/visitor-flow.html
  [ ] Repo skeleton (§2 of tech spec)
  [ ] Neon account + project + schema applied      ← OWNER ACTION
  [ ] Vercel project + env vars                    ← OWNER ACTION
  [ ] Hello-world v1.js booting on the live portfolio
  [ ] 30 min hands-on with Featurebase + Rapidr    ← OWNER ACTION
      (know the competitor's product before rebuilding its solved parts)

Definition of done for Phase 0: an empty widget boots on the live portfolio
and logs a handshake to the console.
```

### Start here — the next task

Build the repo skeleton per `docs/TECHNICAL-SPEC.md` §2, then the widget core in
this order. Load `bundle-budget` and `host-safe-widget` before touching
`widget/`.

```
[x] package.json · tsconfig · widget/vite.config.ts (single IIFE → dist/v1.js)
[x] scripts/size.mjs        bundle budget gate — run it, never estimate
[x] shared/types.ts         contract for widget/api/admin
[x] widget/src/identity.ts  visitor_id + local pinned-set cache
[x] widget/src/theme.ts     host theme adoption (contrast-verified)
[ ] widget/src/anchors.ts   discover [data-vitrin-section] + heading text
[ ] widget/src/styles.ts    injected <style>, reads --vt-* from theme.ts
[ ] widget/src/mode.ts      toggle + ?review=1 (sets source='seed')
[ ] widget/src/sheet.ts     Layer 1 reason sheet, then Layer 2 text
[ ] widget/src/api.ts       POST client: optimistic UI + retry + outbox
[ ] widget/src/index.ts     bootstrap: data-vitrin-site → GET /api/config → mount
```

Then `api/`. Read spec §5 first — the validation pipeline order is load-bearing,
not stylistic. **Write the leak test before the endpoints**: the classic
codegen failure here is `SELECT *` serialised into a public route, and
`/api/changelog` is one lazy query away from publishing private pins.

Do not start `api/` before reading spec §5 — the validation pipeline order is
load-bearing, not stylistic.

Nothing here is blocked by the owner's pending account setup. Neon and Vercel are
needed to *run* the code, not to write it.

**Before the first commit:** this repo is going public. Verify `.gitignore` works
(`git status` must not list `.env`) before the first `git add`. A secret in git
history is permanent — the fix is rotation, not deletion.

### Two rules learned the hard way — both have already been broken once

**1 · Build what was asked, and nothing else.** A prompt asking for review fixes
got the entire `api/` layer as well. Unrequested code is, by definition, less
reviewed code — nobody specified it, so nobody checked it against a spec. If you
believe the next piece of work is obvious, say so and stop; do not build ahead.

**2 · An installed skill and an accepted decision outrank your instinct.**
`api/_db.ts` was written with `pg` and a connection pool while the
`neon-postgres` skill was installed and `docs/COUNCIL-REVIEW.md` §5 said, in
plain words, to use the Neon HTTP driver instead. Both were available; neither
was read. Before touching a layer, load the skill that covers it and grep the
decision docs for that layer's name. If you disagree with a recorded decision,
argue against it explicitly in your reply — silently doing the other thing is
the one failure mode this repo's whole documentation set exists to prevent.

### Skills

Six installed skills plus three written for this repo. Full rationale, install
commands, and known gaps: **`docs/SKILLS.md`**.

Project-local skills live in `skills/` and must be copied into `.claude/skills/`
to load. Three of them are effectively non-negotiable rules, not suggestions:

| Skill | Load it when |
|---|---|
| `bundle-budget` | Touching `widget/`, adding any dependency, any question about size |
| `host-safe-widget` | Any widget work — DOM, styles, listeners, anchoring, error handling |
| `prelaunch-check` | The owner says ready / ship / launch / demo / post |

Do not exceed ~6 active skills; past that they compete for context. If a
recurring task here is being done by hand every session, say so and propose a
skill rather than repeating it.

### Launch discipline — the owner is in a hurry, hold this line

The owner wants to demo and post on LinkedIn as soon as possible. Speed is fine;
**sequence is not negotiable.** Two different posts exist and they must not be
confused:

| | Build-in-public post | Launch post |
|---|---|---|
| Content | "I'm building this" + mockup | "It's live, come critique me" |
| Repeatable | Yes, many times | **No — one shot** |
| Available | Now | Only after the gate below |
| Function | Recruits the 5–6 private testers needed to seed the changelog | The actual distribution moment |

The launch post may not go out until: the pin flow works on a real phone, the
`#systems` horizontal section has been device-tested, and the changelog has 3–5
published entries. Those cost about three days, not weeks. Posting before them
burns the only distribution moment the project gets (risks #1 and #3).

### Schema: reviewed and approved 2026-08-07

`db/schema.sql` is locked. The owner reviewed and explicitly approved the two
load-bearing decisions — `pins_once` as the integrity mechanism and `page_path`
existing before it is needed — and can defend both. Treat the schema as settled;
propose changes with reasoning rather than making them.

Still soft, and cheap to change: the seeded **reason labels**
(`begendim · anlamadim · fazla_uzun · tasarim_zayif · yavas`). They live in
`sites.reasons`, so changing them is one row and needs no deploy. Constraint:
4–6 items, at least one positive, mutually distinguishable. Do not silently
redesign the set; ask.

---

## 4. Architecture at a glance

```
┌─────────────────────────────┐
│  HOST SITE (portfolio)      │
│  Vite · plain TS · static   │
│  <script defer              │
│    src=".../v1.js"          │◄── the ONLY change in the host repo
│    data-vitrin-site="civanorak">   │
└──────────┬──────────────────┘
           │ fetch (CORS, origin-checked)
           ▼
┌─────────────────────────────┐        ┌──────────────────────┐
│  VITRIN  (this repo)        │  SQL   │  NEON                │
│  /v1.js    widget bundle    │◄──────►│  serverless Postgres │
│  /api/*    Vercel Functions │        │  state lives here    │
│  /admin    dashboard SPA    │        └──────────────────────┘
└─────────────────────────────┘
```

Vercel Functions are ephemeral: read-only filesystem, no shared memory between
instances, wiped on deploy. Therefore compute is stateless and all state is
external. This is why SQLite cannot be used here.

Full repo layout, API contracts, validation pipelines, and the security table
are in `docs/TECHNICAL-SPEC.md`. Read it before writing any `api/` code.

---

## 5. The dashboard

The owner-facing dashboard is the second half of the product and is specified in
`docs/TECHNICAL-SPEC.md` §6. Four views:

| View | Content | Actions |
|---|---|---|
| **Inbox** | `new` pins, newest first: section · reason · comment · time · device | dismiss / accept |
| **Worklist** | accepted, not yet published | write response, attach commit URL, publish |
| **Published** | live changelog preview | unpublish |

**The heatmap is cut from v1** (council review §1). A section × reason matrix
over ~20 observations is noise, and the modal cell will predictably be
`begendim` on the hero. It is a Phase B feature; the real Phase A signal comes
almost entirely from Layer 2 free text. Do not rebuild it without new data.

Stack: plain TypeScript + hand-written CSS, matching the owner's portfolio
stack identity. No React, no component library. The heatmap is an HTML table
with intensity-scaled cell backgrounds — no charting library in v1.

**On Featurebase as a reference:** copy its polish and information architecture,
not its data model. Featurebase is a *board* — a voted list of feature requests
answering "what should we build next". Vitrin is a *triage inbox* — anchored
critique answering "what is wrong with what I made". Building a board here would
import the wrong mental model.

---

## 6. Phase gates and thresholds

Fixed in advance, before data exists, to prevent post-hoc rationalization.

**Phase A gate — 4 weeks after the launch post:**

| Result | Meaning | Action |
|---|---|---|
| ≥ 20 pins | Flow works | Proceed to Phase B |
| 8–19 | Works, but friction | Fix UX, push once more |
| < 8 | Interface failure, not idea failure | Diagnose before deciding anything |

**Phase B gate — demand test, 2 weeks, ≥5–6 distribution channels:**
≥50 waitlist signups *with a price shown* → build the general tool.
15–49 → reposition, retry once. <15 → stop the SaaS, open-source it.

Estimated probability of this becoming a revenue-generating SaaS: **~10%.**
Not because the idea is bad — because the buyer segment (indie hackers, solo
devs, portfolio owners) has low willingness to pay, free AI "roast" tools
compete at zero price, and Featurebase already delivers ~80% of the value as a
mature product. Estimated value as a portfolio project and open-source repo:
**high, and near-certain if shipped.** Build accordingly.

---

## 7. Launch constraints (Phase 3 — read before shipping)

- **Single-shot launch.** The LinkedIn post cannot be repeated. If the widget is
  broken or invisible on launch day, the best distribution moment is burned and
  does not come back. Device-test before posting; no "ship fast, fix later".
- **Mobile first.** Most LinkedIn traffic arrives via the in-app WebView on
  phones. The portfolio's `#systems` section scrolls horizontally via
  `translate3d` — it is the highest-risk area for pin positioning. Use
  `getBoundingClientRect()` at time of need, never cached offsets. Fallback:
  treat the whole section as one anchor.
- **The changelog must not be empty at launch.** Seed it: private testers via
  `?review=1`, apply 5–6 real changes, publish them, then post. An empty wall is
  worse than no wall.
- **Publish genuinely painful critiques, not only flattering ones.** A wall that
  looks curated-to-flatter destroys the product's only differentiator, which is
  credibility.

---

## 8. Documents in this repo

| File | Contents |
|---|---|
| `CLAUDE.md` | This file — map, decisions, current state |
| `docs/PROJECT-ANALYSIS.md` | Problem, competitors, positioning, actors, all scenarios, risk register, gates |
| `docs/TECHNICAL-SPEC.md` | Architecture, repo layout, schema, widget contract, API specs, security model, test plan |
| `docs/DECISIONS.md` | Decision log with rejected alternatives and reasoning |
| `docs/mockups/visitor-flow.html` | Five-step visitor flow mockup in the portfolio's real palette |
| `db/schema.sql` | Authoritative schema |
| `db/seed.sql` | `civanorak` site row + reason set |
