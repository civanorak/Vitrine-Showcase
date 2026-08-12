/**
 * The input sheet — the two-layer critique flow (spec §4.4).
 *
 *   LAYER 1 · reason sheet   one tap, closed set from config, zero friction.
 *                            Confirmed optimistically the instant a reason is
 *                            tapped; the POST is deferred by DELAY_MS so a mis-tap
 *                            can be undone ("geri al") before anything is sent.
 *   LAYER 2 · optional text  <=280 chars, honeypot + (later) Turnstile. All spam
 *                            defence lives here and nowhere earlier (D6).
 *
 * Layer 2 updates the SAME pin's comment rather than creating a second row, so
 * Layer 1 latency stays at zero. That is why the send button is only enabled once
 * Layer 1 has returned a real pin id from the server.
 *
 * Accessibility (host-safe-widget §8): focus is trapped while open, Esc closes,
 * focus is restored to whatever the visitor was on before, and every control is a
 * real <button>/<textarea> with an accessible name.
 */

import type { SiteConfig, Reason, PinRequest, CommentRequest } from "@shared/types";
import type { Anchor } from "./anchors";
import type { Api } from "./api";
import { visitorId, hasPinned, rememberPin, forgetPin } from "./identity";

const MAX_COMMENT = 280;
/** How long a fresh Layer 1 pin waits before its POST fires, during which it can
 *  be undone. Confirmation is instant; only the network call is deferred. */
const DELAY_MS = 4000;

export interface SheetContext {
  readonly root: HTMLElement;
  readonly config: SiteConfig;
  readonly api: Api;
  readonly page: string;
  readonly source: PinRequest["source"];
}

/** Minimal hyperscript helper — cheaper in bytes than repeated createElement. */
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<Record<string, string>> = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k === "class") node.className = v;
    else node.setAttribute(k, v);
  }
  for (const kid of kids) node.append(kid);
  return node;
}

const FOCUSABLE = 'button, [href], textarea, input:not([type="hidden"]), [tabindex]:not([tabindex="-1"])';

export function createSheet(ctx: SheetContext) {
  /**
   * Opens the sheet for one section. Returns nothing; everything is torn down on
   * close. Only one sheet is open at a time — a second open closes the first.
   */
  return function openSheet(anchor: Anchor): void {
    current?.(); // close any previously open sheet — never stack them

    const restoreTo = document.activeElement as HTMLElement | null;
    const vid = visitorId();

    const backdrop = h("div", { class: "vitrin-backdrop", role: "dialog", "aria-modal": "true", "aria-label": `Geri bildirim: ${anchor.label}` });
    const sheet = h("div", { class: "vitrin-sheet" });
    backdrop.append(sheet);

    // --- header --------------------------------------------------------------
    const title = h("div", { class: "vitrin-sheet-title" }, anchor.label);
    const closeBtn = h("button", { class: "vitrin-close", type: "button", "aria-label": "Kapat" }, "×");
    sheet.append(
      h("div", { class: "vitrin-sheet-head" },
        h("div", {}, title, h("div", { class: "vitrin-sheet-sub" }, "Bir sebep seç — tek dokunuş")),
        closeBtn,
      ),
    );

    // --- Layer 1: reasons ----------------------------------------------------
    const grid = h("div", { class: "vitrin-reasons", role: "group", "aria-label": "Sebepler" });
    sheet.append(grid);

    // --- Layer 2: text (revealed after a reason is chosen) -------------------
    const textWrap = h("div", { class: "vitrin-text", hidden: "" });
    const textarea = h("textarea", {
      class: "vitrin-textarea",
      maxlength: String(MAX_COMMENT),
      placeholder: "İstersen birkaç kelime ekle (opsiyonel)",
      "aria-label": "Ek yorum",
    }) as HTMLTextAreaElement;
    // Honeypot: off-screen, hidden from AT and from tab order. A human never sees
    // it; a dumb bot fills it and the server silently drops the row.
    const honeypot = h("input", { class: "vitrin-hp", type: "text", name: "email", tabindex: "-1", autocomplete: "off", "aria-hidden": "true" }) as HTMLInputElement;
    const count = h("div", { class: "vitrin-count" }, `0/${MAX_COMMENT}`);
    const send = h("button", { class: "vitrin-send", type: "button", disabled: "" }, "Gönder") as HTMLButtonElement;
    const note = h("div", { class: "vitrin-note" });
    textWrap.append(honeypot, textarea, h("div", { class: "vitrin-row" }, count, send), note);

    // Undo affordance for the deferred Layer 1 send — visible only during the window.
    const undoBtn = h("button", { class: "vitrin-undo-btn", type: "button" }, "geri al") as HTMLButtonElement;
    const undoBar = h("div", { class: "vitrin-undo", role: "status", hidden: "" },
      h("span", { class: "vitrin-undo-text" }, "kaydedildi"), undoBtn,
    );
    sheet.append(undoBar, textWrap);

    let pinId: number | null = null;
    // A fresh pin is confirmed to the visitor instantly, but its POST is DEFERRED
    // by DELAY_MS. During that window an "geri al" affordance can cancel it — a
    // mis-tap is a measurable fraction of the sample at n≈20, and undo is cheaper
    // than a DELETE endpoint (council; identity.forgetPin). Only the network call
    // waits; the confirmation never does.
    let pending: { req: PinRequest; timer: number; reason: Reason; btn: HTMLButtonElement } | null = null;

    const buildReq = (reason: Reason): PinRequest => ({
      site: ctx.config.site,
      page: ctx.page,
      section: anchor.id,
      sectionLabel: anchor.label,
      reason: reason.key,
      visitor: vid,
      viewport: window.innerWidth || document.documentElement.clientWidth || 0,
      source: ctx.source,
      hp: "",
    });

    const showUndo = () => undoBar.removeAttribute("hidden");
    const hideUndo = () => undoBar.setAttribute("hidden", "");

    for (const reason of ctx.config.reasons) {
      const btn = h("button", { class: "vitrin-reason", type: "button", "aria-pressed": "false" },
        h("span", { class: "vitrin-reason-emoji", "aria-hidden": "true" }, reason.emoji ?? ""),
        h("span", {}, reason.label ?? reason.key),
      ) as HTMLButtonElement;

      if (hasPinned(ctx.page, anchor.id, reason.key)) {
        // Left in a PREVIOUS visit: show as muted-done (✓), NOT the bold accent of
        // a fresh in-session pick, so "already did this" can't be mistaken for
        // "currently selected".
        btn.classList.add("vitrin-done");
        btn.append(h("span", { class: "vitrin-sheet-sub" }, " · bıraktın ✓"));
      }

      btn.addEventListener("click", () => { void onReason(reason, btn); });
      grid.append(btn);
    }

    async function onReason(reason: Reason, btn: HTMLButtonElement): Promise<void> {
      // Already pinned (this session or a previous one): reveal Layer 2 and fetch
      // the existing pin's id via an idempotent POST so a comment can attach. No
      // undo here — there is no DELETE endpoint, an established pin cannot be
      // withdrawn (widget review, CRITICAL 3).
      if (hasPinned(ctx.page, anchor.id, reason.key)) {
        btn.classList.remove("vitrin-done");
        btn.setAttribute("aria-pressed", "true");
        revealText();
        if (pinId == null && pending == null) {
          const res = await ctx.api.sendPin(buildReq(reason));
          if (res) { pinId = res.id; updateSendState(); }
        }
        return;
      }

      // Fresh choice: finalize any earlier pending pick, then optimistic + defer.
      await commitPending();
      btn.setAttribute("aria-pressed", "true");
      rememberPin(ctx.page, anchor.id, reason.key);
      revealText();
      pending = { req: buildReq(reason), timer: window.setTimeout(() => { void commitPending(); }, DELAY_MS), reason, btn };
      showUndo();
    }

    /** Fires the deferred POST now (timer expiry, Layer 2 send, or sheet close). */
    async function commitPending(): Promise<void> {
      if (!pending) return;
      const p = pending;
      pending = null;
      clearTimeout(p.timer);
      hideUndo();
      const res = await ctx.api.sendPin(p.req);
      if (res) pinId = res.id;
      updateSendState();
    }

    /** The "geri al" path: cancel the deferred POST and forget the pin locally.
     *  Nothing was sent, so there is nothing to delete server-side. */
    function cancelPending(): void {
      if (!pending) return;
      const p = pending;
      pending = null;
      clearTimeout(p.timer);
      hideUndo();
      forgetPin(ctx.page, anchor.id, p.reason.key);
      p.btn.setAttribute("aria-pressed", "false");
      updateSendState();
    }

    /** Page going away mid-window (pagehide / tab hidden): sendBeacon so the pin
     *  is not lost on navigation. */
    function flushOnHide(): void {
      if (!pending) return;
      const p = pending;
      pending = null;
      clearTimeout(p.timer);
      hideUndo();
      ctx.api.beaconPin(p.req);
    }
    function onVisibility(): void { if (document.visibilityState === "hidden") flushOnHide(); }

    undoBtn.addEventListener("click", cancelPending);

    function revealText(): void {
      textWrap.removeAttribute("hidden");
      textarea.focus();
      updateSendState();
    }

    function updateSendState(): void {
      const len = textarea.value.trim().length;
      // Sendable once there is text AND either a committed pin id or a pending
      // send that will commit on click. During the undo window there is no note.
      const havePin = pinId != null || pending != null;
      send.disabled = len === 0 || len > MAX_COMMENT || !havePin;
      note.textContent = (pinId == null && pending == null) ? "Bağlantı kurulunca yorumun gönderilebilir." : "";
    }

    textarea.addEventListener("input", () => {
      const len = textarea.value.length;
      count.textContent = `${len}/${MAX_COMMENT}`;
      updateSendState();
    });

    send.addEventListener("click", async () => {
      const comment = textarea.value.trim();
      if (!comment) return;
      send.disabled = true;
      // Ensure the pin exists (commit any deferral) before attaching a comment.
      await commitPending();
      if (pinId == null) {
        note.textContent = "Bağlantı kurulunca yorumun gönderilebilir.";
        send.disabled = false;
        return;
      }
      const req: CommentRequest = {
        site: ctx.config.site,
        pin: pinId,
        visitor: vid,
        comment,
        // Turnstile is lazy-loaded only when this step opens (deferred; spec §7.1).
        // Until it is wired, the server disables Layer 2 when its secret is unset
        // (fail-closed) and this token stays empty.
        turnstile: "",
        hp: honeypot.value,
      };
      const ok = await ctx.api.sendComment(req);
      note.textContent = ok ? "Teşekkürler — eklendi." : "Yorum şu an gönderilemedi.";
      if (ok) setTimeout(close, 900);
      else send.disabled = false;
    });

    // --- wiring: focus trap, Esc, close --------------------------------------
    function onKey(e: KeyboardEvent): void {
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key !== "Tab") return;
      const items = [...sheet.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.hasAttribute("disabled"));
      if (items.length === 0) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }

    function close(): void {
      void commitPending(); // a confirmed pin must survive closing the sheet
      backdrop.removeEventListener("keydown", onKey);
      window.removeEventListener("pagehide", flushOnHide);
      document.removeEventListener("visibilitychange", onVisibility);
      backdrop.remove();
      current = null;
      try { restoreTo?.focus(); } catch { /* element may be gone */ }
    }

    backdrop.addEventListener("keydown", onKey);
    backdrop.addEventListener("mousedown", (e) => { if (e.target === backdrop) close(); });
    closeBtn.addEventListener("click", close);
    window.addEventListener("pagehide", flushOnHide);
    document.addEventListener("visibilitychange", onVisibility);

    ctx.root.append(backdrop);
    current = close;
    (grid.querySelector("button") as HTMLButtonElement | null)?.focus();
  };
}

// Only one sheet may exist; `openSheet` closes any open one first via this.
let current: (() => void) | null = null;

/** Closes any open sheet. Used by mode.ts when critique mode turns off. */
export function closeSheet(): void {
  current?.();
}
