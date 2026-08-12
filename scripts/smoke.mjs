/**
 * End-to-end smoke test against the REAL Neon database.
 *
 * Every unit test so far drove the endpoint cores with a fake Db. That proves the
 * logic but not the SQL: column names, the jsonb reason shape, the ON CONFLICT
 * clause, the 15-minute comment window — none of those are exercised until real
 * Postgres answers. This runs each core against the live database once, prints the
 * result, and deletes everything it created.
 *
 * Run:  node scripts/smoke.mjs      (Node ≥23 runs the imported .ts cores directly)
 *
 * It reads .env.local itself (DATABASE_URL, IP_SALT, SESSION_SECRET); nothing is
 * printed that would reveal a secret.
 */

import fs from "node:fs";
import { randomUUID } from "node:crypto";

// --- load .env.local into process.env (before importing the db module) --------
for (const line of fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n")) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}

const { db } = await import("../api/_db.ts");
const { ipHash } = await import("../api/_lib.ts");
const { configCore } = await import("../api/config.ts");
const { pinCore } = await import("../api/pin.ts");
const { commentCore } = await import("../api/comment.ts");
const { changelogCore } = await import("../api/changelog.ts");
const { loginCore } = await import("../api/admin/login.ts");
const { hashPassword } = await import("../api/_admin.ts");

const SITE = "civanorak";
const ORIGIN = "https://civanorak.vercel.app";
const SECTION = "smoke-section";
const REASON = "tasarim_zayif";
const VISITOR = `smoke-${randomUUID()}`;
const IPH = ipHash("203.0.113.77", process.env.IP_SALT ?? "");        // pin/comment
const IPH_ADMIN = ipHash("203.0.113.88", process.env.IP_SALT ?? "");  // login lockout

const pass = (n, msg) => console.log(`  ✓ ${n}. ${msg}`);
const fail = (n, msg) => { throw new Error(`step ${n} FAILED: ${msg}`); };

let failed = false;
try {
  console.log("Smoke test against real Neon (eu-central-1)\n");

  // 1 · config: reasons parse out of jsonb, counts returns.
  {
    const r = await configCore(db, { site: SITE, origin: ORIGIN });
    const b = r.body ?? {};
    if (r.status !== 200 || !Array.isArray(b.reasons)) fail(1, `status ${r.status}, reasons ${typeof b.reasons}`);
    if (typeof b.counts !== "object" || b.counts === null) fail(1, "counts missing");
    pass(1, `config → ${b.reasons.length} reasons parsed from jsonb, counts present`);
  }

  // 2 · POST a pin → id.
  let id1;
  {
    const body = { site: SITE, page: "/smoke", section: SECTION, reason: REASON, visitor: VISITOR, viewport: 390, source: "organic", hp: "" };
    const r = await pinCore(db, { origin: ORIGIN, ipHash: IPH, body });
    id1 = r.body?.id;
    if (r.status !== 201 || typeof id1 !== "number") fail(2, `expected 201 + id, got ${r.status} ${JSON.stringify(r.body)}`);
    pass(2, `pin created → id ${id1}`);
  }

  // 3 · POST the SAME pin → { id, duplicate:true } with the SAME id.
  {
    const body = { site: SITE, page: "/smoke", section: SECTION, reason: REASON, visitor: VISITOR, viewport: 390, source: "organic", hp: "" };
    const r = await pinCore(db, { origin: ORIGIN, ipHash: IPH, body });
    if (r.status !== 200 || r.body?.duplicate !== true) fail(3, `expected 200 duplicate, got ${r.status} ${JSON.stringify(r.body)}`);
    if (r.body?.id !== id1) fail(3, `duplicate id ${r.body?.id} !== original ${id1} — Layer 2 would break`);
    pass(3, `duplicate pin → same id ${id1}, duplicate:true (Layer 2 intact)`);
  }

  // 4 · POST a comment on that id → succeeds.
  {
    const body = { site: SITE, pin: id1, visitor: VISITOR, comment: "smoke: the hero heading is too heavy", turnstile: "x", hp: "" };
    const r = await commentCore(db, { origin: ORIGIN, ipHash: IPH, body, verifyTurnstile: async () => true });
    if (r.status !== 200) fail(4, `expected 200, got ${r.status} ${JSON.stringify(r.body)}`);
    pass(4, `comment attached to pin ${id1}`);
  }

  // 5 · GET changelog → the pin does NOT appear (status is 'new').
  {
    const r = await changelogCore(db, { site: SITE, origin: ORIGIN });
    const entries = r.body?.entries ?? [];
    const leaked = entries.some((e) => e.section === SECTION);
    if (r.status !== 200) fail(5, `status ${r.status}`);
    if (leaked) fail(5, "new pin appeared in public changelog — leak");
    pass(5, `changelog → ${entries.length} published entries, smoke pin correctly absent (status 'new')`);
  }

  // 6 · six login attempts for one ip_hash, then login → 429.
  {
    for (let i = 0; i < 6; i++) {
      await db.query("INSERT INTO admin_login_attempts (ip_hash) VALUES ($1)", [IPH_ADMIN]);
    }
    const r = await loginCore(db, {
      ipHash: IPH_ADMIN,
      body: { password: "irrelevant-rate-limit-short-circuits" },
      adminHash: hashPassword("throwaway"),
      sessionSecret: process.env.SESSION_SECRET ?? "x",
    });
    if (r.status !== 429) fail(6, `expected 429 after 6 attempts, got ${r.status}`);
    pass(6, "login rate limit → 429 after 6 attempts/hour");
  }
} catch (e) {
  failed = true;
  console.error(`\n${e.message}`);
} finally {
  // 7 · delete every row the smoke test created.
  const delPins = await db.query("DELETE FROM pins WHERE visitor_id = $1 RETURNING id", [VISITOR]);
  const delAttempts = await db.query("DELETE FROM admin_login_attempts WHERE ip_hash = $1 RETURNING id", [IPH_ADMIN]);
  console.log(`\n  ✓ 7. cleanup → removed ${delPins.length} pin row(s), ${delAttempts.length} login-attempt row(s)`);
}

console.log(failed ? "\nSMOKE: FAILED" : "\nSMOKE: ALL PASSED");
process.exit(failed ? 1 : 0);
