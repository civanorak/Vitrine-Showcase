/**
 * POST /api/admin/update  — triage a pin (spec §5.5).
 *
 * Session-cookie required. Body: { id, status, response?, commit_url? }.
 *
 * Guards, each one a settled decision:
 *   - status must be one of the schema's three values — anything else is 400,
 *     never written (a typo'd status would silently sink a pin out of the inbox).
 *   - publishing REQUIRES a non-empty response (D-D4): a published critique with
 *     no answer is just a complaint on the owner's own wall, which is the exact
 *     opposite of the product's promise.
 *   - resolved_at is set on dismiss and publish, and cleared on a return to 'new'.
 *   - published→dismissed is allowed: that is how a published entry is unpublished.
 */

import type { Db, ApiResult, ApiRequest, ApiResponse } from "../_lib.js";
import { result, send } from "../_lib.js";
import { verifySession, readCookie, SESSION_COOKIE } from "../_admin.js";
import { db } from "../_db.js";

const VALID_STATUS = new Set(["new", "dismissed", "published"]);

export interface UpdateInput {
  readonly session: string | undefined;
  readonly sessionSecret: string;
  readonly body: unknown; // { id, status, response?, commit_url? }
}

export async function updateCore(db: Db, input: UpdateInput): Promise<ApiResult> {
  if (!verifySession(input.session, input.sessionSecret)) return result(401, { error: "unauthorized" });

  const b = input.body as { id?: unknown; status?: unknown; response?: unknown; commit_url?: unknown } | null;
  if (!b || typeof b.id !== "number" || typeof b.status !== "string") {
    return result(400, { error: "bad request" });
  }
  if (!VALID_STATUS.has(b.status)) return result(400, { error: "unknown status" });

  const response = typeof b.response === "string" ? b.response : null;
  const commitUrl = typeof b.commit_url === "string" ? b.commit_url : null;

  // D-D4: a publish with no written response is not a changelog entry.
  if (b.status === "published" && (response === null || response.trim() === "")) {
    return result(400, { error: "publishing requires a response" });
  }

  const resolvedAt = b.status === "dismissed" || b.status === "published" ? "now()" : "null";
  const rows = await db.query<{ id: number; status: string }>(
    `UPDATE pins
        SET status = $1,
            response = COALESCE($2, response),
            commit_url = COALESCE($3, commit_url),
            resolved_at = CASE WHEN status = $1 THEN resolved_at ELSE ${resolvedAt} END
      WHERE id = $4
      RETURNING id, status`,
    [b.status, response, commitUrl, b.id],
  );

  if (rows.length === 0) return result(404, { error: "not found" });
  return result(200, { ok: true, id: b.id, status: b.status });
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== "POST") return send(res, result(405, { error: "method not allowed" }));

  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) return send(res, result(503, { error: "not configured" })); // §7.3

  try {
    const session = readCookie(req, SESSION_COOKIE);
    send(res, await updateCore(db, { session, sessionSecret, body: req.body }));
  } catch {
    send(res, result(500, { error: "server error" }));
  }
}
