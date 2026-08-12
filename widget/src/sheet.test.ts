// @vitest-environment jsdom
/**
 * The deferred-send / undo path is the ONLY code in the project that can silently
 * lose a real pin, and it runs during the launch window when pins are scarcest.
 * Reading it is not verifying it — this exercises it.
 *
 * Everything network is mocked at the `Api` seam; no fetch, no sendBeacon. Timers
 * are faked so the ~4s undo window is driven deterministically instead of waited
 * on. `vi.resetModules` per test gives a fresh module-level `current` sheet handle
 * and a fresh identity cache; localStorage is cleared so the pinned-set starts
 * empty (except the one test that seeds it on purpose).
 */
import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from "vitest";
import type { SiteConfig, PinRequest, PinResponse } from "@shared/types";
import type { Anchor } from "./anchors";
import type { Api } from "./api";

/** Mirror of the private constant in sheet.ts; the undo window length. */
const DELAY_MS = 4000;

const CONFIG: SiteConfig = {
  site: "civanorak",
  reasons: [
    { key: "begendim", emoji: "👍", label: "beğendim" },
    { key: "yavas", emoji: "🐌", label: "yavaş" },
  ],
  counts: {},
};

const PAGE = "/";
// A single section element. Positions are read from it on demand (never stored),
// but this path exercises no geometry, so a bare detached element is enough.
const makeAnchor = (): Anchor => ({ id: "hero", label: "Merhaba", el: document.createElement("section") });

interface Harness {
  root: HTMLElement;
  api: {
    getConfig: Mock;
    sendPin: Mock;
    sendComment: Mock;
    beaconPin: Mock;
    flushOutbox: Mock;
  };
  identity: typeof import("./identity");
  openSheet: (a: Anchor) => void;
  reasonBtns: () => HTMLButtonElement[];
  reasonBtn: (key: string) => HTMLButtonElement;
  undoBtn: () => HTMLButtonElement;
  textarea: () => HTMLTextAreaElement;
  sendBtn: () => HTMLButtonElement;
}

/** Let queued microtasks (the async click handlers) settle. Independent of the
 *  fake timer clock, so it is safe to interleave with advanceTimersByTimeAsync. */
async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

async function setup(): Promise<Harness> {
  vi.resetModules();
  const identity = await import("./identity");
  const { createSheet } = await import("./sheet");

  const root = document.createElement("div");
  root.className = "vitrin-root";
  document.body.append(root);

  const api = {
    getConfig: vi.fn(async () => CONFIG),
    // Every send resolves to a real pin id, duplicate flagged, so the Layer 2
    // enablement path can be asserted without a live DB.
    sendPin: vi.fn(async (): Promise<PinResponse> => ({ id: 42, duplicate: true })),
    sendComment: vi.fn(async () => true),
    beaconPin: vi.fn(),
    flushOutbox: vi.fn(),
  };

  const openSheet = createSheet({
    root,
    config: CONFIG,
    api: api as unknown as Api,
    page: PAGE,
    source: "organic",
  });

  const reasonBtns = () => [...root.querySelectorAll<HTMLButtonElement>(".vitrin-reason")];
  const reasonBtn = (key: string) => {
    const idx = CONFIG.reasons.findIndex((r) => r.key === key);
    return reasonBtns()[idx]!;
  };

  return {
    root,
    api,
    identity,
    openSheet,
    reasonBtns,
    reasonBtn,
    undoBtn: () => root.querySelector<HTMLButtonElement>(".vitrin-undo-btn")!,
    textarea: () => root.querySelector<HTMLTextAreaElement>(".vitrin-textarea")!,
    sendBtn: () => root.querySelector<HTMLButtonElement>(".vitrin-send")!,
  };
}

describe("sheet · deferred-send / undo", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = "";
    localStorage.clear();
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it("does NOT send immediately when a reason is tapped (t=0)", async () => {
    const h = await setup();
    h.openSheet(makeAnchor());

    h.reasonBtn("begendim").click();
    await flush();

    // Confirmation is optimistic; the POST is still pending inside the window.
    expect(h.api.sendPin).not.toHaveBeenCalled();
    expect(h.root.querySelector(".vitrin-undo")?.hasAttribute("hidden")).toBe(false);
  });

  it("sends exactly once, with the right PinRequest, after the window elapses", async () => {
    const h = await setup();
    h.openSheet(makeAnchor());

    h.reasonBtn("begendim").click();
    await flush();
    await vi.advanceTimersByTimeAsync(DELAY_MS);

    expect(h.api.sendPin).toHaveBeenCalledTimes(1);
    const req = h.api.sendPin.mock.calls[0]![0] as PinRequest;
    expect(req).toMatchObject({
      site: "civanorak",
      page: PAGE,
      section: "hero",
      reason: "begendim",
      source: "organic",
      hp: "",
    });
    expect(typeof req.viewport).toBe("number");
  });

  it("'geri al' inside the window cancels the send and clears the pin", async () => {
    const h = await setup();
    const forget = vi.spyOn(h.identity, "forgetPin");
    h.openSheet(makeAnchor());

    const btn = h.reasonBtn("begendim");
    btn.click();
    await flush();

    h.undoBtn().click();
    await flush();
    // Let the window pass — the cancelled timer must not resurrect the send.
    await vi.advanceTimersByTimeAsync(DELAY_MS);

    expect(h.api.sendPin).not.toHaveBeenCalled();
    expect(forget).toHaveBeenCalledWith(PAGE, "hero", "begendim");
    expect(btn.getAttribute("aria-pressed")).toBe("false");
    expect(h.identity.hasPinned(PAGE, "hero", "begendim")).toBe(false);
  });

  it("pagehide inside the window beacons once and does not double-submit", async () => {
    const h = await setup();
    h.openSheet(makeAnchor());

    h.reasonBtn("begendim").click();
    await flush();

    window.dispatchEvent(new Event("pagehide"));
    await flush();
    await vi.advanceTimersByTimeAsync(DELAY_MS);

    expect(h.api.beaconPin).toHaveBeenCalledTimes(1);
    expect(h.api.beaconPin.mock.calls[0]![0]).toMatchObject({ section: "hero", reason: "begendim" });
    // The deferred timer was cleared on hide; no second delivery.
    expect(h.api.sendPin).not.toHaveBeenCalled();
  });

  it("visibilitychange→hidden behaves the same as pagehide", async () => {
    const h = await setup();
    h.openSheet(makeAnchor());

    h.reasonBtn("begendim").click();
    await flush();

    const spy = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    try {
      document.dispatchEvent(new Event("visibilitychange"));
      await flush();
      await vi.advanceTimersByTimeAsync(DELAY_MS);
    } finally {
      spy.mockRestore();
    }

    expect(h.api.beaconPin).toHaveBeenCalledTimes(1);
    expect(h.api.sendPin).not.toHaveBeenCalled();
  });

  it("a reason already in the pinned set still POSTs (idempotent) and enables Layer 2", async () => {
    const h = await setup();
    // Seed the local pinned set: this browser pinned begendim in a past session.
    h.identity.rememberPin(PAGE, "hero", "begendim");
    h.openSheet(makeAnchor());

    h.reasonBtn("begendim").click();
    await flush();

    // No undo window on an established pin — it POSTs immediately to fetch the id.
    expect(h.api.sendPin).toHaveBeenCalledTimes(1);

    // The returned duplicate id enables Layer 2: text becomes reachable and, once
    // a comment is typed, the send button un-disables.
    const text = h.textarea();
    expect(text.closest(".vitrin-text")?.hasAttribute("hidden")).toBe(false);
    text.value = "biraz yavaş yükleniyor";
    text.dispatchEvent(new Event("input"));
    await flush();
    expect(h.sendBtn().disabled).toBe(false);
  });
});
