/**
 * In-context "what changed here" — the loop's payoff shown on the host page
 * itself, not on a separate log (owner's call: the proof lives where the work is).
 *
 * When critique mode is OFF, every section that has PUBLISHED changes gets a small
 * always-on marker. Tapping it opens a read-only panel listing that section's
 * published critique → response → proof. When critique mode turns ON, these
 * markers hide and the input affordances take over (mode.ts).
 *
 * D5 boundary: only PUBLISHED entries are ever shown, and they come from
 * /api/changelog (public, published-only) — never from unpublished pins. This is
 * the deliberate public exception the changelog was built for, not a leak.
 *
 * Positioning mirrors mode.ts: getBoundingClientRect() at time of need, never
 * cached, so the translate3d #systems track stays correct (host-safe-widget §4).
 */

import type { Changelog, ChangelogEntry, SiteConfig, Reason } from "@shared/types";
import type { Anchor } from "./anchors";
import { rectOf, isInView } from "./anchors";

interface Group {
  readonly anchor: Anchor;
  readonly entries: ChangelogEntry[];
  readonly btn: HTMLButtonElement;
}

export interface ChangesContext {
  readonly root: HTMLElement;
  readonly config: SiteConfig;
  readonly changelog: Changelog;
  readonly anchors: readonly Anchor[];
}

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Partial<Record<string, string>> = {}, ...kids: (Node | string)[]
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

/** Only http(s) becomes a proof href — never javascript:/data:. */
function safeUrl(u: string | null): string | null {
  if (!u) return null;
  try {
    const p = new URL(u);
    return p.protocol === "https:" || p.protocol === "http:" ? p.href : null;
  } catch { return null; }
}

export function createChanges(ctx: ChangesContext) {
  const reasons = new Map<string, Reason>(ctx.config.reasons.map((r) => [r.key, r]));
  const chip = (key: string): string => {
    const r = reasons.get(key);
    return r ? `${r.emoji ?? ""} ${r.label ?? r.key}`.trim() : key;
  };

  // Group published entries by section, then keep only sections that are actually
  // present on this page (an anchor exists to position the marker against).
  const bySection = new Map<string, ChangelogEntry[]>();
  for (const e of ctx.changelog.entries) {
    const list = bySection.get(e.section) ?? [];
    list.push(e);
    bySection.set(e.section, list);
  }

  const groups: Group[] = [];
  for (const anchor of ctx.anchors) {
    const entries = bySection.get(anchor.id);
    if (!entries || entries.length === 0) continue;
    const btn = h("button", {
      class: "vitrin-changes",
      type: "button",
      "aria-label": `${anchor.label}: ${entries.length} yayınlanmış değişiklik — göster`,
    }, h("span", { class: "vitrin-changes-dot", "aria-hidden": "true" }, "✓"),
       `${entries.length} değişiklik`) as HTMLButtonElement;
    btn.addEventListener("click", () => openPanel(anchor, entries));
    btn.style.display = "none"; // stays hidden until show() positions it in-frame
    ctx.root.append(btn);
    groups.push({ anchor, entries, btn });
  }

  // --- positioning (only while visible) -------------------------------------

  let visible = false;
  let raf = 0;
  let dirty = false;

  const markDirty = () => { dirty = true; scheduleFrame(); };
  function scheduleFrame(): void {
    if (raf || !visible) return;
    raf = requestAnimationFrame(frame);
  }
  function frame(): void {
    raf = 0;
    if (!visible || !dirty) return;
    dirty = false;
    for (const { anchor, btn } of groups) {
      if (!isInView(anchor)) { btn.style.display = "none"; continue; }
      const r = rectOf(anchor);
      btn.style.display = "";
      btn.style.left = `${Math.round(r.left + r.width / 2)}px`;
      const top = Math.min(Math.max(r.top + 28, 44), window.innerHeight - 28);
      btn.style.top = `${Math.round(top)}px`;
    }
  }

  function show(): void {
    if (visible || groups.length === 0) return;
    visible = true;
    window.addEventListener("scroll", markDirty, { passive: true });
    window.addEventListener("resize", markDirty, { passive: true });
    markDirty();
  }
  function hide(): void {
    if (!visible) return;
    visible = false;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    window.removeEventListener("scroll", markDirty);
    window.removeEventListener("resize", markDirty);
    for (const { btn } of groups) btn.style.display = "none";
    closePanel();
  }

  // --- read-only panel ------------------------------------------------------

  let close: (() => void) | null = null;
  function closePanel(): void { close?.(); }

  function entryCard(e: ChangelogEntry): HTMLElement {
    const url = safeUrl(e.commit_url);
    return h("article", { class: "vitrin-change" },
      h("div", { class: "vitrin-change-head" },
        h("span", { class: "vitrin-chip" }, chip(e.reason)),
        h("span", { class: "vitrin-change-date" }, e.date),
      ),
      e.comment ? h("blockquote", { class: "vitrin-change-crit" }, e.comment) : "",
      h("div", { class: "vitrin-change-resp" },
        h("span", { class: "vitrin-change-tag" }, "Ne yaptım"),
        h("p", { class: "vitrin-change-text" }, e.response),
      ),
      url ? h("a", { class: "vitrin-change-proof", href: url, target: "_blank", rel: "noopener noreferrer" }, "kanıt →") : "",
    );
  }

  function openPanel(anchor: Anchor, entries: ChangelogEntry[]): void {
    close?.();
    const restoreTo = document.activeElement as HTMLElement | null;

    const backdrop = h("div", { class: "vitrin-backdrop vitrin-view", role: "dialog", "aria-modal": "true", "aria-label": `${anchor.label}: ne değişti` });
    const sheet = h("div", { class: "vitrin-sheet" });
    backdrop.append(sheet);

    const closeBtn = h("button", { class: "vitrin-close", type: "button", "aria-label": "Kapat" }, "×");
    sheet.append(
      h("div", { class: "vitrin-sheet-head" },
        h("div", {},
          h("div", { class: "vitrin-sheet-title" }, anchor.label),
          h("div", { class: "vitrin-sheet-sub" }, `${entries.length} yayınlanmış değişiklik`),
        ),
        closeBtn,
      ),
      h("div", { class: "vitrin-changes-list" }, ...entries.map(entryCard)),
    );

    function onKey(e: KeyboardEvent): void { if (e.key === "Escape") { e.preventDefault(); doClose(); } }
    function doClose(): void {
      backdrop.removeEventListener("keydown", onKey);
      backdrop.remove();
      close = null;
      try { restoreTo?.focus(); } catch { /* gone */ }
    }
    backdrop.addEventListener("keydown", onKey);
    backdrop.addEventListener("mousedown", (e) => { if (e.target === backdrop) doClose(); });
    closeBtn.addEventListener("click", doClose);

    ctx.root.append(backdrop);
    close = doClose;
    closeBtn.focus();
  }

  return {
    mount(): void { show(); },
    show,
    hide,
    /** How many sections carry published changes — used only for the boot log. */
    count: groups.length,
  };
}
