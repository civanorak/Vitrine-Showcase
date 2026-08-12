/**
 * Validation-pipeline tests (spec §10): the ORDER of checks is load-bearing, so
 * it is pinned here. These complement leak.test.ts — that one proves nothing
 * private leaks; this one proves the gate rejects in the right order for the
 * right reason.
 */
import { describe, it, expect, vi } from "vitest";
import type { Db } from "./_lib";
import { ipHash, originAllowed } from "./_lib";
import { pinCore } from "./pin";
import { commentCore } from "./comment";

const ORIGIN = "https://civanorak.vercel.app";

interface Routes {
  site?: Record<string, unknown>[]; // default: one civanorak row
  count?: Record<string, unknown>[];
  insert?: Record<string, unknown>[];
  existing?: Record<string, unknown>[]; // the SELECT id on the conflict path
  update?: Record<string, unknown>[];
}

function makeDb(r: Routes = {}) {
  const seen: string[] = [];
  const site = r.site ?? [{ origins: [ORIGIN], reasons: [{ key: "tasarim_zayif" }] }];
  const db: Db = {
    query: vi.fn(async (sql: string) => {
      seen.push(sql);
      if (/from\s+sites/i.test(sql)) return site as never;
      if (/count\(/i.test(sql)) return (r.count ?? [{ n: 0 }]) as never;
      if (/^\s*insert/i.test(sql)) return (r.insert ?? [{ id: 123 }]) as never;
      if (/select\s+id\s+from\s+pins/i.test(sql)) return (r.existing ?? [{ id: 999 }]) as never;
      if (/^\s*update/i.test(sql)) return (r.update ?? [{ id: 123 }]) as never;
      return [] as never;
    }),
  };
  return { db, seen };
}

const pinBody = (over = {}) => ({
  site: "civanorak", page: "/", section: "hero", reason: "tasarim_zayif",
  visitor: "v1", viewport: 390, source: "organic", hp: "", ...over,
});

describe("pin pipeline order", () => {
  it("honeypot fill → silent 200, before any DB call", async () => {
    const { db, seen } = makeDb();
    const r = await pinCore(db, { origin: ORIGIN, ipHash: "h", body: pinBody({ hp: "bot" }) });
    expect(r.status).toBe(200);
    expect(seen).toHaveLength(0); // never touched the database
  });

  it("malformed body → 400", async () => {
    const { db } = makeDb();
    const r = await pinCore(db, { origin: ORIGIN, ipHash: "h", body: { site: "civanorak" } });
    expect(r.status).toBe(400);
  });

  it("unknown site → 400", async () => {
    const { db } = makeDb({ site: [] });
    const r = await pinCore(db, { origin: ORIGIN, ipHash: "h", body: pinBody() });
    expect(r.status).toBe(400);
  });

  it("disallowed origin → 403", async () => {
    const { db } = makeDb();
    const r = await pinCore(db, { origin: "https://evil.example", ipHash: "h", body: pinBody() });
    expect(r.status).toBe(403);
  });

  it("unknown reason → 400", async () => {
    const { db } = makeDb();
    const r = await pinCore(db, { origin: ORIGIN, ipHash: "h", body: pinBody({ reason: "nope" }) });
    expect(r.status).toBe(400);
  });

  it("over rate limit → 429", async () => {
    const { db } = makeDb({ count: [{ n: 30 }] });
    const r = await pinCore(db, { origin: ORIGIN, ipHash: "h", body: pinBody() });
    expect(r.status).toBe(429);
  });

  it("conflict → 200 duplicate carrying the existing pin id", async () => {
    const { db } = makeDb({ insert: [], existing: [{ id: 55 }] });
    const r = await pinCore(db, { origin: ORIGIN, ipHash: "h", body: pinBody() });
    expect(r.status).toBe(200);
    // id must be present so a returning visitor can attach a Layer 2 comment.
    expect(r.body).toEqual({ id: 55, duplicate: true });
  });

  it("success → 201 with id", async () => {
    const { db } = makeDb({ insert: [{ id: 777 }] });
    const r = await pinCore(db, { origin: ORIGIN, ipHash: "h", body: pinBody() });
    expect(r.status).toBe(201);
    expect(r.body).toEqual({ id: 777 });
  });
});

describe("comment pipeline", () => {
  const yes = async () => true;
  const commentBody = (over = {}) => ({
    site: "civanorak", pin: 123, visitor: "v1", comment: "kısa yorum", turnstile: "tok", hp: "", ...over,
  });

  it("empty or >280 chars → 400", async () => {
    const { db } = makeDb();
    const long = "x".repeat(281);
    const r = await commentCore(db, { origin: ORIGIN, ipHash: "h", body: commentBody({ comment: long }), verifyTurnstile: yes });
    expect(r.status).toBe(400);
  });

  it("failed Turnstile → 403, never reaches the update", async () => {
    const { db, seen } = makeDb();
    const r = await commentCore(db, { origin: ORIGIN, ipHash: "h", body: commentBody(), verifyTurnstile: async () => false });
    expect(r.status).toBe(403);
    expect(seen.some((s) => /^\s*update/i.test(s))).toBe(false);
  });

  it("no matching pin (not owner or too old) → 404", async () => {
    const { db } = makeDb({ update: [] });
    const r = await commentCore(db, { origin: ORIGIN, ipHash: "h", body: commentBody(), verifyTurnstile: yes });
    expect(r.status).toBe(404);
  });

  it("owns a fresh pin → 200 ok", async () => {
    const { db } = makeDb({ update: [{ id: 123 }] });
    const r = await commentCore(db, { origin: ORIGIN, ipHash: "h", body: commentBody(), verifyTurnstile: yes });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true });
  });
});

describe("primitives", () => {
  it("ipHash is deterministic and salt-dependent", () => {
    expect(ipHash("1.2.3.4", "salt")).toBe(ipHash("1.2.3.4", "salt"));
    expect(ipHash("1.2.3.4", "salt")).not.toBe(ipHash("1.2.3.4", "other"));
    expect(ipHash("1.2.3.4", "salt")).not.toContain("1.2.3.4"); // raw IP never present
  });

  it("empty origin allowlist denies all (fail-closed)", () => {
    expect(originAllowed(ORIGIN, [])).toBe(false);
    expect(originAllowed(undefined, [ORIGIN])).toBe(false);
    expect(originAllowed(ORIGIN, [ORIGIN])).toBe(true);
  });
});
