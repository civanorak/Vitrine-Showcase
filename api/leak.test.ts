/**
 * MANDATORY LEAK TEST (spec §10, D5).
 *
 * The one failure that would destroy the product: a `new` or `dismissed` pin, or
 * any visitor identifier, appearing in a public API response. `/api/changelog`
 * is one lazy `SELECT *` away from publishing private critique. This test is the
 * tripwire, and it is written BEFORE the endpoints on purpose.
 *
 * Two independent guarantees are asserted for every public path:
 *   1. the SQL only ever selects publishable rows (status='published'), and
 *   2. the serializer whitelists fields, so even a row that wrongly carries
 *      identifiers cannot leak them.
 * Belt and suspenders: either alone would be a single point of failure.
 */
import { describe, it, expect } from "vitest";
import type { Db } from "./_lib";
import { configCore } from "./config";
import { changelogCore } from "./changelog";
import { pinCore } from "./pin";
import { commentCore } from "./comment";
import { pinsCore } from "./admin/pins";
import { updateCore } from "./admin/update";
import { signSession } from "./_admin";

const ORIGIN = "https://civanorak.vercel.app";

/** Keys that must NEVER appear anywhere in a public response body. */
const FORBIDDEN = [
  "visitor_id", "visitor", "ip_hash", "ip", "user_agent",
  "device", "viewport_w", "viewport", "page_path",
  "status", "source", "created_at", "element_ref", "interaction", "site_id",
];

/** A pins row as it exists in the DB — deliberately fully populated with the
 *  private fields, so we can prove they don't survive serialization. */
const dirtyRow = (over: Record<string, unknown> = {}) => ({
  id: 42,
  site_id: "civanorak",
  page_path: "/",
  section: "hero",
  reason: "tasarim_zayif",
  comment: "Başlıklar fazla kalın.",
  response: "700'den 600'e çektim.",
  commit_url: "https://github.com/x/y/commit/abc",
  resolved_at: "2026-08-20T10:00:00Z",
  // private — must not leak:
  visitor_id: "uuid-secret",
  ip_hash: "deadbeef",
  device: "phone",
  viewport_w: 390,
  status: "published",
  source: "organic",
  created_at: "2026-08-19T00:00:00Z",
  ...over,
});

const siteRow = () => ({
  id: "civanorak",
  origins: [ORIGIN],
  reasons: [{ key: "tasarim_zayif", emoji: "🎨", label: "tasarım zayıf" }],
});

/** Fake Db that routes by SQL text and records every query it received. */
function fakeDb(routes: (sql: string) => Record<string, unknown>[]): Db & { seen: string[] } {
  const seen: string[] = [];
  return {
    seen,
    query: async <T = Record<string, unknown>>(sql: string) => {
      seen.push(sql);
      return routes(sql) as T[];
    },
  };
}

function deepKeys(v: unknown, acc: Set<string> = new Set()): Set<string> {
  if (Array.isArray(v)) v.forEach((x) => deepKeys(x, acc));
  else if (v && typeof v === "object") {
    for (const [k, val] of Object.entries(v)) { acc.add(k); deepKeys(val, acc); }
  }
  return acc;
}

const assertClean = (body: unknown) => {
  const keys = [...deepKeys(body)];
  for (const f of FORBIDDEN) expect(keys, `leaked "${f}" in ${JSON.stringify(body)}`).not.toContain(f);
};

describe("changelog is leak-proof", () => {
  const db = () => fakeDb((sql) =>
    /count\(/i.test(sql) ? [{ received: 63, applied: 11 }] : [dirtyRow()],
  );

  it("only ever selects published rows", async () => {
    const d = db();
    await changelogCore(d, { site: "civanorak", origin: ORIGIN });
    const entryQuery = d.seen.find((s) => /from\s+pins/i.test(s) && !/count\(/i.test(s)) ?? "";
    expect(entryQuery.toLowerCase()).toContain("published");
  });

  it("serializes only whitelisted fields, even from a dirty row", async () => {
    const r = await changelogCore(db(), { site: "civanorak", origin: ORIGIN });
    expect(r.status).toBe(200);
    assertClean(r.body);
    const body = r.body as { entries: Record<string, unknown>[] };
    expect(Object.keys(body.entries[0]!).sort()).toEqual(
      ["comment", "commit_url", "date", "reason", "response", "section"],
    );
  });

  // Regression: the Neon driver returns timestamptz as a Date, not a string.
  // toEntry used to call .slice on it directly, which threw and 500'd the wall the
  // instant the first row was published (an empty list never hit that path, so it
  // only broke in prod after a real publish).
  it("survives a Date resolved_at (driver type) → YYYY-MM-DD", async () => {
    const d = fakeDb((sql) =>
      /count\(/i.test(sql) ? [{ received: 1, applied: 1 }]
      : [dirtyRow({ resolved_at: new Date("2026-08-20T10:00:00Z") })]);
    const r = await changelogCore(d, { site: "civanorak", origin: ORIGIN });
    expect(r.status).toBe(200);
    const body = r.body as { entries: { date: string }[] };
    expect(body.entries[0]!.date).toBe("2026-08-20");
  });
});

describe("config exposes counts only, never contents", () => {
  const db = () => fakeDb((sql) =>
    /from\s+sites/i.test(sql) ? [siteRow()]
    : /count\(/i.test(sql) ? [{ section: "hero", n: 12 }, { section: "kimim", n: 3 }]
    : [],
  );

  it("returns site/reasons/counts and nothing else", async () => {
    const r = await configCore(db(), { site: "civanorak", origin: ORIGIN });
    expect(r.status).toBe(200);
    assertClean(r.body);
    expect(Object.keys(r.body as object).sort()).toEqual(["counts", "reasons", "site"]);
  });

  it("counts are numbers, not text", async () => {
    const r = await configCore(db(), { site: "civanorak", origin: ORIGIN });
    const { counts } = r.body as { counts: Record<string, unknown> };
    for (const v of Object.values(counts)) expect(typeof v).toBe("number");
  });
});

describe("pin/comment responses carry no identifiers", () => {
  const okDb = () => fakeDb((sql) =>
    /from\s+sites/i.test(sql) ? [siteRow()]
    : /count\(/i.test(sql) ? [{ n: 0 }]
    : /insert/i.test(sql) ? [{ id: 123 }]
    : [{ id: 123, created_at: "2026-08-20T10:00:00Z" }],
  );

  it("pin returns only an id (or duplicate flag)", async () => {
    const r = await pinCore(okDb(), {
      origin: ORIGIN,
      ipHash: "abc",
      body: { site: "civanorak", page: "/", section: "hero", reason: "tasarim_zayif", visitor: "v", viewport: 390, source: "organic", hp: "" },
    });
    assertClean(r.body);
    expect(Object.keys(r.body as object).every((k) => k === "id" || k === "duplicate")).toBe(true);
  });

  it("comment returns only an ok flag", async () => {
    const r = await commentCore(okDb(), {
      origin: ORIGIN,
      ipHash: "abc",
      body: { site: "civanorak", pin: 123, visitor: "v", comment: "kısa", turnstile: "t", hp: "" },
      verifyTurnstile: async () => true,
    });
    assertClean(r.body);
  });
});

describe("admin routes are shut without a valid session", () => {
  const SECRET = "leak-test-secret";
  const anyDb = () => fakeDb(() => [dirtyRow()]);

  it("admin/pins with no session never reaches pin data (401)", async () => {
    const r = await pinsCore(anyDb(), { session: undefined, sessionSecret: SECRET, site: "civanorak", filters: {} });
    expect(r.status).toBe(401);
    expect(r.body).not.toHaveProperty("pins");
  });

  it("admin/update with no session is refused before any write (401)", async () => {
    const r = await updateCore(anyDb(), { session: undefined, sessionSecret: SECRET, body: { id: 1, status: "published", response: "x" } });
    expect(r.status).toBe(401);
  });

  it("admin/pins selects an explicit column list that excludes ip_hash (never SELECT *)", async () => {
    // The response passes DB rows straight through — "full Pin rows" — so the only
    // thing standing between an authenticated read and a salted IP hash is the
    // SELECT projection. Postgres cannot return a column it was not asked for, so
    // asserting the query never names ip_hash (and is never `SELECT *`) proves the
    // response can never carry it (D8). Same mechanism as changelog's WHERE guard.
    const db = fakeDb(() => [dirtyRow()]);
    await pinsCore(db, { session: signSession(SECRET), sessionSecret: SECRET, site: "civanorak", filters: {} });
    const q = (db.seen.find((s) => /from\s+pins/i.test(s)) ?? "").toLowerCase();
    expect(q).not.toMatch(/select\s+\*/);
    expect(q).not.toContain("ip_hash");
    expect(q).not.toContain("ip_salt");
  });
});
