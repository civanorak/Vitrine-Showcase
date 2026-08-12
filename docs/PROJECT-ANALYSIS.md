# VITRIN — Project Analysis

**Version:** 1.0 · 2026-08-06
**Owner:** Civan Orak
**Status:** Approved for Phase 0
**Companion documents:** `TECHNICAL-SPEC.md`, `DECISIONS.md`

---

## 1. One-line definition

Vitrin is an anonymous, location-anchored critique layer for websites: visitors
pin structured feedback onto specific sections of a page; the site owner triages
it privately in a dashboard and publishes the critiques they acted on — together
with proof of the change — as a public changelog.

## 2. Problem statement

Feedback on personal sites and landing pages is either absent, uselessly polite
("looks great!"), or unanchored ("something feels off"). Existing tools fail
here in three distinct ways:

| Category | Examples | Why it fails for this use case |
|---|---|---|
| Agency review tools | BugHerd, Marker.io, Usersnap, Ruttl, Feedbucket, Ybug | Identified users, private workflow, built for client↔agency ticketing. No anonymous public input. |
| Feedback boards | Featurebase, Canny, Frill, Rapidr, ProductLift, Upvoty | Boards, not pages — no spatial anchoring. Collect *feature requests* ("what should we build"), not *design critique* ("what's wrong with what I made"). |
| AI roast tools | roastmy.dev, roastd.io, roastmypage.site | No real humans. Output is best-practice boilerplate, not "I didn't understand your headline." |

**The gap:** real humans + anonymous + section-anchored + a public accountability
loop with verifiable proof.

**Honest qualifier:** this gap is an unoccupied space, not a defensible moat.
Featurebase already does anonymous feedback without login, a widget, a public
changelog, and notification when a request ships. It could add spatial pinning
in one sprint. The space is unoccupied because the segment is small, not because
it is technically hard. See §4.3 and `DECISIONS.md` for the full competitive
position.

## 3. Product thesis

The core product is **not** the widget — that is a commodity, with a dozen
mature tools installing via one script tag. The core product is the **loop**:

```
anonymous pin → private triage → owner acts → published change + proof
```

The published changelog serves three functions simultaneously:
1. The owner's credibility signal ("I take criticism and ship fixes").
2. The visitor's motivation ("my pin can visibly change this site").
3. Vitrin's marketing surface (every entry demonstrates the product).

## 4. Strategy

### 4.1 Design general, deploy single-tenant

Architecture is multi-tenant from day one (`site_id` everywhere, config-driven
sections and reasons, origin allowlist, standalone embeddable widget), but the
only deployed customer in Phase A is the owner's own portfolio.

Making it general upfront costs ~20% extra effort; retrofitting generality later
costs a full rewrite. Conversely, building the full SaaS (auth, billing,
multi-user dashboard) before demand is proven costs months against a ~10%
estimated probability of commercial success.

### 4.2 Roadmap

```
PHASE A · PORTFOLIO            ~2 weeks build + 4 weeks measure
  Purpose: product hardening + proof asset + portfolio strengthening.
  NOT market validation — invited traffic does not predict uninvited
  traffic. What it measures is "will an invited audience pin?", which
  is a different question from "will a stranger's visitors pin?".
        │
        ▼  gate (§7)
PHASE B · DEMAND TEST          ~2 days build + 2 weeks measure
  Landing page for the general tool, with a REAL PRICE shown
  (e.g. $9/mo) and a waitlist. Price matters: a free waitlist
  measures curiosity, a priced one measures intent.
  Distribution: r/SideProject, r/webdev, IndieHackers, Product Hunt
  "coming soon", Turkish dev communities — minimum 5–6 channels
  before judging the result.
        │
        ▼  gate (§7)
PHASE C · GENERAL TOOL         ~4–6 weeks
  Multi-tenant onboarding, owner accounts, hosted dashboard, billing
  (LemonSqueezy/Paddle as merchant of record — practical path for a
  seller based in Turkey; young-entrepreneur tax exemption worth
  investigating at that point, not before).
  Fallback if the gate fails: open-source release on the
  Plausible/Umami model — self-host free, hosted paid. Repo stars are
  a real return even with zero revenue.
```

### 4.3 Known market risks — accepted, not solved in Phase A

**Spike vs. drip.** The owner's launch produces a one-time spike of *invited*
critics. A paying customer's site receives a slow drip of *uninvited* visitors
with no motivation to critique — they came to buy or to read, and the widget is
an interruption. An owner seeing 2 pins/month opens the dashboard, sees an empty
panel, and churns in month two.

*Consequence for product design:* the eventual tool must be a **campaign tool**
(owner generates a shareable "critique my site" invite link with a social card),
not a passive widget. Backlogged, not built in Phase A, but it is the single
most important Phase C feature.

**AI roast competition.** Free, instant, no setup. Vitrin's counter is signal
quality — an AI tells you best practices, a real human tells you they didn't
understand your headline. These are different signals, but most buyers cannot
tell the difference and will take the free instant one.

**Buyer profile.** Indie hackers, solo founders, portfolio owners — the segment
with the lowest willingness to pay in software. Businesses with budget actively
*do not want* anonymous strangers publicly critiquing their site. This is
precisely why Phase B tests a price before Phase C builds billing.

## 5. Actors and scenarios

### 5.1 Actors

| Actor | Identity | Access |
|---|---|---|
| Visitor (critic) | Anonymous. Random `visitor_id` in localStorage; salted IP hash server-side. No email, no login, no fingerprint. | Public site + critique mode |
| Owner | Password-authenticated | Admin dashboard |
| Reader | Anonymous | Public changelog section |

### 5.2 Scenario V1 — Visitor leaves a reaction *(primary path, ~80% of interactions)*

1. Visitor arrives (typically from LinkedIn, typically on mobile).
2. Two entry variants:
   - **Organic visit:** critique mode OFF; an unobtrusive toggle sits in a corner.
   - **Invited visit** (`?review=1`): critique mode auto-ON with a one-time
     two-line explainer.
3. Mode ON → page dims slightly; each annotatable section shows a pin affordance
   and its **aggregate count only** — pin contents are never shown to visitors.
4. Visitor taps a section → reason sheet opens with the closed set:
   `begendim / anlamadim / fazla_uzun / tasarim_zayif / yavas`.
5. Tap → pin saved, optimistic UI, subtle confirmation. One second total.
6. **Layer 2 (optional):** an inline prompt appears — "istersen bir cümle ekle",
   free text ≤280 chars, protected by honeypot + Turnstile.
7. Constraint: one pin per (visitor, page, section, reason).

**Design invariant:** Layer 1 must never show a captcha, never ask for anything,
never take more than one tap. The entire friction budget is spent on Layer 2.

### 5.3 Scenario V2 — Visitor on the horizontal-scroll section

`#systems` scrolls horizontally via `translate3d` on desktop and degrades on
mobile. Pins anchor to panel-level ids (`systems/intro`, `systems/orkestra`,
`systems/agora`). Fallback: if panel detection proves unreliable on a device,
treat the whole section as one anchor. This is the highest-risk UI area and
requires explicit device testing before launch.

### 5.4 Scenario O1 — Owner triage *(daily, ~2 minutes)*

1. Owner opens `/admin` and authenticates.
2. **Inbox:** new pins, newest first — section · reason · comment · relative
   time · viewport width.
3. Per pin: `dismiss` (archived, never shown anywhere) or `accept`.
4. **Heatmap:** section × reason aggregate. This chart is the primary analytical
   output of the entire system — it converts scattered opinions into a pattern.

### 5.5 Scenario O2 — Owner closes the loop *(the core scenario)*

1. Owner picks an accepted pin and makes the actual change on the site.
2. In the dashboard: fills in **response** ("Başlıkları 700'den 600'e çektim…")
   and optional **commit URL** (proof — high signal, strongly encouraged).
3. Sets status → `published`. The API refuses to publish with an empty response.
4. The entry appears in the public changelog with a counter:
   "N eleştiri alındı · M'si uygulandı".

**Integrity rule:** published entries must include genuinely painful critiques,
not only flattering ones. A curated-to-flatter wall destroys the product's only
differentiator, which is credibility.

### 5.6 Scenario R1 — Reader views the changelog

Public section on the portfolio. Each entry renders as: critique (anonymous,
quoted) → owner's response → proof link → date. Counter at top. No visitor
identifier appears anywhere.

### 5.7 Abuse scenarios

| Threat | Likelihood | Defense | Not defended |
|---|---|---|---|
| Drive-by insult in free text | High | Never public by default; rate limit; owner dismisses | — |
| Spam bot posting links | Medium | Honeypot (silent 200, never 400); Turnstile on Layer 2; origin allowlist | — |
| Duplicate / accidental resubmit | High | DB unique index, not app code | — |
| Determined attacker (proxy pool) | Very low | Nothing | Deliberate: cost of defense exceeds value of the asset. Recovery = bulk delete, ~10 min. |

**Security principle:** the goal is not to make abuse impossible but to make its
effort exceed its reward. Publishing nothing by default removes the troll's
audience — which is the reward.

## 6. Scope

### In scope (Phase A)

- Embeddable widget compiled to a single `v1.js`, installed with one script tag
- Critique mode toggle, section anchoring, two-layer input
- Pin API: origin allowlist, salted-IP-hash rate limiting, honeypot, Turnstile
  (Layer 2 only)
- Password-protected dashboard: inbox, heatmap, worklist, published
- Public changelog API + portfolio changelog section + counter
- KVKK-compliant anonymity, stated openly on the site

### Out of scope (Phase A) — deliberate deferrals

- Third-party signup/auth, multi-user dashboard
- Billing, plans, pricing pages
- Theme customization beyond CSS variables; i18n
- Element-level (sub-section) anchoring
- Invite-campaign tooling — Phase C backlog, flagged product-critical (§4.3)
- Email notifications, webhooks, integrations
- **Browser fingerprinting — permanently excluded**, not deferred

## 7. Success metrics and decision gates

### Phase A gate — 4 weeks after the launch post

| Result | Interpretation | Action |
|---|---|---|
| ≥ 20 pins | Flow works | Proceed to Phase B |
| 8–19 pins | Works, but friction | Fix UX, push once more |
| < 8 pins | Interface failure (mode invisible or broken), not idea failure | Diagnose before any Phase B decision |

Secondary signals: unique `visitor_id` count, Layer-2 completion rate (% of pins
carrying text), mobile vs. desktop split, per-section distribution.

### Phase B gate — 2 weeks, ≥5–6 distribution channels

| Result | Action |
|---|---|
| ≥ 50 waitlist signups *with price shown* | Build Phase C |
| 15–49 | Reposition, retry once |
| < 15 | Stop the SaaS; open-source release |

**Pre-commitment rule:** these thresholds are fixed now, before data exists, to
prevent post-hoc rationalization. A low number may also indicate weak
distribution rather than a dead idea — hence the 5–6 channel minimum before
judging.

## 8. Launch constraints

- **Single-shot launch.** The LinkedIn post cannot be repeated. Real-device
  testing (especially mobile and `#systems`) plus 5–6 private-link testers must
  come first. "Ship fast, fix later" is the wrong strategy under a one-shot
  distribution model.
- **Changelog must not be empty at launch.** Seed it with private testers, apply
  5–6 real changes, publish them, then post. An empty wall is worse than none.
- **Expected funnel**, based on the owner's actual LinkedIn reach (~500
  impressions on a low-interest certificate post; an open profile reaching 2nd
  and 3rd degree):

```
~2,000 impressions   (curiosity-driven content, above a certificate post)
   ↓ ~4% CTR         (strong hook: "portfolyomu eleştir")
   ~80 visits
   ↓ ~25% engage     (they came to critique; friction is one tap)
   ~20 pins · ~15 unique visitors
```

Phase A thresholds in §7 are calibrated to this funnel.

## 9. Risk register

| # | Risk | P | Impact | Mitigation |
|---|---|---|---|---|
| 1 | Launch-day widget bug burns the one-shot post | M | High | Device testing; private pre-test; launch checklist |
| 2 | Mobile pin UX fails on `#systems` | M | High | Panel-level anchors + whole-section fallback; explicit device test |
| 3 | Empty-wall effect at launch | M | Med | Private testers seed 5–6 published entries pre-launch |
| 4 | Rate limit blocks legitimate users (CGNAT: carriers and campuses share IPs) | M | Med | Loose IP limits; rely primarily on `visitor_id` + DB unique index |
| 5 | `IP_SALT` leak re-identifies IPs | L | High | Salt in server env only, never in repo; rotate on suspicion |
| 6 | Scope creep toward SaaS before gates | M | High | This document; phase gates; explicit out-of-scope list |
| 7 | Curated changelog destroys credibility | M | Med | Integrity rule §5.5 — publish painful critiques |
| 8 | Anchoring bias among critics | — | — | Structurally eliminated: contents never public, only counts |
| 9 | Competitor (Featurebase) adds spatial pinning | L | Med | Accepted — differentiation is an unoccupied space, not a moat |
| 10 | **Schedule pressure erodes launch discipline** — a full-time internship plus a 4–6 week build meets a self-imposed 2-week deadline, and the device gate is what gets cut | **H** | **High** | Cut scope, never cut the gate. Heatmap already dropped from v1. Re-estimate honestly; the launch post waits for the checklist, not the calendar |

## 10. Why this is worth building regardless of the SaaS outcome

Worst-case retained value: a working production system with real users; a
portfolio feature no other candidate has ("63 critiques received, 11 applied,
each with commit proof"); real usage data; an open-sourceable repo; and a
narratable engineering story for interviews — KVKK-compliant anonymity,
database-enforced integrity, threat-model-driven security budget, and a product
decision log showing the reasoning behind each trade-off.
