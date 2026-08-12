/**
 * POST /api/comment  — attach Layer 2 free text to the visitor's OWN recent pin
 * (spec §5.3). This is where all Layer 2 spam defence concentrates (D6).
 *
 * Checks, in order:
 *   0. honeypot filled            → silent 200
 *   1. body well-formed, ≤280     → else 400
 *   2. site exists                → else 400
 *   3. origin ∈ site.origins      → else 403
 *   4. Turnstile token verified   → else 403   (posture set by the adapter, §7.3:
 *                                                secret set → verify; unset +
 *                                                ALLOW_UNVERIFIED_COMMENTS=1 → pass
 *                                                through (honeypot + rate limit only);
 *                                                unset + no flag → Layer 2 disabled)
 *   5. rate limit ip_hash ≤ 10/hr → else 429
 *   6. UPDATE only if the pin is this visitor's and < 15 min old → else 404
 *
 * Layer 2 updates the SAME pin rather than inserting a new row, so Layer 1 stays
 * a single fast insert and its latency budget is untouched.
 */

import type { CommentRequest } from "@shared/types";
import type { Db, ApiResult, ApiRequest, ApiResponse } from "./_lib.js";
import { result, send, originAllowed, corsHeaders, firstHeader, ipHash, clientIp, verifyTurnstile, preflight } from "./_lib.js";
import { db } from "./_db.js";

const MAX_COMMENT = 280;
const MAX_COMMENTS_PER_HOUR = 10;

interface SiteRow { origins: string[] }

export interface CommentInput {
  readonly origin: string | undefined;
  readonly ipHash: string;
  readonly body: unknown;
  /** Injected so the core stays testable and env-free. The adapter binds the
   *  real Turnstile verifier (or refuses at 503 when the secret is unset). */
  readonly verifyTurnstile: (token: string) => Promise<boolean>;
}

export async function commentCore(db: Db, input: CommentInput): Promise<ApiResult> {
  const { origin, ipHash: iph } = input;
  const b = input.body as Partial<CommentRequest> | null;

  // 0 · honeypot.
  if (b && typeof b.hp === "string" && b.hp !== "") return result(200, { ok: true });

  // 1 · shape + length.
  if (!b || typeof b.site !== "string" || typeof b.pin !== "number"
        || typeof b.visitor !== "string" || typeof b.comment !== "string"
        || typeof b.turnstile !== "string") {
    return result(400, { error: "bad request" });
  }
  const comment = b.comment.trim();
  if (comment.length === 0 || comment.length > MAX_COMMENT) return result(400, { error: "invalid comment" });

  // 2 · site.
  const s = (await db.query<SiteRow>("SELECT origins FROM sites WHERE id = $1", [b.site]))[0];
  if (!s) return result(400, { error: "unknown site" });

  // 3 · origin.
  if (!origin || !originAllowed(origin, s.origins)) return result(403, { error: "origin not allowed" });

  // 4 · Turnstile — never accept unverified free text.
  if (!(await input.verifyTurnstile(b.turnstile))) return result(403, { error: "verification failed" });

  // 5 · rate limit.
  const rl = (await db.query<{ n: number }>(
    "SELECT count(*)::int AS n FROM pins WHERE ip_hash = $1 AND comment IS NOT NULL AND created_at > now() - interval '1 hour'",
    [iph],
  ))[0];
  if (Number(rl?.n ?? 0) >= MAX_COMMENTS_PER_HOUR) return result(429, { error: "rate limited" });

  // 6 · ownership + 15-minute window, enforced in the WHERE clause so a forged
  // pin id or a stale attempt simply matches no row.
  const upd = await db.query<{ id: number }>(
    `UPDATE pins SET comment = $1
      WHERE id = $2 AND visitor_id = $3 AND site_id = $4
        AND created_at > now() - interval '15 minutes'
      RETURNING id`,
    [comment, b.pin, b.visitor, b.site],
  );
  if (upd.length === 0) return result(404, { error: "no matching pin" });

  return result(200, { ok: true }, corsHeaders(origin));
}

// True only when Layer 2 is deliberately opened without Turnstile. Computed at
// module load so the warning below fires once per cold start — the "logged
// loudly at boot" contract of spec §7.3 (see DECISIONS D-I3a). A weakened
// posture must never be the quiet default; only an explicit flag opens it.
const UNVERIFIED_COMMENTS_ALLOWED =
  !process.env.TURNSTILE_SECRET && process.env.ALLOW_UNVERIFIED_COMMENTS === "1";
if (UNVERIFIED_COMMENTS_ALLOWED) {
  // Config state only — never IP, salt, or comment bodies (§7.3 debug rule).
  console.warn(
    "[vitrin] Layer 2 ACCEPTING UNVERIFIED comments: TURNSTILE_SECRET unset and " +
    "ALLOW_UNVERIFIED_COMMENTS=1. Honeypot + rate limit only. Set TURNSTILE_SECRET " +
    "to restore verification (spec §7.3, DECISIONS D-I3a).",
  );
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const origin = firstHeader(req.headers["origin"]);
  if (req.method === "OPTIONS") return send(res, preflight(origin));

  const salt = process.env.IP_SALT;
  // Fail-closed on the IP salt regardless of Turnstile: without it we cannot
  // rate-limit safely, and the rate limit is a load-bearing Layer 2 defence (D6).
  if (!salt) return send(res, result(503, { error: "not configured" }));

  // Turnstile posture (spec §7.3):
  //   secret set                          → verify every token
  //   unset + ALLOW_UNVERIFIED_COMMENTS=1 → deliberate opt-out, verifier passes through
  //   unset + no flag                     → fail-closed, Layer 2 disabled (503)
  const turnstileSecret = process.env.TURNSTILE_SECRET;
  let verify: (token: string) => Promise<boolean>;
  if (turnstileSecret) {
    verify = (token) => verifyTurnstile(token, turnstileSecret, clientIp(req));
  } else if (UNVERIFIED_COMMENTS_ALLOWED) {
    verify = async () => true;
  } else {
    return send(res, result(503, { error: "not configured" }));
  }

  try {
    const iph = ipHash(clientIp(req), salt);
    send(res, await commentCore(db, {
      origin,
      ipHash: iph,
      body: req.body,
      verifyTurnstile: verify,
    }));
  } catch {
    send(res, result(500, { error: "server error" }));
  }
}
