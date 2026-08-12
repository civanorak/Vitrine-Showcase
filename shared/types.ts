/**
 * Shared contract between widget/, api/ and admin/.
 * Mirrors db/schema.sql. Change both together, or neither.
 */

// ---------------------------------------------------------------------------
// Site configuration (GET /api/config)
// ---------------------------------------------------------------------------

/** One entry of the closed reason set. Configured per site in `sites.reasons`,
 *  so labels change without a deploy. Constraint: 4-6 items, >=1 positive. */
export interface Reason {
  readonly key: string;    // 'anlamadim' — stored in pins.reason
  readonly emoji: string;  // '🤔'
  readonly label: string;  // 'anlamadım'
}

export interface SiteConfig {
  readonly site: string;
  readonly reasons: readonly Reason[];
  /** Aggregate counts per section id. Counts ONLY — pin contents are never
   *  exposed to a visitor (D5). If this object ever carries text, D5 is broken. */
  readonly counts: Readonly<Record<string, number>>;
}

// ---------------------------------------------------------------------------
// Pins
// ---------------------------------------------------------------------------

export type PinStatus = "new" | "dismissed" | "published";

/** Device CLASS only. The raw user-agent string is deliberately never stored:
 *  at small n it re-identifies people who were promised anonymity. */
export type DeviceClass = "phone" | "tablet" | "desktop";

/** Seeded pins (?review=1) must not count toward the Phase A gate. */
export type PinSource = "organic" | "seed";

/** What the widget sends. Deliberately minimal — this list is published to host
 *  site owners as the exhaustive "what leaves your page" disclosure (spec §7.1). */
export interface PinRequest {
  readonly site: string;
  readonly page: string;      // location.pathname
  readonly section: string;   // 'hero' | 'systems/orkestra'
  readonly sectionLabel?: string; // heading text, so a rename doesn't orphan the pin
  readonly reason: string;    // key from SiteConfig.reasons
  readonly visitor: string;   // uuid from localStorage
  readonly viewport: number;
  readonly source: PinSource;
  readonly hp: string;        // honeypot — must be empty; non-empty = silent drop
}

export interface PinResponse {
  /** Always present, including on the duplicate path: a returning visitor needs
   *  the existing pin's id to attach a Layer 2 comment to it. */
  readonly id: number;
  /** true when pins_once rejected the insert. Idempotent success, not an error. */
  readonly duplicate?: boolean;
}

export interface CommentRequest {
  readonly site: string;
  readonly pin: number;
  readonly visitor: string;
  readonly comment: string;   // <= 280 chars
  readonly turnstile: string; // token; when Turnstile fails to load, Layer 2 is
                              // disabled rather than accepting unverified text
  readonly hp: string;
}

/** Full row — admin dashboard only. Must never be reachable from a public route. */
export interface Pin {
  readonly id: number;
  readonly site_id: string;
  readonly page_path: string;
  readonly section: string;
  readonly reason: string;
  readonly comment: string | null;
  readonly device: DeviceClass | null;
  readonly viewport_w: number | null;
  readonly source: PinSource;
  readonly status: PinStatus;
  readonly response: string | null;
  readonly commit_url: string | null;
  readonly created_at: string;
  readonly resolved_at: string | null;
}

// ---------------------------------------------------------------------------
// Public changelog (GET /api/changelog)
// ---------------------------------------------------------------------------

/** Published entries only. No visitor identifier of any kind may appear here. */
export interface ChangelogEntry {
  readonly section: string;
  readonly reason: string;
  readonly comment: string | null;
  readonly response: string;   // never empty — publishing requires it
  readonly commit_url: string | null;
  readonly date: string;
}

export interface Changelog {
  readonly received: number;   // organic only
  readonly applied: number;
  readonly entries: readonly ChangelogEntry[];
}
