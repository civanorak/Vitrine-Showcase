/**
 * POST /api/admin/login  — password → signed session cookie (spec §5.5).
 *
 * This is the single most attacked endpoint in the system: one password, on a
 * public URL, guarding every private critique (COUNCIL-REVIEW §6). scrypt makes a
 * single guess expensive; it does nothing against *many* guesses. So the pipeline
 * is rate-limit FIRST, then verify:
 *   1. count this ip_hash's attempts in the last hour → ≥5 is 429 (never reaches
 *      the password check, so a locked-out attacker cannot even measure timing)
 *   2. record this attempt
 *   3. constant-time password verify → 401 on mismatch, no cookie
 *   4. sign a 7-day HttpOnly/Secure/SameSite=Strict session cookie
 *
 * Fail-closed (spec §7.3): the adapter refuses (503) when ADMIN_PASSWORD_HASH,
 * SESSION_SECRET, or IP_SALT is unset. There is never a default password and
 * never an unauthenticated path to a cookie.
 */

import type { Db, ApiResult, ApiRequest, ApiResponse } from "../_lib.js";
import { result, send, ipHash, clientIp } from "../_lib.js";
import { verifyPassword, signSession, sessionCookie } from "../_admin.js";
import { db } from "../_db.js";

/** Loose enough never to lock out the one legitimate operator, tight enough that
 *  online guessing is hopeless against a strong password. */
const MAX_ATTEMPTS_PER_HOUR = 5;

export interface LoginInput {
  readonly ipHash: string;
  readonly body: unknown;         // { password: string }
  readonly adminHash: string;     // ADMIN_PASSWORD_HASH — adapter guarantees non-empty
  readonly sessionSecret: string; // SESSION_SECRET — adapter guarantees non-empty
  readonly now?: number;
}

export async function loginCore(db: Db, input: LoginInput): Promise<ApiResult> {
  // 1 · rate limit, before any password work.
  const rl = (await db.query<{ n: number }>(
    "SELECT count(*)::int AS n FROM admin_login_attempts WHERE ip_hash = $1 AND created_at > now() - interval '1 hour'",
    [input.ipHash],
  ))[0];
  if (Number(rl?.n ?? 0) >= MAX_ATTEMPTS_PER_HOUR) return result(429, { error: "too many attempts" });

  // 2 · record this attempt (success or failure both count toward the window).
  await db.query("INSERT INTO admin_login_attempts (ip_hash) VALUES ($1)", [input.ipHash]);

  // 3 · verify, constant-time.
  const b = input.body as { password?: unknown } | null;
  const password = b && typeof b.password === "string" ? b.password : "";
  if (!password || !verifyPassword(password, input.adminHash)) {
    return result(401, { error: "invalid credentials" });
  }

  // 4 · issue the session.
  const token = signSession(input.sessionSecret, input.now);
  return result(200, { ok: true }, { "set-cookie": sessionCookie(token) });
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== "POST") return send(res, result(405, { error: "method not allowed" }));

  // Fail-closed: all three secrets must be present. Missing hash → 503 with no
  // default password; missing salt/secret → we cannot rate-limit or sign, so
  // refuse rather than run degraded (spec §7.3).
  const adminHash = process.env.ADMIN_PASSWORD_HASH;
  const salt = process.env.IP_SALT;
  const sessionSecret = process.env.SESSION_SECRET;
  if (!adminHash || !salt || !sessionSecret) return send(res, result(503, { error: "not configured" }));

  try {
    const iph = ipHash(clientIp(req), salt);
    send(res, await loginCore(db, { ipHash: iph, body: req.body, adminHash, sessionSecret }));
  } catch {
    send(res, result(500, { error: "server error" }));
  }
}
