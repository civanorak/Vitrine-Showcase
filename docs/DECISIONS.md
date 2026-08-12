# Decision Log — Vitrin

Every entry records what was decided, why, and what was rejected. The point of
this file is to stop settled arguments from being re-opened by a fresh session
with no memory of the reasoning.

Format: **D#** · decision · reasoning · rejected alternatives.

---

## Product

### D-P1 · The product is the loop, not the widget
Annotation widgets are a commodity — BugHerd, Marker.io, Usersnap, Userback,
Ruttl, Feedbucket, Ybug, Huddlekit, Spotfix all install with one script tag and
are mature. Vitrin cannot win there and should not try. The differentiated part
is: anonymous pin → private triage → owner acts → published change **with proof**.

### D-P2 · Nothing is public by default; the owner curates
Only aggregate counts are visible to visitors. Pin contents never render
publicly unless the owner publishes them.

Three consequences, all load-bearing:
1. Trolls lose their audience, which is the only reward. Spam loses SEO value.
2. Anchoring bias is structurally eliminated — critics cannot see each other's
   input, so each signal stays independent.
3. Recruiters landing on the portfolio never see raw criticism.

### D-P3 · Published entries pair the critique with the response and proof
A published changelog entry is: the critique + what the owner changed + a commit
link + date. Featurebase and Canny publish "we shipped X"; they do not publish
the criticism next to it, and they do not link verifiable proof.

**Integrity rule:** at least some published critiques must be genuinely painful.
A wall that looks curated-to-flatter destroys credibility, which is the only
differentiator the product has.

### D-P4 · Design general, deploy single-tenant
Multi-tenant schema, config-driven sections and reason labels, origin allowlist,
standalone embeddable widget — but only one customer deployed (the owner's
portfolio) until demand is proven.

Rejected: *hardwire it into the portfolio now, extract later* — extraction is a
full rewrite. Also rejected: *build the full SaaS now* — months of work against
a ~10% estimated commercial success probability.

### D-P5 · Phase gates with thresholds fixed in advance
Phase A ≥20 pins / Phase B ≥50 priced-waitlist signups. Set before any data
exists, because the alternative is rationalizing whatever number arrives.

### D-P6 · Name: Vitrin
Turkish, immediately understood, needs no explanation, matches the site's
language. "Vitrine" is a real English word (museum display case), so going
international later is a respelling, not a rebrand.

Rejected: Momus, Scholia, Marginalia, Ostrakon (mythological/obscure — owner
rejected the whole direction); Pinax, Stoa (Greek family fit, but nobody knows
them); Crit (unknown in Turkey, reads as a word not a name); Salon (hair-salon
noise in *both* languages); Sergi (too common to own); Kritik (common Turkish
adjective); Expo (collides with Expo/React Native in the target dev audience);
Vernissage (best semantic match — exhibition + critics commenting — but 11
letters and diverging spellings); Catalog (e-commerce connotation); Ekphrasis
(perfect meaning, unusable in practice).

---

## Architecture

### D-A1 · Separate repo and separate Vercel project
The host site changes by exactly one `<script>` tag. This is a discipline test,
not an aesthetic preference: if a feature ever needs to reach into the host
site's internals, that feature is wrong and the tool has stopped being a tool.

### D-A2 · Serverless + external state
Vercel Functions are ephemeral: read-only filesystem, no shared memory between
instances, wiped on every deploy. Three concrete consequences: you cannot write
a file, concurrent requests may land on different instances with different
`/tmp`, and a deploy erases anything local. Therefore compute is stateless and
all state lives in an external database. This is why SQLite — which works fine
on a long-running server — cannot be used here.

Cost accepted: cold starts (~200–800 ms on the first request after idle),
invisible to a user tapping a pin because the UI is optimistic.

### D-A3 · Neon over Supabase
Both are hosted Postgres. Supabase's advantage is a built-in table editor, which
would have saved building an admin panel in v1. Rejected anyway: Supabase pulls
you toward connecting to the database directly from the browser, which makes
security depend entirely on getting Row Level Security policies right — the most
common failure for someone doing this the first time, and the failure mode here
(all pins publicly readable) destroys the product's premise.

With Neon behind Vercel Functions the credential never reaches the browser.
Connection code is isolated in one module, so reversing this decision is cheap.

### D-A3a · Vercel Functions pinned to `fra1` (Frankfurt)
`vercel.json` sets `"regions": ["fra1"]`. The Neon project lives in
`eu-central-1` (Frankfurt); without a region pin Vercel defaults to `iad1`
(Washington), so every query would cross the Atlantic twice per request and
cancel the entire reason the database was placed in Frankfurt. This is a latency
decision, not boilerplate — do not "tidy it away".

Recorded here rather than as a comment in `vercel.json` because Vercel's config
schema is strict and rejects unknown keys, including `//` comment fields (a
deploy fails with "should NOT have additional property"). JSON has no comments,
so the reasoning has to live in prose somewhere the schema can't reject it.

### D-A4 · Anchor pins to section ids, never pixel coordinates
Pixel anchors (`x: 840, y: 1290`) break on window resize, on mobile, and on any
content edit — pins drift to meaningless places. This is the classic death of
annotation tools. Section ids survive all three, and produce the aggregate the
owner actually wants ("which section draws which complaint").

Cost accepted: resolution is section-level, not sentence-level. Element-level
anchoring is deferred to the backlog.

Special case: the portfolio's `#systems` section scrolls horizontally via
`translate3d`. Panels get their own ids (`systems/orkestra`), positions must be
read with `getBoundingClientRect()` at time of need rather than cached, and the
fallback is to treat the whole section as one anchor.

### D-A5 · `page_path` exists before it is needed
The portfolio is a single page, so this column is dead weight today. A customer
site with `/` and `/pricing` would collide on `#hero` without it. Adding it now
is one column; adding it after pins accumulate is a schema change plus a data
migration.

---

## Data integrity and abuse

### D-I1 · "One per person per section per reason" is a database unique index
`pins_once` makes the rule physically unenforceable to violate. Application-level
checks get skipped under race conditions, forgotten when a new endpoint is
written, and lost in refactors. General principle: integrity rules belong as
close to the data as possible.

Rejected: *one evaluation per person*, full stop. That was a voting-system
reflex imported from the wrong domain — this is not an election. A visitor who
leaves five thoughtful pins across the page is the best user, and that rule
would silence them while barely inconveniencing a troll (incognito window).

Cost accepted: a visitor cannot leave the same reason twice on one section, so
saying two separate things about `#hero` requires two different reasons.

### D-I2 · Two input layers, defense concentrated in Layer 2
Layer 1 is a closed reason set: one tap, and abusive content is impossible by
construction because there is nowhere to type. Layer 2 is optional free text and
carries the honeypot, Turnstile, and tighter rate limits.

Because ~80% of interactions never reach Layer 2, most users encounter zero
friction. **Layer 1 must never show a captcha or ask for anything.**

Also rejected here: emoji reactions expressing *emotion* (👍 / 😢). Nine crying
faces on `#hero` tell the owner people disliked it but not what to fix. The same
single tap spent on a *reason* is actionable, aggregates into a useful chart, and
is equally spam-proof.

### D-I3 · Threat model: make abuse cost more than its reward
Defended: casual insults (no audience, so no reward), form bots (honeypot →
silent 200, never a 400 — do not teach the bot it was caught), duplicates (DB
index), flooding (loose IP-hash rate limits).

**Explicitly not defended: a determined attacker with a proxy pool.** The cost
of that defense exceeds the value of a student's portfolio. Recovery path is a
bulk delete, about ten minutes.

Rate limits are deliberately loose because carrier-grade NAT means mobile
networks and campus networks share IPs among many users; strict limits would
block legitimate visitors.

### D-I3a · Turnstile is an opt-out, not a hard requirement, for Layer 2
The original fail-closed rule (§7.3) disabled Layer 2 entirely whenever
`TURNSTILE_SECRET` was unset. That rule was written assuming Turnstile would be
wired before launch. It never was — `sheet.ts` still sends `turnstile:""` — so
shipping under the old rule means Layer 2 returns 503 and is **dead at launch**.
`docs/COUNCIL-REVIEW.md` is explicit that the Phase A signal comes almost
entirely from Layer 2 free text; killing it at the one-shot launch (§7 launch
constraints) is the worst possible moment to lose it.

The threat model (D-I3) never justified Turnstile at this scale in the first
place: the honeypot catches naive form bots, the rate limit catches flooding,
and a smarter bot has no reward for targeting an unknown student's portfolio —
i.e. Turnstile defends against exactly the determined attacker D-I3 already
decided *not* to defend against.

Resolution — three states, and a missing secret must still refuse; only a
deliberate act opens the door:

| `TURNSTILE_SECRET` | `ALLOW_UNVERIFIED_COMMENTS` | Layer 2 |
|---|---|---|
| set | (ignored) | verify every token, as before |
| unset | `1` | accept with honeypot + rate limit only; loud boot warning |
| unset | unset | 503, disabled — unchanged from the old rule |

Turnstile remains the **intended end state**, not an abandoned idea: once a
Cloudflare account exists, set the secret and the flag becomes irrelevant. The
opt-out is a launch bridge, deliberately visible (the boot warning) so it can
never become a silent permanent weakening. Enforced in `api/comment.ts`; table
mirrored in spec §7.3.

### D-I4 · Raw IP is never stored; no fingerprinting, ever
Only `sha256(ip + IP_SALT)` is written, salt in server env only. Under KVKK and
GDPR an IP address is personal data, and the "anonymous" claim must be literally
true rather than marketing.

Browser fingerprinting (screen, timezone, canvas) is permanently excluded on two
grounds: advertising anonymity while covertly fingerprinting is dishonest and
would invalidate the product's own premise, and it is an arms race that cannot
be won.

Salt loss ⇒ rate-limit history resets (harmless). Salt leak ⇒ IPs become
re-identifiable (critical) ⇒ rotate immediately.

---

## Dashboard

### D-D1 · Four views: Inbox, Heatmap, Worklist, Published
The Heatmap (section × reason) is the primary analytical output of the whole
system — it converts individual opinions into a pattern the owner can act on.

### D-D2 · Featurebase is a reference for polish, not for data model
Featurebase is a **board**: a voted list of feature requests answering "what
should we build next", collected without spatial context. Vitrin is a **triage
inbox**: anchored critique answering "what is wrong with what I made". Copying
the board layout would import the wrong mental model.

Assigned to the owner: spend 30 minutes actually using Featurebase and Rapidr
before writing dashboard code. You cannot defend a differentiator against a
competitor's product you have never opened.

### D-D3 · Review surfaces: dashboard + deep link. Never an iframe.
The owner's site is never hosted, embedded, copied, or rendered inside Vitrin.
The dashboard shows pins as rows keyed by section name; spatial context comes
from a **deep link** on every row — in Phase A this is a plain anchor,
`https://<host>/#hero`, which opens the owner's real site and scrolls to the
section. One link solves ~80% of the "where is this?" problem at zero cost.

(The `?admin=1` variant belongs to in-place admin mode, deferred below. Do not
implement or link to it in Phase A — the parameter does nothing yet.)

Rejected: **iframe embedding** the host site beside the pin list. Intuitive and
wrong — most sites block framing via `X-Frame-Options` / CSP `frame-ancestors`,
so it would work on the owner's own site and break for roughly half of future
customers. Adds scroll sync, responsive preview, and cross-origin scripting
problems on top.

Rejected: **screenshot capture** of the section at pin time. `html2canvas` alone
is 40 KB+, which blows the entire 15 KB widget budget; server-side capture needs
a headless browser, which is expensive on serverless.

Deferred (first Phase 2 stretch item): **in-place admin mode** — owner visits
their own site with `?admin=1`, and the widget renders pin *contents* in place
instead of counts. Cheap because it reuses the widget, but it puts authentication
into the widget, so it waits until the core loop works. This is how BugHerd and
Marker.io operate, so the direction is validated.

### D-D4 · Publishing requires a written response
The API refuses `status = 'published'` when `response` is empty. The response is
the product; a published critique with no answer is just a complaint.

### D-D5 · `dismissed` pins have no view in v1
The dashboard renders three buckets — Inbox (`new`, no response draft), Worklist
(`new`, with a draft), Published (`published`). A dismissed pin is stored and
excluded from every view; there is deliberately no "archive" or "trash" screen in
v1. Dismissal exists to clear the inbox, and at Phase-A scale a review-of-the-
discarded screen is UI nobody needs yet — YAGNI. The rows are not deleted, so an
archive view is a pure additive Phase-B feature if a real need appears. Unpublish
routes to `new`, not `dismissed` (see D-D4 / spec §5.5), so unpublishing never
sends work into this viewless state.

---

### D-A7 · Open source from day one, under AGPL-3.0, paired with SRI
Approved 2026-08-07.

**The problem being solved.** A site owner pasting a third-party `<script>` into
their page grants it full privileges: the entire DOM, non-HttpOnly cookies,
localStorage, form inputs. If the serving origin is ever compromised, every
embedding site is compromised with it. This is how supply-chain attacks work, so
a cautious owner is *informed*, not paranoid — and "trust us" is not an answer,
least of all from an unknown author.

**Open source alone is insufficient**, and this is the part usually missed:
reading the code on GitHub does not prove that the bytes served from
`vitrin.vercel.app/v1.js` are that code. The pair closes the gap:

```
open source → answers "what does this code do?"
SRI hash    → answers "is that the code I received?"
```

So the install snippet ships a versioned filename plus `integrity` and
`crossorigin`. If the serving origin is compromised and the bundle changes, the
browser refuses to execute it and the host site is unharmed. Cost: no silent
auto-updates, versions are pinned — which is itself a trust feature.

**Why open source suits this project specifically:** the buyer segment (indie
hackers, solo devs) pays little but rewards open source with attention; the repo
and its decision documents are themselves the portfolio asset; the Phase B
fallback was an open-source release anyway, so nothing is lost by doing it early;
and a product that sells openness to criticism while hiding its own source
contradicts itself.

**Licence: MIT.** AGPL was recommended first, on the assumption that Phase C
would sell hosting — AGPL's network-copyleft clause exists precisely to stop a
competitor from taking the code, improving it, and running it as a paid service
without publishing their changes. The owner then chose deployment model B
(self-hosted only, §7.2), which means there is no hosting business to protect,
so AGPL would defend nothing while still costing adoption: many companies apply
a blanket ban on AGPL dependencies.

With reach and portfolio value as the goal, MIT wins: it is the most common
licence on GitHub, recognised instantly, and creates no decision for the reader.
Its warranty disclaimer is also the clause that carries the self-hosting
liability position in §7.2.

**Shelf life:** relicensing requires the consent of every contributor. Trivial
today with a single author; effectively impossible after a handful. If the Phase
C gate ever revives the hosted model, that decision must be revisited *before*
outside contributions arrive, not after.

**Residual risk — secrets in a public repo.** `IP_SALT` leaking is the worst
case: hashed IPs become reversible and the anonymity claim (D8) is void. Git
history is permanent, so a deleted commit is not a fix — rotation is.
Mitigations: `.gitignore` covering `.env*`, a documented `.env.example`, and all
production values held in Vercel project settings rather than any file.

**What open source does not solve:** it does not make the code correct, does not
audit the KVKK reasoning, and does not remove the need for the "what leaves your
page" disclosure (spec §7.1). It removes the *opacity* objection, not the
*quality* one.

### D-A6 · Element-level anchoring: schema now, UI in Phase B
Approved 2026-08-07. Section-level anchoring cannot express the two cases the
owner identified on real websites: **a specific element** ("this cart icon is
ugly") and **a behaviour** ("this navbar hover animation triggers when the mouse
merely approaches"). The second is a *temporal* complaint and is a genuinely new
axis — no competitor collects it.

Columns `element_ref jsonb` and `interaction text` exist in `db/schema.sql` from
day one, unused. Same reasoning as `page_path` (D-A5): two nullable columns now,
a schema change plus data migration later.

**Anchoring strategy when built — resilient anchoring by redundancy.** Store
several weak traces rather than one strong brittle one, and resolve in order:

```
selector matches            → exact element
else label/aria matches     → "the Sepet button in header"
else                        → section level (today's behaviour)
```

Rejected: *owner tags every element* (`data-vitrin-el="cart-icon"`) — if you knew
in advance which elements would be criticised, you would have already fixed them.
Rejected: *CSS selector alone* — one class rename orphans every pin.

**Not built in Phase A**, for three reasons: widget complexity roughly doubles
and strains the 15 KB budget; hitting a 24 px icon *while in critique mode* on a
390 px phone is a real UX problem and most traffic is mobile; and Phase A exists
to answer one question — *does anyone pin at all?* — which needs no element
resolution.

Strategic note: element-level plus behaviour critique is a deeper differentiator
than the three listed below. A feature-request board structurally cannot capture
"this icon is wrong" or "this animation is too sensitive", regardless of how much
Featurebase invests.

---

## Widget

### D-W1 · Widget chrome strings are hardcoded Turkish; i18n deferred
Recorded 2026-08-09 during the milestone-1 widget review.

The per-site **reason labels** are config-driven (`sites.reasons`), so the
critique vocabulary already adapts per site with no deploy. But the widget's own
fixed **chrome** — the toggle ("Eleştir"/"Bitir"), the `?review=1` explainer, the
sheet subtitle, the "geri al" undo, and the send/note strings — is hardcoded
Turkish in `widget/src/`.

This is fine for Phase A, whose only host is a Turkish portfolio, and wrong for
the "installs on any site" claim the product will eventually make. It is recorded
as a **deliberate deferral, not an oversight**: pulling chrome strings into a
config/locale bundle costs bytes against the 15 KB budget (bundle-budget) and
buys nothing while there is exactly one Turkish tenant.

When to revisit: the first non-Turkish host, or the Phase B general-tool
decision — whichever comes first. Listed in `TECHNICAL-SPEC.md` §12.

Not implementing i18n now.

---

## Honest position on commercial viability

Recorded so it is not quietly forgotten later.

Nearest competitors do more than initially assessed. **Featurebase** offers
anonymous feedback without login, an embeddable widget, a public changelog, and
automatic notification when a request ships — so the feedback→shipped loop
already exists commercially. Rapidr covers a similar lifecycle. ProductLift and
Upvoty allow voting without login. Canny and Frill have changelogs but require
login to participate.

Vitrin's remaining differentiation is narrower than first claimed and consists of
three things: **spatial anchoring** (all competitors are boards, not pages),
**what is being asked** (design critique, not feature requests), and
**verifiable proof** (commit links, not "shipped").

This is an unoccupied space, not a defensible moat — Featurebase could add
spatial pinning in one sprint. It is unoccupied because the segment is small,
not because it is hard.

Estimated SaaS probability: **~10%.** Estimated value as a portfolio project and
open-source repo: **high, near-certain if shipped.** The fallback if Phase B
fails is an open-source release on the Plausible/Umami model (self-host free,
hosted paid), where repo stars are a real return even without revenue.
