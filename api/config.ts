/**
 * GET /api/config?site=<id>  — public widget boot data (spec §5.1).
 *
 * Returns the per-site reason set and AGGREGATE COUNTS ONLY. It must never carry
 * pin contents or any identifier — the leak test (api/leak.test.ts) enforces the
 * response shape, and D5 depends on it.
 */

import type { SiteConfig, Reason } from "@shared/types";
import type { Db, ApiResult, ApiRequest, ApiResponse } from "./_lib.js";
import { result, send, originAllowed, corsHeaders, firstHeader, preflight } from "./_lib.js";
import { db } from "./_db.js";

interface SiteRow {
  id: string;
  origins: string[];
  reasons: Reason[];
}

export interface ConfigInput {
  readonly site: string;
  readonly origin: string | undefined;
}

export async function configCore(db: Db, input: ConfigInput): Promise<ApiResult> {
  const { site, origin } = input;
  if (!site) return result(400, { error: "site required" });

  const rows = await db.query<SiteRow>("SELECT id, origins, reasons FROM sites WHERE id = $1", [site]);
  const s = rows[0];
  if (!s) return result(404, { error: "unknown site" });

  // Origin allowlist — empty origins deny all (fail-closed), enforced by
  // originAllowed returning false for an empty array.
  if (!origin || !originAllowed(origin, s.origins)) return result(403, { error: "origin not allowed" });

  const countRows = await db.query<{ section: string; n: number }>(
    "SELECT section, count(*)::int AS n FROM pins WHERE site_id = $1 GROUP BY section",
    [site],
  );
  const counts: Record<string, number> = {};
  for (const r of countRows) counts[r.section] = Number(r.n);

  const body: SiteConfig = { site: s.id, reasons: s.reasons, counts };
  return result(200, body, {
    ...corsHeaders(origin),
    "cache-control": "s-maxage=300, stale-while-revalidate",
  });
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const origin = firstHeader(req.headers["origin"]);
  if (req.method === "OPTIONS") return send(res, preflight(origin));
  const site = firstHeader(req.query["site"]) ?? "";
  try {
    send(res, await configCore(db, { site, origin }));
  } catch {
    send(res, result(500, { error: "server error" }));
  }
}
