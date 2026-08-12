/**
 * Network client for the widget.
 *
 * Design constraints, all downstream of "never cost the host anything and never
 * break their page":
 *
 *   - Layer 1 is optimistic. The UI confirms a pin the instant it is tapped; the
 *     POST happens in the background and may cold-start a serverless function
 *     (~200-800 ms). The visitor never waits on it (host-safe-widget §6).
 *   - Nothing here throws to the caller. A failed request is a queued request,
 *     not an exception — a dropped pin is acceptable, a thrown error is not.
 *   - Failed pins land in a small localStorage outbox and are retried on the next
 *     boot and whenever the browser comes back online. At-least-once delivery is
 *     fine because the DB's unique index (pins_once) makes a replay idempotent.
 *
 * The base URL is derived by index.ts from the widget's own <script src> — the
 * API lives on the same origin the bundle was served from — and passed in here.
 */

import type { SiteConfig, PinRequest, PinResponse, CommentRequest, Changelog } from "@shared/types";

const OUTBOX = "vitrin_outbox";
const TIMEOUT_MS = 8000;

const debug = (...a: unknown[]) => { if (__VITRIN_DEBUG__) console.warn("[vitrin]", ...a); };

/** fetch with a hard timeout, so a hung request can never wedge a retry loop. */
async function timedFetch(url: string, init: RequestInit): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

function readOutbox(): PinRequest[] {
  try {
    return JSON.parse(localStorage.getItem(OUTBOX) ?? "[]") as PinRequest[];
  } catch {
    return [];
  }
}

function writeOutbox(items: readonly PinRequest[]): void {
  try {
    localStorage.setItem(OUTBOX, JSON.stringify(items));
  } catch {
    /* storage full or blocked — the pin is simply lost, which is acceptable */
  }
}

/**
 * Outcome of a POST. Collapsing every failure to `null` (the old behaviour) meant
 * a permanently-failing request — a 400 for an invalid reason, a 403 for a
 * disallowed origin — was queued and retried on every page load forever. So we
 * classify instead:
 *   - network error / timeout / abort → RETRY
 *   - 429, 5xx                        → RETRY
 *   - any other 4xx                   → DROP  (can never succeed on replay)
 *   - 2xx                             → OK    (never queue, even duplicate:true)
 */
type Outcome<T> =
  | { kind: "ok"; value: T }
  | { kind: "retry" }
  | { kind: "drop" };

export interface Api {
  getConfig(site: string): Promise<SiteConfig | null>;
  /** Published changelog for the in-context "what changed here" view. Public
   *  (published-only, CORS-open) so it is safe to read from the host origin. */
  getChangelog(site: string, review?: boolean): Promise<Changelog | null>;
  sendPin(req: PinRequest): Promise<PinResponse | null>;
  sendComment(req: CommentRequest): Promise<boolean>;
  /** Fire-and-forget send for page-unload. Uses sendBeacon so a pin chosen inside
   *  the undo window survives the visitor navigating away mid-window. */
  beaconPin(req: PinRequest): void;
  flushOutbox(): void;
}

export function createApi(base: string): Api {
  const url = (path: string) => base.replace(/\/+$/, "") + path;

  async function post<T>(path: string, body: unknown): Promise<Outcome<T>> {
    let res: Response;
    try {
      res = await timedFetch(url(path), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch (e) {
      debug(`POST ${path} network error → retry`, e);
      return { kind: "retry" };
    }
    if (res.ok) {
      // 2xx is success even when the body is empty or unparsable — never requeue.
      try { return { kind: "ok", value: (await res.json()) as T }; }
      catch { return { kind: "ok", value: undefined as T }; }
    }
    if (res.status === 429 || res.status >= 500) {
      debug(`POST ${path} → ${res.status} (transient) → retry`);
      return { kind: "retry" };
    }
    debug(`POST ${path} → ${res.status} (permanent) → drop`);
    return { kind: "drop" };
  }

  function queue(req: PinRequest): void {
    const box = readOutbox();
    box.push(req);
    // Bounded so a permanently-offline session can't grow it without limit.
    writeOutbox(box.slice(-50));
  }

  async function sendPin(req: PinRequest): Promise<PinResponse | null> {
    const o = await post<PinResponse>("/api/pin", req);
    if (o.kind === "ok") return o.value;   // includes { id, duplicate:true }
    if (o.kind === "retry") queue(req);    // drop → never queue
    return null;
  }

  function beaconPin(req: PinRequest): void {
    try {
      const blob = new Blob([JSON.stringify(req)], { type: "application/json" });
      const ok = typeof navigator !== "undefined" && navigator.sendBeacon?.(url("/api/pin"), blob);
      if (!ok) queue(req); // beacon unavailable or refused → persist for next load
    } catch {
      queue(req);
    }
  }

  async function flushOutbox(): Promise<void> {
    const box = readOutbox();
    if (box.length === 0) return;
    const kept: PinRequest[] = [];
    for (const req of box) {
      const o = await post<PinResponse>("/api/pin", req);
      if (o.kind === "retry") kept.push(req); // ok or drop → remove from the box
    }
    writeOutbox(kept);
  }

  async function getConfig(site: string): Promise<SiteConfig | null> {
    try {
      const res = await timedFetch(url(`/api/config?site=${encodeURIComponent(site)}`), {
        method: "GET",
      });
      if (!res.ok) {
        debug(`GET /api/config → ${res.status}`);
        return null;
      }
      return (await res.json()) as SiteConfig;
    } catch (e) {
      debug("config failed", e);
      return null;
    }
  }

  async function getChangelog(site: string, review?: boolean): Promise<Changelog | null> {
    try {
      const t = review ? `&_t=${Date.now()}` : "";
      const res = await timedFetch(url(`/api/changelog?site=${encodeURIComponent(site)}${t}`), {
        method: "GET",
      });
      if (!res.ok) {
        debug(`GET /api/changelog → ${res.status}`);
        return null;
      }
      return (await res.json()) as Changelog;
    } catch (e) {
      debug("changelog failed", e);
      return null;
    }
  }

  async function sendComment(req: CommentRequest): Promise<boolean> {
    const o = await post<{ ok?: boolean }>("/api/comment", req);
    return o.kind === "ok";
  }

  return {
    getConfig,
    getChangelog,
    sendPin,
    sendComment,
    beaconPin,
    flushOutbox: () => { void flushOutbox(); },
  };
}
