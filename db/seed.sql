-- Vitrin — seed data for the first (and in Phase A, only) tenant.
-- Apply after schema.sql:  psql "$DATABASE_URL" -f db/seed.sql

insert into sites (id, name, origins, reasons) values (
  'civanorak',
  'Civan Orak — Portfolio',
  array[
    'https://civanorak.vercel.app',
    'http://localhost:5173'          -- Vite dev server
  ],
  '[
    { "key": "begendim",      "emoji": "👍", "label": "bunu beğendim" },
    { "key": "anlamadim",     "emoji": "🤔", "label": "anlamadım" },
    { "key": "fazla_uzun",    "emoji": "📉", "label": "fazla uzun" },
    { "key": "tasarim_zayif", "emoji": "🎨", "label": "tasarım zayıf" },
    { "key": "yavas",         "emoji": "🐌", "label": "yavaş / takıldı" }
  ]'::jsonb
)
on conflict (id) do update
  set name    = excluded.name,
      origins = excluded.origins,
      reasons = excluded.reasons;

-- NOTE (open item): the reason set above is a default proposed by Claude, not
-- yet confirmed by the owner. Constraint if changed: 4–6 reasons, at least one
-- positive, mutually distinguishable. Changing labels here requires no deploy.
