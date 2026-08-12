/**
 * POST /api/pin  — create a pin (spec §5.2).
 *
 * The validation pipeline order is load-bearing, cheapest checks first:
 *   0. honeypot filled        → silent 200 (never teach the bot)
 *   1. body well-formed       → else 400
 *   2. site exists            → else 400   (needed for the origin allowlist)
 *   3. origin ∈ site.origins  → else 403
 *   4. reason ∈ site.reasons  → else 400
 *   5. rate limit ip_hash     → else 429   (loose: CGNAT shares IPs)
 *   6. INSERT … ON CONFLICT DO NOTHING (pins_once); conflict → 200 duplicate
 *
 * The honeypot check runs before any DB work — it costs nothing and short-cuts
 * dumb bots entirely. Everything else follows the spec order. A conflict is an
 * idempotent success, not an error, which is also what makes the outbox replay
 * on the client safe (widget/src/api.ts).
 */

import type { PinRequest } from "@shared/types";
import type { Db, ApiResult, ApiRequest, ApiResponse } from "./_lib.js";
import { result, send, originAllowed, corsHeaders, firstHeader, ipHash, clientIp, deviceClass, preflight } from "./_lib.js";
import { db } from "./_db.js";

const MAX_PINS_PER_HOUR = 30;

interface SiteRow { origins: string[]; reasons: { key: string }[] }

export interface PinInput {
  readonly origin: string | undefined;
  readonly ipHash: string;
  readonly body: unknown;
}

export async function pinCore(db: Db, input: PinInput): Promise<ApiResult> {
  const { origin, ipHash: iph } = input;
  const b = input.body as Partial<PinRequest> | null;

  // 0 · honeypot — silent success (no DB touched).
  if (b && typeof b.hp === "string" && b.hp !== "") return result(200, { ok: true });

  // 1 · shape.
  if (!b || typeof b.site !== "string" || typeof b.section !== "string"
        || typeof b.reason !== "string" || typeof b.visitor !== "string") {
    return result(400, { error: "bad request" });
  }

  // 2 · site.
  const s = (await db.query<SiteRow>("SELECT origins, reasons FROM sites WHERE id = $1", [b.site]))[0];
  if (!s) return result(400, { error: "unknown site" });

  // 3 · origin.
  if (!origin || !originAllowed(origin, s.origins)) return result(403, { error: "origin not allowed" });

  // 4 · reason ∈ configured set.
  if (!s.reasons.some((r) => r.key === b.reason)) return result(400, { error: "unknown reason" });

  const page = typeof b.page === "string" && b.page ? b.page : "/";
  const viewport = Number.isFinite(b.viewport) ? Number(b.viewport) : 0;
  const source = b.source === "seed" ? "seed" : "organic";

  // 5 · rate limit (loose, ip_hash based).
  const rl = (await db.query<{ n: number }>(
    "SELECT count(*)::int AS n FROM pins WHERE ip_hash = $1 AND created_at > now() - interval '1 hour'",
    [iph],
  ))[0];
  if (Number(rl?.n ?? 0) >= MAX_PINS_PER_HOUR) return result(429, { error: "rate limited" });

  // 6 · insert; conflict is idempotent success.
  const ins = await db.query<{ id: number }>(
    `INSERT INTO pins (site_id, page_path, section, reason, visitor_id, ip_hash, device, viewport_w, source)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (site_id, page_path, section, reason, visitor_id) DO NOTHING
     RETURNING id`,
    [b.site, page, b.section, b.reason, b.visitor, iph, deviceClass(viewport), viewport || null, source],
  );

  const cors = corsHeaders(origin);
  if (ins.length > 0) return result(201, { id: Number(ins[0]!.id) }, cors);

  // Conflict: the row already exists. Return its id (not just a bare flag) so a
  // returning visitor can still attach a Layer 2 comment to the pin they already
  // left. Without this, a re-tap could never reach an id and Layer 2 would be
  // permanently dead (widget review, CRITICAL 3).
  const existing = await db.query<{ id: number }>(
    "SELECT id FROM pins WHERE site_id = $1 AND page_path = $2 AND section = $3 AND reason = $4 AND visitor_id = $5",
    [b.site, page, b.section, b.reason, b.visitor],
  );
  const id = existing[0]?.id;
  if (id == null) return result(500, { error: "server error" }); // conflict without a row is impossible
  return result(200, { id: Number(id), duplicate: true }, cors);
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const origin = firstHeader(req.headers["origin"]);
  if (req.method === "OPTIONS") return send(res, preflight(origin));

  // Fail-closed: without IP_SALT we cannot hash the IP, so we refuse rather than
  // store or rate-limit on a raw or unsalted value (spec §7.3).
  const salt = process.env.IP_SALT;
  if (!salt) return send(res, result(503, { error: "not configured" }));

  try {
    const iph = ipHash(clientIp(req), salt);
    send(res, await pinCore(db, { origin, ipHash: iph, body: req.body }));
  } catch {
    send(res, result(500, { error: "server error" }));
  }
}
