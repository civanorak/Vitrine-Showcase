/**
 * Admin auth contract — written before the endpoints (same discipline as the
 * leak test). The admin surface is the single key to every private critique, on a
 * public URL, behind one password (COUNCIL-REVIEW §6). Every one of these is a
 * door that must stay shut:
 *
 *   - a request with no session, a forged signature, or an expired token is 401;
 *   - the login endpoint is rate-limited, so scrypt is not the only thing between
 *     an attacker and unlimited guesses;
 *   - a missing ADMIN_PASSWORD_HASH is 503, never an open door;
 *   - publishing without a written response is 400 (a published complaint with no
 *     answer is not a changelog entry, D-D4);
 *   - an unknown status value is rejected rather than written.
 *
 * Cores are pure (db + input → ApiResult), so auth is exercised end-to-end with a
 * fake Db and hand-crafted cookies — no network, no live Postgres.
 */
import { describe, it, expect } from "vitest";
import type { Db, ApiRequest, ApiResponse } from "../_lib";
import { hashPassword, signSession } from "../_admin";
import { loginCore } from "./login";
import loginHandler from "./login";
import { pinsCore } from "./pins";
import { updateCore } from "./update";

const SECRET = "test-session-secret";
const DAY = 24 * 60 * 60 * 1000;

/** Fake Db routing by SQL text: count → a chosen number, insert/update → rows. */
function fakeDb(count = 0, rows: Record<string, unknown>[] = []): Db {
  return {
    query: async <T = Record<string, unknown>>(sql: string) => {
      if (/count\(/i.test(sql)) return [{ n: count }] as T[];
      if (/^\s*insert/i.test(sql)) return [] as T[];
      return rows as T[];
    },
  };
}

const validCookie = () => signSession(SECRET);
const expiredCookie = () => signSession(SECRET, Date.now() - 8 * DAY); // exp already passed
const forgedCookie = () => signSession("attacker-secret");            // wrong HMAC key

describe("admin session guard", () => {
  it("pins: no cookie → 401", async () => {
    const r = await pinsCore(fakeDb(), { session: undefined, sessionSecret: SECRET, site: "civanorak", filters: {} });
    expect(r.status).toBe(401);
  });

  it("update: no cookie → 401", async () => {
    const r = await updateCore(fakeDb(), { session: undefined, sessionSecret: SECRET, body: { id: 1, status: "dismissed" } });
    expect(r.status).toBe(401);
  });

  it("pins: forged signature → 401", async () => {
    const r = await pinsCore(fakeDb(), { session: forgedCookie(), sessionSecret: SECRET, site: "civanorak", filters: {} });
    expect(r.status).toBe(401);
  });

  it("update: forged signature → 401", async () => {
    const r = await updateCore(fakeDb(), { session: forgedCookie(), sessionSecret: SECRET, body: { id: 1, status: "dismissed" } });
    expect(r.status).toBe(401);
  });

  it("pins: expired cookie → 401", async () => {
    const r = await pinsCore(fakeDb(), { session: expiredCookie(), sessionSecret: SECRET, site: "civanorak", filters: {} });
    expect(r.status).toBe(401);
  });

  // Regression: pins.id is bigserial and the Neon HTTP driver returns bigint
  // columns as STRINGS. If the id is passed through unchanged, the dashboard sends
  // a string id to /api/admin/update, which rejects it as 400 "bad request" — the
  // whole triage silently breaks in prod. pinsCore must coerce id to a number.
  it("pins: bigint id from driver is coerced to a number", async () => {
    const r = await pinsCore(
      fakeDb(0, [{ id: "42", section: "hero", status: "new" }]),
      { session: validCookie(), sessionSecret: SECRET, site: "civanorak", filters: {} },
    );
    expect(r.status).toBe(200);
    const body = r.body as { pins: { id: unknown }[] };
    expect(body.pins[0]!.id).toBe(42);
    expect(typeof body.pins[0]!.id).toBe("number");
  });
});

describe("admin login", () => {
  it("6th attempt within the hour → 429", async () => {
    // Five attempts already recorded this hour for this ip_hash.
    const r = await loginCore(fakeDb(5), { ipHash: "iphash", body: { password: "whatever" }, adminHash: hashPassword("pw"), sessionSecret: SECRET });
    expect(r.status).toBe(429);
  });

  it("correct password → 200 + hardened Set-Cookie", async () => {
    const adminHash = hashPassword("correct horse");
    const r = await loginCore(fakeDb(0), { ipHash: "iphash", body: { password: "correct horse" }, adminHash, sessionSecret: SECRET });
    expect(r.status).toBe(200);
    const cookie = r.headers["set-cookie"] ?? "";
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Strict");
  });

  it("wrong password → 401 (no cookie)", async () => {
    const r = await loginCore(fakeDb(0), { ipHash: "iphash", body: { password: "nope" }, adminHash: hashPassword("pw"), sessionSecret: SECRET });
    expect(r.status).toBe(401);
    expect(r.headers["set-cookie"]).toBeUndefined();
  });

  it("ADMIN_PASSWORD_HASH unset → 503 (fail-closed, no default password)", async () => {
    const saved = { hash: process.env.ADMIN_PASSWORD_HASH, salt: process.env.IP_SALT, secret: process.env.SESSION_SECRET };
    delete process.env.ADMIN_PASSWORD_HASH;
    process.env.IP_SALT = "salt";
    process.env.SESSION_SECRET = SECRET;
    try {
      const cap = mockRes();
      await loginHandler(mockReq({ password: "x" }), cap.res);
      expect(cap.get().status).toBe(503);
    } finally {
      if (saved.hash === undefined) delete process.env.ADMIN_PASSWORD_HASH; else process.env.ADMIN_PASSWORD_HASH = saved.hash;
      if (saved.salt === undefined) delete process.env.IP_SALT; else process.env.IP_SALT = saved.salt;
      if (saved.secret === undefined) delete process.env.SESSION_SECRET; else process.env.SESSION_SECRET = saved.secret;
    }
  });
});

describe("admin update guards", () => {
  it("publish with empty response → 400", async () => {
    const r = await updateCore(fakeDb(0, [{ id: 1, status: "published" }]), { session: validCookie(), sessionSecret: SECRET, body: { id: 1, status: "published", response: "   " } });
    expect(r.status).toBe(400);
  });

  it("publish with a real response → 200", async () => {
    const r = await updateCore(fakeDb(0, [{ id: 1, status: "published" }]), { session: validCookie(), sessionSecret: SECRET, body: { id: 1, status: "published", response: "Fixed the heading weight." } });
    expect(r.status).toBe(200);
  });

  it("unknown status value → 400", async () => {
    const r = await updateCore(fakeDb(0, [{ id: 1 }]), { session: validCookie(), sessionSecret: SECRET, body: { id: 1, status: "deleted" } });
    expect(r.status).toBe(400);
  });

  it("update query contains CASE for resolved_at", async () => {
    let capturedSql = "";
    const db: Db = {
      query: async (sql) => {
        capturedSql = sql;
        return [{ id: 1, status: "published" }];
      }
    };
    await updateCore(db, { session: validCookie(), sessionSecret: SECRET, body: { id: 1, status: "published", response: "fixed" } });
    expect(capturedSql).toContain("resolved_at = CASE WHEN status = $1 THEN resolved_at ELSE");
  });
});

// --- minimal Vercel req/res doubles, only for the 503 adapter path ------------

function mockReq(body: unknown): ApiRequest {
  return { method: "POST", query: {}, headers: {}, body };
}

function mockRes(): { res: ApiResponse; get: () => { status: number; headers: Record<string, string>; body: unknown } } {
  let status = 0;
  let body: unknown;
  const headers: Record<string, string> = {};
  const res: ApiResponse = {
    status(code: number) { status = code; return res; },
    setHeader(k: string, v: string) { headers[k] = v; },
    json(b: unknown) { body = b; },
    end() {},
  };
  return { res, get: () => ({ status, headers, body }) };
}
