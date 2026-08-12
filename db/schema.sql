-- Vitrin — authoritative schema
-- Target: Neon (serverless Postgres)
-- Apply with:  psql "$DATABASE_URL" -f db/schema.sql
--
-- Reviewed and APPROVED by the owner 2026-08-07. Treat as settled.
-- Design notes are in docs/TECHNICAL-SPEC.md §3 and docs/DECISIONS.md.
-- Do not change this file without updating both.

-- ---------------------------------------------------------------------------
-- sites
-- Multi-tenant from day one, single tenant deployed (decision D2).
-- Adding tenancy later would mean a schema change plus data migration; adding
-- it now costs one column.
-- ---------------------------------------------------------------------------
create table if not exists sites (
  id          text primary key,            -- 'civanorak'
  name        text        not null,
  origins     text[]      not null,        -- allowed embedding origins (CORS)
  reasons     jsonb       not null,        -- per-site reason set; changing
                                           -- labels must not require a deploy
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- pins
-- One row = one reaction, optionally carrying a free-text comment.
-- ---------------------------------------------------------------------------
create table if not exists pins (
  id          bigserial primary key,
  site_id     text        not null references sites(id) on delete cascade,

  -- WHERE
  page_path   text        not null default '/',   -- '/', '/pricing'
  section     text        not null,               -- 'hero', 'systems/orkestra'

  -- WHAT
  reason      text        not null,               -- key from sites.reasons
  comment     text        check (char_length(comment) <= 280),

  -- ELEMENT-LEVEL ANCHOR (Phase B — columns exist now, UI does not).
  -- Resilient anchoring by redundancy: several weak traces instead of one
  -- brittle selector, so resolution degrades gracefully to section level.
  --   { "selector": "header nav button:nth-child(3)",
  --     "label":    "Sepet",        -- aria-label / title / text
  --     "tag":      "button",
  --     "text":     "🛒" }
  element_ref jsonb,
  -- Behaviour critique ("the hover animation is too sensitive") is a temporal
  -- complaint, not a spatial one. Column reserved; no UI in Phase A.
  interaction text        check (interaction in ('hover','click','scroll')),

  -- WHO (anonymous; see D8/D9 — raw IP is never stored, no fingerprinting)
  visitor_id  text        not null,               -- random uuid in localStorage
  ip_hash     text        not null,               -- sha256(ip + IP_SALT)
  device      text        check (device in ('phone','tablet','desktop')),
              -- device CLASS only, never the raw user-agent string. At n≈15 from
              -- one social network, UA + timestamp + Turkish free text is
              -- identifying, and the integrity rule ("publish the painful ones")
              -- would then quote a recognisable person who was promised
              -- anonymity. Council finding §4.
  viewport_w  int,                                -- bucketed at write time

  -- Seeded testers (?review=1) must NOT count toward the Phase A gate.
  -- Enforced in data, not memory: an undefined gate denominator gets
  -- rationalised after the fact. Council finding §2.
  source      text        not null default 'organic'
              check (source in ('organic','seed')),

  -- OWNER SIDE
  status      text        not null default 'new'
              check (status in ('new','dismissed','published')),
  response    text,                               -- "what I did about it"
  commit_url  text,                               -- proof of the change

  created_at  timestamptz not null default now(),
  resolved_at timestamptz
);

-- Integrity lives in the database, not in application code (decision D4).
-- Rule: one pin per (visitor, page, section, reason).
-- A visitor may pin every section, and may use several reasons on one section,
-- but cannot repeat the same reason on the same section.
create unique index if not exists pins_once
  on pins (site_id, page_path, section, reason, visitor_id);

-- Dashboard inbox / worklist queries.
create index if not exists pins_admin
  on pins (site_id, status, created_at desc);

-- Public changelog queries.
create index if not exists pins_published
  on pins (site_id, resolved_at desc)
  where status = 'published';

-- Rate limiting lookups (see docs/TECHNICAL-SPEC.md §5.2).
create index if not exists pins_ratelimit
  on pins (ip_hash, created_at desc);

-- ---------------------------------------------------------------------------
-- admin_login_attempts
-- One row per admin login attempt, for rate limiting the single most attacked
-- endpoint (spec §5.5). scrypt makes one guess expensive; only this makes many
-- guesses hopeless. Same shape as pins_ratelimit: count an ip_hash's rows in a
-- time window. Rows are disposable — a periodic purge of old rows is fine; losing
-- them only resets the window (harmless, like the pins rate-limit history).
-- ---------------------------------------------------------------------------
create table if not exists admin_login_attempts (
  id          bigserial primary key,
  ip_hash     text        not null,               -- sha256(ip + IP_SALT); raw IP never stored (D8)
  created_at  timestamptz not null default now()
);

create index if not exists admin_login_ratelimit
  on admin_login_attempts (ip_hash, created_at desc);
