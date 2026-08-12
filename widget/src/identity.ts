/**
 * Visitor identity — good-enough, never real.
 *
 * A random id in localStorage. It exists to stop accidental duplicates and to
 * make "one pin per section per reason" meaningful for an honest visitor. It is
 * NOT an authentication token and provides no abuse resistance: it is
 * client-minted and trivially forged. That is accepted (D10) — the DB unique
 * index gives integrity, not security.
 *
 * Two known leaks, both unfixable without logins and both deliberately
 * un-fixed:
 *   - Incognito / cleared storage mints a fresh id.
 *   - The LinkedIn in-app WebView may partition or discard storage per session,
 *     and Safari caps script-writable storage at 7 days. Both INFLATE distinct
 *     visitor counts.
 * Consequence for measurement: distinct visitor_id is the CEILING of the real
 * person count and distinct ip_hash is the FLOOR (CGNAT merges people). Report
 * the bracket, never a single number. See docs/COUNCIL-REVIEW.md §3.
 */

const KEY = "vitrin_vid";

/** RFC4122-shaped fallback for browsers without crypto.randomUUID (iOS < 15.4).
 *  Not cryptographically meaningful — nothing here depends on unpredictability. */
function fallbackId(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const hex = [...b].map((n) => n.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

let cached: string | null = null;

/**
 * Returns this browser's visitor id, creating one on first call.
 * Never throws: storage can be disabled, full, or partitioned. When it is
 * unavailable we fall back to an in-memory id so the visitor can still pin —
 * they simply lose dedupe for the session, which is the correct trade.
 */
export function visitorId(): string {
  if (cached) return cached;

  let id: string | null = null;
  try {
    id = localStorage.getItem(KEY);
  } catch {
    /* storage blocked — fall through */
  }

  if (!id) {
    id = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : fallbackId();
    try {
      localStorage.setItem(KEY, id);
    } catch {
      /* ephemeral for this session; acceptable */
    }
  }

  cached = id;
  return id;
}

/**
 * Local record of what this browser has already pinned, so a second tap shows
 * "zaten bıraktın" without a network round trip. The DB unique index remains
 * the actual guarantee; this is only a UX shortcut and may be stale.
 */
const PINNED = "vitrin_pinned";

function pinnedSet(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(PINNED) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

const pinKey = (page: string, section: string, reason: string) => `${page}|${section}|${reason}`;

export function hasPinned(page: string, section: string, reason: string): boolean {
  return pinnedSet().has(pinKey(page, section, reason));
}

export function rememberPin(page: string, section: string, reason: string): void {
  try {
    const set = pinnedSet();
    set.add(pinKey(page, section, reason));
    localStorage.setItem(PINNED, JSON.stringify([...set]));
  } catch {
    /* non-fatal */
  }
}

export function forgetPin(page: string, section: string, reason: string): void {
  try {
    const set = pinnedSet();
    set.delete(pinKey(page, section, reason));
    localStorage.setItem(PINNED, JSON.stringify([...set]));
  } catch {
    /* non-fatal */
  }
}
