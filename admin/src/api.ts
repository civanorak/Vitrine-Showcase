/**
 * Typed client for the three admin endpoints. Same-origin, so the signed session
 * cookie rides along automatically; `credentials: "include"` is stated anyway so
 * the intent survives a future move behind a different origin.
 *
 * Every call returns a discriminated result instead of throwing: the caller must
 * branch on `ok`, and a 401 is data (the session lapsed → show the login gate),
 * not an exception to swallow.
 */

import type { Pin, Reason, PinStatus } from "@shared/types";

export interface PinsData {
  readonly pins: readonly Pin[];
  readonly reasons: readonly Reason[];
}

export type Result<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly status: number; readonly error: string };

const BASE = "/api/admin";

async function parseError(res: Response): Promise<string> {
  try {
    const b = (await res.json()) as { error?: string };
    return b.error ?? `HTTP ${res.status}`;
  } catch {
    return `HTTP ${res.status}`;
  }
}

/** GET the full inbox + the site's reason labels. 401 → not signed in. */
export async function fetchPins(): Promise<Result<PinsData>> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/pins`, { credentials: "include" });
  } catch {
    return { ok: false, status: 0, error: "network error" };
  }
  if (!res.ok) return { ok: false, status: res.status, error: await parseError(res) };
  const body = (await res.json()) as { pins?: Pin[]; reasons?: Reason[] };
  return { ok: true, data: { pins: body.pins ?? [], reasons: body.reasons ?? [] } };
}

/** POST the password. 200 sets the cookie; 401 wrong; 429 rate-limited. */
export async function login(password: string): Promise<Result<null>> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/login`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password }),
    });
  } catch {
    return { ok: false, status: 0, error: "network error" };
  }
  if (!res.ok) return { ok: false, status: res.status, error: await parseError(res) };
  return { ok: true, data: null };
}

export interface UpdateInput {
  readonly id: number;
  readonly status: PinStatus;
  readonly response?: string;
  readonly commit_url?: string;
}

/** POST a status transition (+ optional response/commit draft). */
export async function updatePin(input: UpdateInput): Promise<Result<null>> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/update`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
  } catch {
    return { ok: false, status: 0, error: "network error" };
  }
  if (!res.ok) return { ok: false, status: res.status, error: await parseError(res) };
  return { ok: true, data: null };
}
