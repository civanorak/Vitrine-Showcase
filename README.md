# Vitrin

An anonymous, section-anchored **critique layer** for websites.

**🌐 [English](README.md) · [Türkçe](README.tr.md)**

---

## The story

When you walk past a shop, you look at the **window** first. Without going in,
without touching anything — the thing behind the glass either stops you or it
doesn't.

If something delights you, or bothers you, you point at it: *"that one's nice",
"why is this here?", "the price is too high."* A good shopkeeper watches where
those fingers land — and **rearranges the window** accordingly.

A window visibly shaped by the street's reaction is proof the shopkeeper is
actually **listening.**

Vitrin does exactly this, for your website:

| In a shop | In Vitrin |
|---|---|
| The display behind the glass | A section of your site |
| A passer-by | An anonymous visitor |
| Pointing a finger | Structured feedback pinned to a section (a "pin") |
| The shopkeeper watching | The owner triaging in a private dashboard |
| The rearranged window | The published change + its proof (a changelog) |

The product is **not** the feedback widget — that is a commodity (BugHerd,
Marker.io, Usersnap and many others install with a single script tag). The
product is the **loop:**

```
anonymous pin  →  private triage  →  owner acts  →  published change + proof
```

So Vitrin is not a *sales window* but a **critique-and-response window.** What's
behind the glass isn't features to sell; it's the visible record of how you fixed
your work in response to the street. And that record earns its value not through
flattery, but by publishing **the critiques that genuinely stung, too** — that
credibility is the product's only real differentiator.

### The mission

A product in the window is usually **finished** — and reworking it is slow and
costly. Vitrin's purpose is not to reopen the whole shop; it is to help the
shopkeeper close the *right* gaps in an already-finished piece, correctly and
constructively. That is the discipline the loop is built to enforce: the owner
**triages**, and blindly implementing every comment is a failure mode, not the
goal. Judgement is the product; a pin is only its raw material. Vitrin exists to
make that judgement easier — to surface the constructive signal and let the
owner act on it deliberately — never to automate obedience to the crowd.

---

## What it does

Visitors pin structured feedback onto specific sections of a page. The owner
triages it **privately**, then publishes the critiques they acted on — together
with proof of the change — as a public changelog.

**Nothing is public by default.** Visitors see only counts; pin contents are never
shown to other visitors. This removes the troll's audience (their only reward) and
keeps critics from influencing one another — the signal is only meaningful while
it stays independent.

**First and only customer:** [civanorak.vercel.app](https://civanorak.vercel.app)
— the owner's own portfolio.

---

## Status

Phase 0 → the widget and API core are **done**, and the Neon database is live
with the schema applied. Next up is the admin dashboard (M4) and the Vercel
deployment (M5).

| Milestone | Scope | State |
|---|---|---|
| **M0** | Docs, schema, decisions, skills, setup | ✅ |
| **M1** | Widget core — theme adoption, anchoring, two-layer sheet, outbox | ✅ |
| **M2** | Public API — config, pin, comment, changelog + leak test | ✅ |
| **M3** | Admin API — scrypt auth, rate-limited login, triage endpoints | ✅ |
| **M3.5** | Live Neon database (eu-central-1), schema applied, end-to-end smoke test | ✅ |
| **M4** | Admin dashboard (Inbox / Worklist / Published) | ⏳ |
| **M5** | Vercel deployment + environment variables | ⏳ |
| **M6** | Device test + seed the changelog → launch | ⏳ |

Widget budget: **7.12 KB gzip** (47% of the 15 KB limit). Tests: 43/43 green.

---

## Install (once built)

One line on the host site — and it must stay one line, forever:

```html
<script defer src="https://vitrin-<id>.vercel.app/v1.js"
        data-vitrin-site="civanorak"></script>
```

If this ever needs more than this on the host site, the design has gone wrong. The
widget cannot damage the page it is installed on: it lives under a single
`#vitrin-root`, never touches a host element, and vanishes silently on error.

---

## Privacy

Raw IP addresses are **never stored** — only `sha256(ip + salt)`, and only for
rate limiting. No email, no login, no browser fingerprinting. The anonymity claim
is literal, not marketing (KVKK/GDPR: an IP is personal data). The salt stays
server-side; if it leaks, hashes become reversible, so it is rotated immediately.

---

## Stack

- **Widget** — plain TypeScript, no framework, single IIFE bundle < 15 KB gzip
- **API** — Vercel Functions (Node runtime)
- **Database** — Neon (serverless Postgres), `@neondatabase/serverless` HTTP driver
- **Dashboard** — plain TypeScript + hand-written CSS
- **Tests** — vitest + Playwright

No React, no component library. This deliberately matches the owner's portfolio
stack.

---

## Documents

| File | Contents |
|---|---|
| `CLAUDE.md` | Map: working rules, locked decisions, current state, open items |
| `docs/PROJECT-ANALYSIS.md` | Problem, competitors, positioning, actors, scenarios, risks, gates |
| `docs/TECHNICAL-SPEC.md` | Architecture, layout, schema, widget contract, APIs, security, tests |
| `docs/DECISIONS.md` | Decision log — what was decided, why, and what was rejected |
| `docs/COUNCIL-REVIEW.md` | Independent review findings and rulings |
| `docs/mockups/visitor-flow.html` | Five-step visitor flow in the portfolio's real palette |
| `db/schema.sql` | Authoritative schema |
| `db/seed.sql` | First tenant + reason set |

---

## For an agent working here (Claude Code etc.)

Read **`CLAUDE.md` first.** It holds the working agreement with the owner, the
locked decisions, the current state, and the open questions that must not be
answered by guessing. Do not write `api/` code before reading
`docs/TECHNICAL-SPEC.md` §5 (the validation-pipeline order is load-bearing).
