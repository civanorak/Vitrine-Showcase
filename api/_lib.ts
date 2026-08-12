/**
 * Shared plumbing for the API functions. Kept dependency-free (crypto is Node
 * built-in) so it is trivially unit-testable and carries no bundle weight — the
 * budget in bundle-budget is the widget's; this code runs on the server.
 *
 * The design rule that shapes this file: every public endpoint is split into a
 * pure `core(db, input) -> ApiResult` function and a thin Vercel adapter. The
 * core never touches `req`/`res`/`process.env`; the adapter feeds it validated
 * inputs and writes the result. That split is what makes the mandatory leak test
 * (spec §10) possible without a live database.
 */

import { createHash } from "node:crypto";

// ---------------------------------------------------------------------------
// Database seam
// ---------------------------------------------------------------------------

/** The only surface the cores use to reach Postgres. `_db.ts` implements it for
 *  real; tests provide a fake. Keeping it this narrow is what lets the leak test
 *  drive the cores with hand-built rows. */
export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: readonly unknown[]): Promise<T[]>;
}

// ---------------------------------------------------------------------------
// Result + request/response shapes (a minimal subset of Vercel's types, so we
// don't take a dependency on @vercel/node just for two interfaces)
// ---------------------------------------------------------------------------

export interface ApiResult {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: unknown;
}

export interface ApiRequest {
  readonly method?: string;
  readonly query: Record<string, string | string[] | undefined>;
  readonly headers: Record<string, string | string[] | undefined>;
  readonly body: unknown;
  readonly socket?: { remoteAddress?: string };
}

export interface ApiResponse {
  status(code: number): ApiResponse;
  setHeader(key: string, value: string): void;
  json(body: unknown): void;
  end(): void;
}

export const result = (status: number, body: unknown, headers: Record<string, string> = {}): ApiResult =>
  ({ status, body, headers });

/** Writes an ApiResult to a Vercel response object. */
export function send(res: ApiResponse, r: ApiResult): void {
  for (const [k, v] of Object.entries(r.headers)) res.setHeader(k, v);
  res.status(r.status).json(r.body);
}

// ---------------------------------------------------------------------------
// CORS — restricted per-site to sites.origins. Empty origins deny ALL, never
// allow-any (fail-closed, spec §7.3).
// ---------------------------------------------------------------------------

export function originAllowed(origin: string | undefined, allowed: readonly string[]): boolean {
  if (!origin) return false;
  return allowed.includes(origin);
}

/** CORS headers for an allowed origin. Only ever called after originAllowed. */
export function corsHeaders(origin: string): Record<string, string> {
  return {
    "access-control-allow-origin": origin,
    "vary": "origin",
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type",
  };
}

export const firstHeader = (v: string | string[] | undefined): string | undefined =>
  Array.isArray(v) ? v[0] : v;

// ---------------------------------------------------------------------------
// IP hashing — raw IP never stored or logged (D8). sha256(ip + salt).
// ---------------------------------------------------------------------------

export function ipHash(ip: string, salt: string): string {
  return createHash("sha256").update(ip + salt).digest("hex");
}

/** Best-effort client IP from proxy headers. Vercel sets x-forwarded-for. */
export function clientIp(req: ApiRequest): string {
  const xff = firstHeader(req.headers["x-forwarded-for"]);
  if (xff) return xff.split(",")[0]!.trim();
  return req.socket?.remoteAddress ?? "0.0.0.0";
}

/** Coarse device class from viewport width — never the raw user-agent (schema
 *  note on pins.device: UA is identifying at small n). */
export function deviceClass(viewport: number): "phone" | "tablet" | "desktop" {
  if (viewport > 0 && viewport < 768) return "phone";
  if (viewport < 1024) return "tablet";
  return "desktop";
}

// ---------------------------------------------------------------------------
// Turnstile — Layer 2 only. Verified server-side; a client token is never
// trusted on its own. When the secret is unset the ADAPTER disables Layer 2
// entirely (fail-closed) and this is never called.
// ---------------------------------------------------------------------------

const TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export async function verifyTurnstile(token: string, secret: string, ip?: string): Promise<boolean> {
  if (!token) return false;
  try {
    const form = new URLSearchParams({ secret, response: token });
    if (ip) form.set("remoteip", ip);
    const res = await fetch(TURNSTILE_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form,
    });
    const json = (await res.json()) as { success?: boolean };
    return json.success === true;
  } catch {
    // Verification unreachable → treat as failure. Never accept unverified text.
    return false;
  }
}

/** OPTIONS preflight: echo the origin when present, otherwise deny. */
export function preflight(origin: string | undefined): ApiResult {
  if (!origin) return result(403, { error: "origin required" });
  return result(204, null, corsHeaders(origin));
}
