/**
 * GET /api/admin/pins  — the triage inbox (spec §5.5).
 *
 * Session-cookie required, and the signature is verified on every request — a
 * present-but-unsigned cookie is not a session. Optional filters: status,
 * section, source. Newest-first.
 *
 * The projection is an explicit whitelist that OMITS ip_hash. An authenticated
 * owner may see the full critique, but the salted IP hash is the one field whose
 * exposure would let anyone who ever gets this response start re-identifying
 * pinners (D8). The leak test asserts ip_hash never appears here.
 */

import type { Db, ApiResult, ApiRequest, ApiResponse } from "../_lib.js";
import { result, send, firstHeader } from "../_lib.js";
import { verifySession, readCookie, SESSION_COOKIE } from "../_admin.js";
import { db } from "../_db.js";

export interface PinsFilters {
  readonly status?: string | undefined;
  readonly section?: string | undefined;
  readonly source?: string | undefined;
}

export interface PinsInput {
  readonly session: string | undefined;
  readonly sessionSecret: string;
  /** Which site's reason labels to return. Taken from the request (?site=), not
   *  from the returned pins — an empty inbox has no row to derive it from. The
   *  handler defaults it to 'civanorak' (Phase A's single tenant, D2). */
  readonly site: string;
  readonly filters: PinsFilters;
}

/** Reason emoji/label live in `sites.reasons` (jsonb), not in the pins table, so
 *  the dashboard can render a reason as "🎨 tasarım zayıf" instead of a bare key.
 *  Shipping them here — on an already-authenticated call the dashboard makes on
 *  load — is what keeps `sites.reasons` the single source of truth: a hardcoded
 *  map in the frontend would fight D-reasons (labels change with one DB row, no
 *  deploy). The site is taken from the request (?site=, default 'civanorak'), so
 *  an empty inbox still labels correctly on its very first load. */
interface ReasonRow { key: string; emoji: string; label: string }

// Every column except ip_hash — the deliberate omission (D8). Named explicitly so
// a schema addition can never silently start leaking through a `SELECT *`.
const COLUMNS =
  "id, site_id, page_path, section, reason, comment, element_ref, interaction, " +
  "visitor_id, device, viewport_w, source, status, response, commit_url, created_at, resolved_at";

export async function pinsCore(db: Db, input: PinsInput): Promise<ApiResult> {
  if (!verifySession(input.session, input.sessionSecret)) return result(401, { error: "unauthorized" });

  const clauses: string[] = [];
  const params: unknown[] = [];
  const add = (col: string, val: string | undefined) => {
    if (!val) return;
    params.push(val);
    clauses.push(`${col} = $${params.length}`);
  };
  add("status", input.filters.status);
  add("section", input.filters.section);
  add("source", input.filters.source);

  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const rows = await db.query<Record<string, unknown>>(
    `SELECT ${COLUMNS} FROM pins ${where} ORDER BY created_at DESC LIMIT 500`,
    params,
  );

  // Reason labels for the dashboard, scoped to the site named in the request
  // (input.site), NOT derived from the returned rows: a row-derived site leaves
  // the first-ever load — an empty inbox with no rows — unlabelled, which is
  // exactly the bug this replaced. An explicit site is still D2-safe: it names
  // one tenant rather than guessing "first by id".
  // Best-effort: a failure to read them must never blank the inbox.
  let reasons: ReasonRow[] = [];
  try {
    const sr = await db.query<{ reasons: ReasonRow[] }>("SELECT reasons FROM sites WHERE id = $1", [input.site]);
    if (Array.isArray(sr[0]?.reasons)) reasons = sr[0]!.reasons;
  } catch { /* degraded: keys render without emoji/label */ }

  // pins.id is bigserial; the Neon HTTP driver returns bigint columns as strings.
  // Coerce to Number so it matches the Pin.id contract and the dashboard sends a
  // numeric id back to /api/admin/update (which rejects a string id as 400). This
  // mirrors what api/pin.ts already does on its own RETURNING id. Pin ids are far
  // below Number.MAX_SAFE_INTEGER, so the conversion is lossless.
  const pins = rows.map((r) => ({ ...r, id: Number(r["id"]) }));
  return result(200, { pins, reasons });
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== "GET") return send(res, result(405, { error: "method not allowed" }));

  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) return send(res, result(503, { error: "not configured" })); // §7.3

  try {
    const session = readCookie(req, SESSION_COOKIE);
    send(res, await pinsCore(db, {
      session,
      sessionSecret,
      site: firstHeader(req.query["site"]) ?? "civanorak",
      filters: {
        status: firstHeader(req.query["status"]),
        section: firstHeader(req.query["section"]),
        source: firstHeader(req.query["source"]),
      },
    }));
  } catch {
    send(res, result(500, { error: "server error" }));
  }
}
