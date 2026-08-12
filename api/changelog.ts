/**
 * GET /api/changelog?site=<id>  — the public wall (spec §5.4).
 *
 * Only status='published' rows, and only whitelisted fields. This is the single
 * most dangerous endpoint in the system: one careless `SELECT *` here publishes
 * private critique. Two guards, both tested (api/leak.test.ts):
 *   - the WHERE clause filters to published, and
 *   - toEntry() copies named fields only, so an errant row cannot leak.
 *
 * Fully public data (no identifiers, published-by-choice), so CORS is open —
 * unlike config/pin, which are origin-restricted.
 */

import type { Changelog, ChangelogEntry } from "@shared/types";
import type { Db, ApiResult, ApiRequest, ApiResponse } from "./_lib.js";
import { result, send, firstHeader } from "./_lib.js";
import { db } from "./_db.js";

interface PublishedRow {
  section: string;
  reason: string;
  comment: string | null;
  response: string;
  commit_url: string | null;
  resolved_at: string | Date | null;
}

/** Whitelist projection. The ONLY place a pin row becomes public — and it names
 *  every field explicitly, so nothing private can ride along. */
/** resolved_at is timestamptz; the Neon driver hands it back as a Date, not a
 *  string, so calling .slice on it directly throws and 500s the whole wall the
 *  moment the first row is published. Normalise through Date → ISO → YYYY-MM-DD,
 *  which is correct whether the driver returns a Date, an ISO string, or null. */
function isoDate(v: string | Date | null): string {
  if (!v) return "";
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

const toEntry = (r: PublishedRow): ChangelogEntry => ({
  section: r.section,
  reason: r.reason,
  comment: r.comment,
  response: r.response,
  commit_url: r.commit_url,
  date: isoDate(r.resolved_at),
});

export interface ChangelogInput {
  readonly site: string;
  readonly origin?: string | undefined;
}

export async function changelogCore(db: Db, input: ChangelogInput): Promise<ApiResult> {
  const { site } = input;
  if (!site) return result(400, { error: "site required" });

  const entries = await db.query<PublishedRow>(
    `SELECT section, reason, comment, response, commit_url, resolved_at
       FROM pins
      WHERE site_id = $1 AND status = 'published'
      ORDER BY resolved_at DESC
      LIMIT 50`,
    [site],
  );

  const totals = await db.query<{ received: number; applied: number }>(
    `SELECT count(*) FILTER (WHERE source = 'organic') AS received,
            count(*) FILTER (WHERE status = 'published') AS applied
       FROM pins WHERE site_id = $1`,
    [site],
  );
  const t = totals[0];

  const body: Changelog = {
    received: Number(t?.received ?? 0),
    applied: Number(t?.applied ?? 0),
    entries: entries.map(toEntry),
  };
  return result(200, body, {
    // Short edge cache: a publish must show up on the wall / in-context markers
    // quickly (the owner's demo and the "publish → live" promise), while still
    // absorbing a launch-day read burst — a 30s window collapses a spike onto one
    // cached copy. s-maxage=300 previously served a 5-min-stale wall right after a
    // publish, which read as "my published change is missing".
    "cache-control": "s-maxage=30, stale-while-revalidate=30",
    "access-control-allow-origin": "*",
  });
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const site = firstHeader(req.query["site"]) ?? "";
  try {
    send(res, await changelogCore(db, { site }));
  } catch {
    send(res, result(500, { error: "server error" }));
  }
}
