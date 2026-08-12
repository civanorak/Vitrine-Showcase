/**
 * Display helpers. Pure functions, no DOM — unit-testable in isolation.
 */

import type { Reason, DeviceClass } from "@shared/types";

/** Compact relative time: "just now", "4m", "3h", "2d", then an ISO date. */
export function relativeTime(iso: string, now: number = Date.now()): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  if (s < 7 * 86400) return `${Math.round(s / 86400)}d`;
  return iso.slice(0, 10);
}

/** Viewport class → glyph. The raw user-agent is never stored (D8), so device is
 *  the coarsest signal there is; that is deliberate, not a gap. */
export function deviceIcon(device: DeviceClass | null): string {
  switch (device) {
    case "phone": return "📱";
    case "tablet": return "▭";
    case "desktop": return "🖥";
    default: return "•";
  }
}

/** Build a key → "emoji label" lookup from the site's reason set. Falls back to
 *  the bare key when a pin references a reason the current set no longer lists. */
export function reasonMap(reasons: readonly Reason[]): (key: string) => string {
  const byKey = new Map(reasons.map((r) => [r.key, r] as const));
  return (key: string) => {
    const r = byKey.get(key);
    return r ? `${r.emoji} ${r.label}` : key;
  };
}
