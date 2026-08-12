/**
 * The one place that talks to Postgres. Every core reaches the database only
 * through the `Db` seam (api/_lib.ts); this is the real implementation.
 *
 * Fail-closed connection rules (spec §7.3): a missing or non-TLS DATABASE_URL is
 * a refusal, never a fallback. A self-hoster who misconfigures the URL must get
 * an error, not a silent plaintext connection to their users' data.
 *
 * Transport is the Neon serverless driver's HTTP query function (COUNCIL-REVIEW
 * §5), not `pg` over TCP. Vercel Functions freeze rather than exit, so a TCP pool
 * would never call `pool.end()` — each frozen instance would pin its connections
 * open and a launch spike would exhaust Neon's connection limit exactly when
 * traffic peaks. HTTP is one-shot per query: no socket to leak, no handshake to
 * pay on every cold start. The client is built lazily on first query so importing
 * this module never does work at cold-start until a request needs it.
 */

import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import type { Db } from "./_lib";

let sql: NeonQueryFunction<false, false> | null = null;

function getSql(): NeonQueryFunction<false, false> {
  if (sql) return sql;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is unset — refusing to connect");
  if (!/sslmode=require/.test(url)) {
    throw new Error("DATABASE_URL must use sslmode=require — refusing to connect");
  }
  sql = neon(url);
  return sql;
}

export const db: Db = {
  async query<T = Record<string, unknown>>(sql: string, params: readonly unknown[] = []): Promise<T[]> {
    const rows = await getSql().query(sql, params as unknown[]);
    return rows as T[];
  },
};
