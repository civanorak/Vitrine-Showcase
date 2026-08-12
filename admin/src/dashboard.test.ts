/**
 * Unit tests for the dashboard's pure logic. The status classification is the one
 * piece of M4 that encodes a real decision — that a locked 3-status schema is bent
 * into Inbox/Worklist/Published via the presence of a response draft (see the
 * header of views.ts). If that mapping ever silently changes, these fail.
 */
import { describe, it, expect } from "vitest";
import type { Pin } from "@shared/types";
import { relativeTime, deviceIcon, reasonMap } from "./format";
import { isInbox, isWorklist, isPublished } from "./views";

const pin = (over: Partial<Pin>): Pin => ({
  id: 1, site_id: "civanorak", page_path: "/", section: "hero", reason: "anlamadim",
  comment: null, device: "phone", viewport_w: 390, source: "organic", status: "new",
  response: null, commit_url: null, created_at: new Date().toISOString(), resolved_at: null,
  ...over,
});

describe("status classification (locked 3-status schema → 3 buckets)", () => {
  it("new + no response → Inbox only", () => {
    const p = pin({ status: "new", response: null });
    expect([isInbox(p), isWorklist(p), isPublished(p)]).toEqual([true, false, false]);
  });

  it("new + a blank-whitespace response is still Inbox (not yet accepted)", () => {
    const p = pin({ status: "new", response: "   " });
    expect(isInbox(p)).toBe(true);
    expect(isWorklist(p)).toBe(false);
  });

  it("new + a real response draft → Worklist (accepted, being answered)", () => {
    const p = pin({ status: "new", response: "Tightened the hero copy." });
    expect([isInbox(p), isWorklist(p), isPublished(p)]).toEqual([false, true, false]);
  });

  it("published → Published only", () => {
    const p = pin({ status: "published", response: "Done." });
    expect([isInbox(p), isWorklist(p), isPublished(p)]).toEqual([false, false, true]);
  });

  it("dismissed → in no bucket (hidden)", () => {
    const p = pin({ status: "dismissed" });
    expect([isInbox(p), isWorklist(p), isPublished(p)]).toEqual([false, false, false]);
  });
});

describe("relativeTime", () => {
  const now = Date.parse("2026-08-09T12:00:00Z");
  it("under 45s reads 'just now'", () => {
    expect(relativeTime("2026-08-09T11:59:30Z", now)).toBe("just now");
  });
  it("minutes, hours, days", () => {
    expect(relativeTime("2026-08-09T11:30:00Z", now)).toBe("30m");
    expect(relativeTime("2026-08-09T09:00:00Z", now)).toBe("3h");
    expect(relativeTime("2026-08-07T12:00:00Z", now)).toBe("2d");
  });
  it("beyond a week falls back to an ISO date", () => {
    expect(relativeTime("2026-07-01T12:00:00Z", now)).toBe("2026-07-01");
  });
});

describe("deviceIcon + reasonMap", () => {
  it("maps device classes and null", () => {
    expect(deviceIcon("phone")).toBe("📱");
    expect(deviceIcon(null)).toBe("•");
  });
  it("reasonMap renders emoji+label, falls back to bare key", () => {
    const label = reasonMap([{ key: "anlamadim", emoji: "🤔", label: "anlamadım" }]);
    expect(label("anlamadim")).toBe("🤔 anlamadım");
    expect(label("gone")).toBe("gone");
  });
});
