# VITRIN — Technical Specification

**Version:** 1.0 · 2026-08-06
**Owner:** Civan Orak
**Status:** Approved for Phase 0 — single source of truth for implementation
**Companion documents:** `PROJECT-ANALYSIS.md`, `DECISIONS.md`

---

## 1. Architecture overview

```
┌─────────────────────────────┐
│  HOST SITE (portfolio)      │
│  static · Vite · plain TS   │
│                             │
│  <script defer              │
│    src=".../v1.js"          │◄─── the ONLY change in the host repo
│    data-vitrin-site="civanorak">   │
└──────────┬──────────────────┘
           │ fetch (CORS, origin-checked)
           ▼
┌─────────────────────────────┐        ┌──────────────────────┐
│  VITRIN (this repo,         │  SQL   │  NEON                │
│  separate Vercel project)   │◄──────►│  serverless Postgres │
│                             │        │  (state lives here,  │
│  /v1.js      widget bundle  │        │   survives deploys)  │
│  /api/*      functions      │        └──────────────────────┘
│  /admin      dashboard      │
└─────────────────────────────┘
```

**Why this shape:**
- Vercel Functions are ephemeral — read-only filesystem, no shared memory
  between instances, wiped on deploy. All state therefore lives in an external
  Postgres. Compute is stateless; state is external. (This is why SQLite, which
  is fine on a long-running server, cannot be used here.)
- Neon over Supabase: credentials exist only server-side, so there is no
  browser→DB path and no RLS misconfiguration risk.
- Separate repo and deployment: Vitrin installs on the portfolio exactly as a
  stranger would install it. If a feature ever requires reaching into the host
  site's internals, that feature is wrong.

## 2. Repository layout

```
vitrin/
├── CLAUDE.md               # read first, every session
├── widget/
│   ├── src/
│   │   ├── index.ts        # bootstrap: read data-vitrin-site, fetch config, mount
│   │   ├── mode.ts         # critique-mode toggle + ?review=1 handling
│   │   ├── anchors.ts      # section discovery
│   │   ├── sheet.ts        # reason sheet (Layer 1) + text form (Layer 2)
│   │   ├── api.ts          # POST client, optimistic UI
│   │   ├── identity.ts     # localStorage visitor_id
│   │   └── styles.ts       # injected <style>, all CSS-variable driven
│   └── vite.config.ts      # builds a single IIFE → dist/v1.js
├── api/
│   ├── config.ts           # GET  site config (sections, reasons, counts)
│   ├── pin.ts              # POST create pin
│   ├── comment.ts          # POST attach comment to own recent pin
│   ├── changelog.ts        # GET  published entries + counters
│   └── admin/
│       ├── login.ts        # POST password → signed session cookie
│       ├── pins.ts         # GET  list (filter by status/section)
│       └── update.ts       # POST status transition + response fields
├── admin/                  # dashboard SPA — plain TS + hand-written CSS
├── db/
│   ├── schema.sql          # authoritative schema
│   └── seed.sql            # civanorak site row
├── shared/
│   └── types.ts            # Pin, Site, Reason — shared widget/api/admin
└── docs/
```

## 3. Data model

Authoritative source: `db/schema.sql`. Summary:

- **`sites`** — `id`, `name`, `origins[]` (CORS allowlist), `reasons` (jsonb,
  per-site label set), `created_at`.
- **`pins`** — location (`site_id`, `page_path`, `section`), content (`reason`,
  `comment`), anonymous identity (`visitor_id`, `ip_hash`, `user_agent`,
  `viewport_w`), owner side (`status`, `response`, `commit_url`), timestamps.

Indexes: `pins_once` (unique — the integrity rule), `pins_admin`,
`pins_published`, `pins_ratelimit`.

**Status machine:**

```
            ┌────────────┐
   insert──►│    new     │◄──────────────┐
            └─────┬──────┘               │ unpublish (mistake recovery):
        ┌─────────┴──────────┐           │ back to new, response PRESERVED,
        ▼                    ▼           │ resolved_at cleared → re-enters
  ┌───────────┐        ┌──────────┐      │ the worklist, editable
  │ dismissed │        │ published│      │
  │ (archive, │        │ (public  ├──────┘
  │  private) │        │changelog)│   requires: response non-empty
  └───────────┘        └──────────┘   optional: commit_url / sets resolved_at
```

Unpublish returns a pin to `new`, not `dismissed`: the written response is work
product, and dropping it to archive a published entry would be destructive. The
retained response lands the pin back in the worklist for re-editing.

Seed reason set (site-configurable; changing labels requires no deploy):
`begendim (👍) · anlamadim (🤔) · fazla_uzun (📉) · tasarim_zayif (🎨) · yavas (🐌)`
Constraint: 4–6 reasons, at least one positive, mutually distinguishable.

## 4. Widget specification

### 4.1 Bootstrap contract

```html
<script defer src="https://vitrin-<id>.vercel.app/v1.js"
        data-vitrin-site="civanorak"></script>
```

- Single IIFE bundle, no dependencies, target **< 15 KB gzipped**.
- Must never throw on any page. Every entry point wrapped; failure means the
  widget is silently absent and the host page is unaffected.
- All DOM injected under one container `#vitrin-root`; all styles namespaced
  `.vitrin-*`, driven by CSS custom properties with fallbacks so the host can
  override (`--vitrin-accent`, etc.).
- No globals except `window.__vitrin` (debug handle).

### 4.2 Section anchoring

- Sections are elements carrying `data-vitrin-section="<id>"`. For the
  portfolio: `hero, kimim, systems/intro, systems/orkestra, systems/agora,
  yetkinlikler, how, iletisim`.
- **Anchor by stable section id, never pixel coordinates.** Pixel anchors break
  on resize, on mobile, and on any content edit.
- Horizontal-scroll caveat (`#systems`): panels are moved with `translate3d`, so
  affordance positioning must use `getBoundingClientRect()` at time of need, not
  cached offsets. Fallback: treat the section as a single anchor.

### 4.3 Critique mode

- OFF by default. Toggle is small and fixed in a corner; it must not compete with
  the host design.
- `?review=1` → auto-ON plus a one-time two-line explainer (dismissal stored in
  localStorage).
- ON: subtle page dim, per-section pin affordance showing **aggregate count
  only**. Pin contents are never rendered to visitors — independent signal
  requires that critics cannot see each other's input.

### 4.4 Input flow

```
tap section
   ▼
LAYER 1 · reason sheet        friction budget: ONE tap
  closed set from config      no captcha, no fields, nothing else
   ▼ (optimistic; pin is already saved)
LAYER 2 · optional text       ≤ 280 chars
  honeypot field (hidden)     humans can't see it; bots fill it
  Turnstile (invisible tier)  only here, never on Layer 1
  "gönder" → POST /api/comment attaches text to the same pin
```

- Layer 2 updates the *same* pin's `comment` rather than creating a second row,
  which keeps Layer 1 latency minimal.
- Duplicate tap on an already-pinned (section, reason): UI shows a "zaten
  bıraktın" state and fires no request (localStorage cache), with the DB unique
  index as backstop.

### 4.5 Identity

```ts
// identity.ts
const KEY = "vitrin_vid";
export function visitorId(): string {
  let v = localStorage.getItem(KEY);
  if (!v) { v = crypto.randomUUID(); localStorage.setItem(KEY, v); }
  return v;
}
```

Good-enough identity, not real identity: covers ~90% of honest users and
accidental duplicates. Incognito bypass is accepted (see threat model).
Fingerprinting is permanently excluded.

## 5. API specification

All endpoints: JSON; CORS restricted per-site to `sites.origins`; errors as
`{ error: string }` with correct status codes. Runtime: **Node**, not Edge —
`crypto` and `pg` are simpler there.

### 5.1 `GET /api/config?site=civanorak`

Public. Widget boot data:

```json
{
  "site": "civanorak",
  "reasons": [{ "key": "begendim", "emoji": "👍", "label": "bunu beğendim" }],
  "counts": { "hero": 12, "systems/orkestra": 6 }
}
```

`counts` are aggregates only. Cache `s-maxage=300, stale-while-revalidate`.

### 5.2 `POST /api/pin`

```json
// request
{ "site": "civanorak", "page": "/", "section": "hero",
  "reason": "anlamadim", "visitor": "<uuid>", "viewport": 390,
  "hp": "" }
// 201
{ "id": 123 }
```

Validation pipeline — **order matters, cheapest checks first**:

```
1. Origin header ∈ sites.origins           → else 403
2. hp field empty                           → else 200 (silent drop;
                                               never teach the bot)
3. site exists; section/reason are valid    → else 400
4. rate limit: ip_hash ≤ 30 pins/hour       → else 429
   (loose on purpose — CGNAT means carriers
    and campuses share IPs)
5. INSERT … ON CONFLICT DO NOTHING (pins_once)
   conflict → 200 { id, duplicate: true }   (idempotent, not an error; `id` is
                                             the existing row's, so a returning
                                             visitor can still attach a comment)
```

### 5.3 `POST /api/comment`

Attaches `comment` to the visitor's own recent pin. Additional checks:
server-side Turnstile token verification, ≤280 chars, rate limit
`ip_hash ≤ 10 comments/hour`, and the pin must belong to `visitor` and be less
than 15 minutes old.

### 5.4 `GET /api/changelog?site=civanorak`

Public. Only `status='published'`:

```json
{
  "received": 63,
  "applied": 11,
  "entries": [{
    "section": "hero", "reason": "tasarim_zayif",
    "comment": "Başlık fontları gereksiz kalın…",
    "response": "Başlıkları 700'den 600'e çektim…",
    "commit_url": "https://github.com/…", "date": "2026-08-20"
  }]
}
```

No visitor identifiers of any kind in the payload. Cache 5 min.

### 5.5 Admin endpoints

- `POST /api/admin/login` — password checked against `ADMIN_PASSWORD_HASH`
  (scrypt, `node:crypto`, N=16384 r=8 p=1; compared with `timingSafeEqual`) →
  signed HttpOnly Secure SameSite=Strict cookie (HMAC-SHA256 with
  `SESSION_SECRET`), 7-day expiry. **Rate-limited: max 5 attempts/hour per
  `ip_hash`, 429 beyond, checked before the password so a lockout leaks no timing.**
  Attempts are counted in `admin_login_attempts` (same shape as the pins
  rate-limit). scrypt makes one guess costly; the rate limit is what makes many
  guesses hopeless (COUNCIL-REVIEW §6). Hash generated via
  `node scripts/hash-password.mjs`.
- `GET /api/admin/pins?status=new&section=hero&source=organic` — full rows for the
  dashboard, session-cookie required (signature verified every request). The
  projection is an explicit whitelist that **omits `ip_hash`** (D8); never
  `SELECT *`.
- `POST /api/admin/update` — `{ id, status, response?, commit_url? }`,
  session-cookie required. Guards: unknown `status` → 400; `status='published'`
  requires non-empty `response`. Sets `resolved_at` on dismiss/publish, clears it
  on return to `new`. **Unpublish is published→`new`** (not →dismissed): the
  `response` is preserved (`COALESCE`) so the pin returns to the worklist rather
  than being archived — discarding written work product would be destructive.

### 5.6 IP hashing

```ts
import { createHash } from "crypto";
const ipHash = createHash("sha256")
  .update(ip + process.env.IP_SALT)   // salt: server env only, never in repo
  .digest("hex");
```

Raw IP never reaches the database or the logs. Salt loss ⇒ rate-limit history
resets (harmless). Salt leak ⇒ re-identification becomes possible (critical) ⇒
rotate immediately. The approach is stated publicly on the site: honest, and a
hiring signal.

## 6. Admin dashboard

Single-page app at `/admin`. Plain TypeScript + hand-written CSS, matching the
owner's stack identity. No React, no component library.

| View | Content | Actions |
|---|---|---|
| **Inbox** | `new` pins, newest first: section badge · reason emoji · comment · relative time · viewport class (📱/🖥) | dismiss · accept |
| **Heatmap** | section × reason matrix with counts — the primary analytical output of the system | click through to filtered list |
| **Worklist** | accepted but unpublished | write response · attach commit URL · publish |
| **Published** | live changelog preview as visitors see it | unpublish |

Header counters throughout: `received / new / published`. The heatmap is an HTML
table with intensity-scaled cell backgrounds — no charting library in v1.

**Featurebase as a reference:** take its polish and information architecture,
not its data model. Featurebase is a *board* (voted feature requests answering
"what should we build"); Vitrin is a *triage inbox* (anchored critique answering
"what is wrong with what I made"). Building a board here imports the wrong
mental model.

## 7. Security model

| Layer | Mechanism | Defends against |
|---|---|---|
| DB | `pins_once` unique index | duplicates, race conditions, future code bugs |
| API | origin allowlist | third-party sites posting as `civanorak` |
| API | honeypot → silent 200 | dumb form bots |
| API | Turnstile, Layer 2 only | smarter bots, at zero cost to Layer 1 UX |
| API | salted-IP-hash rate limits (loose) | flooding, without KVKK exposure |
| Product | nothing public by default | trolling — removes the audience, i.e. the reward |
| Ops | bulk delete in dashboard | the accepted residual |

**Explicit non-goal:** stopping a determined attacker with a proxy pool. The cost
of that defense exceeds the value of the asset. Recovery path is a bulk delete,
about ten minutes.

### 7.1 Host trust model

A site owner embedding a third-party `<script>` grants it the whole page: DOM,
non-HttpOnly cookies, localStorage, form inputs. If our origin is compromised,
every embedding site is compromised. A cautious owner is informed, not paranoid,
and "trust us" is not an answer. What we offer instead:

**Versioned URL + Subresource Integrity.** The published snippet is:

```html
<script defer src="https://<vitrin>.vercel.app/v1.2.3.js"
        integrity="sha384-…" crossorigin="anonymous"
        data-vitrin-site="civanorak"></script>
```

If the served bytes ever change, the browser refuses to execute them. This is
what makes open source *verifiable* rather than merely visible — reading the
source on GitHub proves nothing about what the CDN serves. Consequence: no silent
auto-updates. Versions are pinned and upgrades are deliberate.

**CSP compatibility — hard requirements.** No `eval`, no `new Function`, no
inline event handlers, no `javascript:` URLs. The injected `<style>` must be
documented with a nonce/hash recipe so a site with a strict Content-Security-Policy
can adopt the widget without weakening it.

**Published egress list.** Vagueness breeds distrust; an exhaustive list ends it.

| Leaves the page | Never leaves the page |
|---|---|
| site id, page path, section id | cookies |
| reason key | form contents or any input value |
| visitor's own ≤280-char text | page text beyond section ids |
| viewport width | click/scroll tracking, analytics |
| — | fingerprint of any kind, raw IP |

**Third-party scripts.** Exactly one, and only conditionally: Cloudflare
Turnstile, lazy-loaded when the Layer 2 text box opens. Most visitors never open
it, so most page loads carry no third-party script other than `v1.js` itself.

**Self-hosting.** `v1.js` is a static file; owners may serve it from their own
domain, in which case there is no third-party script at all.

### 7.2 Deployment models and responsibility

| Model | Who runs it | Where data lives | Responsible |
|---|---|---|---|
| **A · Hosted** | us | our Neon | us — uptime, security, and *data-processor* obligations under KVKK/GDPR |
| **B · Self-hosted** | the owner | their Neon | them, entirely. Licence warranty disclaimer applies. |
| **C · Hybrid** (their widget, our API) | — | — | **not offered.** Split responsibility means nobody owns an incident. |

Note the inversion: self-hosting *removes* our liability, hosting *creates* it —
and Phase C's plan is to sell hosting. Worth knowing before building it. (Not
legal advice; a real deployment needs a lawyer.)

### 7.3 Fail-closed defaults — non-negotiable

A self-hoster who never reads the documentation must still end up with a safe
system. Security comes from defaults, not configuration. **If a setting is
missing, refuse — never permit.**

| Condition | Behaviour |
|---|---|
| `IP_SALT` unset | **Refuse to boot.** Never fall back to a built-in default — a shared salt across all installs makes every hash crackable at once. |
| `SESSION_SECRET` unset | Refuse to boot. |
| `ADMIN_PASSWORD_HASH` unset | Admin routes return 503. Never a default password. |
| `sites.origins` empty | Deny all origins. Empty must never mean "allow any". |
| `DATABASE_URL` without `sslmode=require` | Refuse to connect. |
| Rate limits | On by default; disabling requires an explicit env flag, and the flag is logged loudly at boot. |
| New pin | `status='new'`. Nothing is ever public without a deliberate publish action. |
| Turnstile secret unset | Layer 2 disabled (503) by default. The only way to accept unverified free text is the explicit `ALLOW_UNVERIFIED_COMMENTS=1` flag, which is logged loudly at boot — honeypot + rate limit still apply. Missing config alone never opens it. See DECISIONS D-I3a. |
| Debug logging | Off in production builds; never logs IP, salt, or comment bodies. |

The pattern is the same in every row: the restrictive branch is the default and
the permissive one requires an explicit, visible act.

## 8. Environment variables

| Var | Where | Purpose |
|---|---|---|
| `DATABASE_URL` | Vercel (Vitrin) | Neon connection string (pooled) |
| `IP_SALT` | Vercel (Vitrin) | IP hashing; never in repo |
| `ADMIN_PASSWORD_HASH` | Vercel (Vitrin) | scrypt hash of the dashboard password (`node scripts/hash-password.mjs`) |
| `SESSION_SECRET` | Vercel (Vitrin) | HMAC key for session cookies |
| `TURNSTILE_SECRET` | Vercel (Vitrin) | server-side token verification |

The host site needs **zero** configuration beyond the script tag.

## 9. Performance and compatibility budget

- Widget < 15 KB gzip, zero dependencies, no layout shift on the host page,
  `defer` load, no work before `DOMContentLoaded`.
- Layer 1 perceived latency ≈ 0 ms via optimistic UI; the server insert may cold
  start (~200–800 ms) invisibly in the background.
- Browsers: last two evergreen versions + iOS Safari ≥ 16. Manual UUID fallback
  where `crypto.randomUUID` is unavailable.
- Accessibility: toggle and sheet keyboard-operable; honour
  `prefers-reduced-motion` (the host site already follows this convention —
  match it).
- Mobile-first testing: the primary traffic source is the LinkedIn in-app WebView.

## 10. Testing plan

| Level | Tool | Coverage |
|---|---|---|
| Unit (api) | vitest | validation pipeline order, ip-hash, rate-limit math, status-machine guards |
| Integration | vitest + Neon branch DB | insert/conflict behaviour, comment window, changelog filtering |
| E2E | Playwright (owner already uses it) | full loop: pin → inbox → publish → changelog; duplicate tap; honeypot fill; `?review=1` |
| Device | manual, scripted checklist | iOS Safari, Android Chrome, LinkedIn in-app WebView; `#systems` specifically |
| Pre-launch | 5–6 private testers via `?review=1` | real-world flow + seed data for the changelog |

**Mandatory leak test:** assert that `new` and `dismissed` pins, and any visitor
identifier, never appear in any public API response.

## 11. Phase 0 checklist

```
[x] Analysis, spec, decision log, schema, mockup
[ ] Repo skeleton per §2
[ ] Neon account + project + apply schema.sql + seed.sql   ← owner
[ ] Vercel project linked, env vars set                    ← owner
[ ] 30 min hands-on with Featurebase and Rapidr            ← owner
[ ] Hello-world v1.js served from Vercel, loaded by the portfolio
    with data-vitrin-site, console-visible handshake

Done when: an empty widget boots on the live portfolio.
```

## 12. Deferred technical items — backlog, do not build now

- Invite-campaign links with OG cards (product-critical for Phase C —
  see `PROJECT-ANALYSIS.md` §4.3)
- Element-level anchoring (CSS-selector based)
- Owner onboarding flow, multi-site dashboard, billing integration
- Webhook/export (a JSON dump suffices in v1)
- i18n of the widget's own chrome. Reason labels come from `sites.reasons`
  (per-site language, no deploy), but the widget's fixed UI strings — the toggle
  ("Eleştir"/"Bitir"), the `?review=1` explainer, the sheet subtitle, "geri al",
  the send/note text — are hardcoded Turkish. Fine for Phase A (one Turkish host);
  wrong for the "installs on any site" claim. Deferred deliberately, not
  overlooked. See `docs/DECISIONS.md` D-W1.
