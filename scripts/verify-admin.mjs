/**
 * One-off M4 verification: proves the dev harness serves the real authenticated
 * data path from Neon, without needing the dashboard password.
 *
 * The password is a scrypt hash we can't reverse, but the session cookie is just
 * an HMAC over SESSION_SECRET — which this script loads the same way the harness
 * does — so we can mint a valid session and exercise GET /api/admin/pins exactly
 * as a signed-in browser would. Checks: no cookie → 401, minted cookie → 200 with
 * a pins array and the site's reason set injected (the M4 addition to pins.ts).
 *
 * Assumes the harness is already listening on :8787 (`npm run dev:admin`).
 */
import fs from "node:fs";

for (const line of fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n")) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}
const { signSession, SESSION_COOKIE } = await import("../api/_admin.ts");

const BASE = "http://localhost:8787/api/admin";
let failed = false;
const check = (cond, msg) => { console.log(`  ${cond ? "✓" : "✗"} ${msg}`); if (!cond) failed = true; };

// 1 · no cookie → 401
const noAuth = await fetch(`${BASE}/pins`);
check(noAuth.status === 401, `no cookie → 401 (got ${noAuth.status})`);

// 2 · minted valid session → 200 with pins + reasons
const cookie = `${SESSION_COOKIE}=${signSession(process.env.SESSION_SECRET)}`;
const authed = await fetch(`${BASE}/pins`, { headers: { cookie } });
check(authed.status === 200, `signed cookie → 200 (got ${authed.status})`);
const body = await authed.json();
const nPins = body.pins?.length ?? 0;
check(Array.isArray(body.pins), `response carries a pins array (${nPins} rows)`);
// Reasons are scoped to the shown pins' site, so an empty inbox legitimately
// yields none. Only assert the injected set when there are pins to label.
if (nPins > 0) {
  check(Array.isArray(body.reasons) && body.reasons.length >= 4,
    `reason set injected from the pins' site (${body.reasons?.length ?? 0} reasons)`);
  check(body.reasons.every((r) => r.key && r.emoji && r.label), "each reason has key/emoji/label");
} else {
  check(Array.isArray(body.reasons), `reasons is an array (empty inbox → scoped to shown pins, ${body.reasons?.length ?? 0})`);
}
// ip_hash must never appear (D8) — the leak test asserts this too, re-checked live.
const leaked = (body.pins ?? []).some((p) => "ip_hash" in p);
check(!leaked, "no pin row carries ip_hash (D8)");

console.log(failed ? "\nVERIFY: FAILED" : "\nVERIFY: ALL PASSED");
process.exit(failed ? 1 : 0);
