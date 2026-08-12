/**
 * Admin auth primitives: password hashing, session cookies, cookie parsing.
 *
 * Zero dependencies — everything here is Node's built-in `crypto`. This repo is
 * public, so every dependency is supply-chain surface; the bundle-budget ethos
 * (judgement, not just the widget's byte limit) applies to the server too. That
 * is why password hashing is `scrypt`, not bcrypt: bcrypt would be a native dep,
 * scrypt ships with Node and is memory-hard, so it resists GPU cracking better.
 *
 * Two rules that are easy to get wrong and fatal if you do:
 *   - password comparison is `timingSafeEqual`, never `===`. `===` returns as
 *     soon as two bytes differ, and that timing difference leaks the hash one
 *     byte at a time.
 *   - the session cookie is signed (HMAC-SHA256 over SESSION_SECRET) and its
 *     signature is verified on every request. Cookie *presence* proves nothing;
 *     only a valid signature does.
 */

import { scryptSync, randomBytes, timingSafeEqual, createHmac } from "node:crypto";
import type { ApiRequest } from "./_lib.js";
import { firstHeader } from "./_lib.js";

// scrypt cost parameters. 128 * N * r ≈ 16 MB of memory per hash — deliberately
// expensive, and under Node's 32 MB default maxmem. Encoded into the stored
// string so a future cost bump stays verifiable against old hashes.
const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;

/** Produces a self-describing hash: `scrypt$N$r$p$saltHex$hashHex`. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, KEYLEN, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString("hex")}$${hash.toString("hex")}`;
}

/** Constant-time verify against a stored `scrypt$...` string. Any malformed or
 *  non-scrypt input is a refusal, never a throw — a bad env value must not 500. */
export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (!Number.isInteger(n) || !Number.isInteger(r) || !Number.isInteger(p)) return false;
  const salt = Buffer.from(parts[4]!, "hex");
  const expected = Buffer.from(parts[5]!, "hex");
  if (salt.length === 0 || expected.length === 0) return false;
  let actual: Buffer;
  try {
    actual = scryptSync(password, salt, expected.length, { N: n, r, p });
  } catch {
    return false;
  }
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// ---------------------------------------------------------------------------
// Session cookie — HMAC-signed, HttpOnly, Secure, SameSite=Strict, 7-day expiry.
// ---------------------------------------------------------------------------

export const SESSION_COOKIE = "vitrin_session";
const MAX_AGE_S = 7 * 24 * 60 * 60; // 604800

interface SessionPayload {
  readonly sub: "admin";
  readonly exp: number; // ms epoch
}

const b64url = (buf: Buffer): string => buf.toString("base64url");
const sign = (payload: string, secret: string): string =>
  b64url(createHmac("sha256", secret).update(payload).digest());

/** Signs a fresh session token. `now` is injectable so tests can mint expired ones. */
export function signSession(secret: string, now: number = Date.now()): string {
  const data: SessionPayload = { sub: "admin", exp: now + MAX_AGE_S * 1000 };
  const payload = b64url(Buffer.from(JSON.stringify(data)));
  return `${payload}.${sign(payload, secret)}`;
}

/** True only for a well-formed, correctly-signed, unexpired admin token. */
export function verifySession(token: string | undefined, secret: string, now: number = Date.now()): boolean {
  if (!token || !secret) return false;
  const dot = token.indexOf(".");
  if (dot <= 0) return false;
  const payload = token.slice(0, dot);
  const sig = Buffer.from(token.slice(dot + 1));
  const expected = Buffer.from(sign(payload, secret));
  // Constant-time, and length-guarded so timingSafeEqual never throws.
  if (sig.length !== expected.length || !timingSafeEqual(sig, expected)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as Partial<SessionPayload>;
    return data.sub === "admin" && typeof data.exp === "number" && data.exp > now;
  } catch {
    return false;
  }
}

/** The Set-Cookie value for a signed session. */
export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${MAX_AGE_S}`;
}

/** Reads one cookie value from the request's Cookie header. */
export function readCookie(req: ApiRequest, name: string): string | undefined {
  const raw = firstHeader(req.headers["cookie"]);
  if (!raw) return undefined;
  for (const part of raw.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return undefined;
}
