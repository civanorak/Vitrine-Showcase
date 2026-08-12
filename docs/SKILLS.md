# Skills — Vitrin

Two kinds of skill are used in this repo: **installed** skills pulled from
[skills.sh](https://www.skills.sh), and **project-local** skills written for
Vitrin's own constraints.

A skill is instructions injected into the agent's context. More is not better —
past roughly six active skills they compete for context and start contradicting
each other. This list is capped deliberately.

---

## Installed skills

Run these in the repo root. They install into `.claude/skills/`.

```bash
npx skills add https://github.com/neondatabase/agent-skills --skill neon-postgres
npx skills add https://github.com/supabase/agent-skills --skill supabase-postgres-best-practices
npx skills add https://github.com/vercel-labs/agent-skills --skill web-design-guidelines
npx skills add https://github.com/anthropics/skills --skill webapp-testing
npx skills add https://github.com/currents-dev/playwright-best-practices-skill --skill playwright-best-practices
npx skills add https://github.com/obra/superpowers --skill verification-before-completion
```

| Skill | Layer | Why it is here | Source |
|---|---|---|---|
| `neon-postgres` | Database | Serverless driver behaviour, connection pooling, and the branch-per-PR workflow used for integration tests (spec §10). **This is the owner's weakest layer** — he has never worked with serverless functions or a hosted database. | first-party |
| `supabase-postgres-best-practices` | Schema quality | Despite the name, this covers plain Postgres — schema design, indexing, query performance. Relevant because integrity here lives in the database, not application code (D4). | first-party |
| `web-design-guidelines` | UI + a11y | Spacing, typography, interaction, accessibility. CSS is hand-written here and spec §9 sets accessibility requirements. | first-party (Vercel) |
| `webapp-testing` | Testing | Unit, integration, and end-to-end patterns across the stack. | first-party (Anthropic) |
| `playwright-best-practices` | E2E | Selector strategy, test isolation, CI parallelism. Playwright is already in the owner's toolchain. | third-party |
| `verification-before-completion` | Discipline | Forces a verification pass before anything is called done — the automated form of the owner's own "denetçi" role. | third-party |

**Trust note.** The first four are written by the people who build the
technology, which is the most reliable category. The last two are third-party:
sourcing and descriptions were reviewed, full contents were not audited line by
line. Check <https://www.skills.sh/audits> before trusting anything from an
unknown owner.

---

## Project-local skills

Written for this repo because nothing in the catalogue covers them — everything
published assumes React or Next.js, and none of it knows Vitrin's constraints.

Location: `skills/`. Copy into `.claude/skills/` so Claude Code loads them:

```bash
cp -r skills/* .claude/skills/          # macOS / Linux
xcopy /E /I skills .claude\skills       # Windows
```

| Skill | Covers | Triggers on |
|---|---|---|
| `bundle-budget` | The 15 KB gzip hard limit, the rejected-dependency table, where bytes actually go | Any change under `widget/`, adding a dependency, any question about size |
| `host-safe-widget` | Never-throw boundaries, single root + namespace, injected styles with fallbacks, section anchoring, passive listeners, the sanctity of Layer 1, the count-only rule, accessibility | Any work under `widget/`, widget code review, bugs that only appear on the live host |
| `prelaunch-check` | The one-shot launch gate: flow, devices (incl. LinkedIn WebView), `#systems`, leak test, changelog seeding, host-site integrity | The user says ready / ship / launch / demo / post |

### Why these three and not more

They encode the three constraints most likely to be quietly violated:

1. **Size** drifts one import at a time and nobody notices until it is 40 KB.
2. **Host safety** is invisible in development and catastrophic in production —
   the failure mode is breaking someone else's site.
3. **Launch sequence** is the only irreversible step in the project. A checklist
   written under time pressure on launch day is worthless; this one was written
   in advance, on purpose.

---

## Gaps — no skill, installed or written

- **Embeddable-widget ecosystem knowledge.** The catalogue is React/Next.js all
  the way down. Framework-free IIFE widget patterns exist only in
  `host-safe-widget`, which is hand-written and therefore only as good as its
  author.
- **KVKK / GDPR review.** No skill covers Turkish data protection law. The
  privacy decisions (D8, D-I4) were reasoned from first principles and have not
  been checked by anyone qualified.

If a recurring task in this repo starts being done by hand every time, that is
the signal to write a fourth skill — not to keep repeating it.
