/**
 * The three triage views and the shared pin editor.
 *
 * The status model is load-bearing and worth stating once: the schema has only
 * three statuses — new, dismissed, published (D-schema, locked). There is no
 * "accepted" row-state, so the dashboard derives its buckets:
 *
 *   Inbox     = new,       response empty  (untriaged — needs a decision)
 *   Worklist  = new,       response drafted (accepted, being answered)
 *   Published = published                  (live on the changelog)
 *   dismissed = hidden
 *
 * "Accept" therefore persists nothing on its own; it opens the editor. The pin
 * only crosses from Inbox to Worklist once a response draft is saved (status
 * stays 'new', `response` becomes non-empty). This maps 1:1 onto update.ts's
 * `response = COALESCE($2, response)` and needs no schema change. Unpublish
 * returns a pin to 'new' (not 'dismissed') so its written response survives and
 * it lands back in the Worklist, editable.
 */

import type { Pin } from "@shared/types";
import { h } from "./dom";
import { sectionUrl } from "./config";
import { relativeTime, deviceIcon } from "./format";
import type { AppActions, ViewName } from "./main";

export const isInbox = (p: Pin): boolean => p.status === "new" && !hasDraft(p);
export const isWorklist = (p: Pin): boolean => p.status === "new" && hasDraft(p);
export const isPublished = (p: Pin): boolean => p.status === "published";
const hasDraft = (p: Pin): boolean => (p.response ?? "").trim() !== "";

const EMPTY: Record<ViewName, string> = {
  inbox: "Nothing new. When a visitor pins a critique it lands here.",
  worklist: "No accepted critiques in progress. Accept one from the inbox to start a response.",
  published: "No published changes yet. Publish from the worklist to build the changelog.",
};

export interface ViewCtx {
  readonly pins: readonly Pin[];
  readonly reason: (key: string) => string;
  readonly view: ViewName;
  readonly editingId: number | null;
  readonly busyId: number | null;
  readonly actions: AppActions;
}

export function renderList(ctx: ViewCtx): HTMLElement {
  const filter = ctx.view === "inbox" ? isInbox : ctx.view === "worklist" ? isWorklist : isPublished;
  const rows = ctx.pins.filter(filter);
  if (rows.length === 0) return h("p", { class: "empty" }, EMPTY[ctx.view]);

  const list = h("div", { class: "list" });
  for (const p of rows) list.appendChild(renderCard(p, ctx));
  return list;
}

function renderCard(p: Pin, ctx: ViewCtx): HTMLElement {
  const meta = h("div", { class: "card-meta" },
    // Deep link to the real section anchor on the live site — the spatial context
    // that stands in for the iframe D-D3 refused. New tab, and rel guards the
    // opener since target=_blank otherwise exposes window.opener.
    h("a", { class: "section", href: sectionUrl(p.section), target: "_blank", rel: "noopener noreferrer", title: "Open this section on the live site" }, p.section),
    h("span", { class: "reason" }, ctx.reason(p.reason)),
    h("span", { class: "spacer" }),
    h("span", { class: "device", title: p.viewport_w ? `${p.viewport_w}px` : "" }, deviceIcon(p.device)),
    h("span", { class: "time" }, relativeTime(p.created_at)),
  );

  const body: HTMLElement[] = [meta];
  if (p.comment) body.push(h("p", { class: "comment" }, p.comment));

  if (ctx.editingId === p.id) {
    body.push(renderEditor(p, ctx));
  } else if (ctx.view === "published") {
    body.push(renderPublishedFoot(p, ctx));
  } else {
    body.push(renderActions(p, ctx));
  }

  return h("article", { class: `card ${ctx.busyId === p.id ? "busy" : ""}` }, ...body);
}

function renderActions(p: Pin, ctx: ViewCtx): HTMLElement {
  return h("div", { class: "actions" },
    h("button", { class: "btn ghost", onClick: () => ctx.actions.dismiss(p.id) }, "Dismiss"),
    h("button", { class: "btn", onClick: () => ctx.actions.edit(p.id) },
      ctx.view === "worklist" ? "Continue" : "Accept"),
  );
}

function renderEditor(p: Pin, ctx: ViewCtx): HTMLElement {
  const response = h("textarea", {
    class: "ta", rows: 3, placeholder: "What did you do about it? (required to publish)",
  }) as HTMLTextAreaElement;
  response.value = p.response ?? "";

  const commit = h("input", {
    class: "in", type: "url", placeholder: "https://github.com/…/commit/… (optional proof)",
  }) as HTMLInputElement;
  commit.value = p.commit_url ?? "";

  const draft = () => ({ response: response.value, commit_url: commit.value });

  return h("div", { class: "editor" },
    response,
    commit,
    h("div", { class: "actions" },
      h("button", { class: "btn ghost", onClick: () => ctx.actions.cancel() }, "Close"),
      h("button", { class: "btn ghost", onClick: () => ctx.actions.saveDraft(p.id, draft()) }, "Save draft"),
      h("button", { class: "btn solid", onClick: () => ctx.actions.publish(p.id, draft()) }, "Publish →"),
    ),
  );
}

function renderPublishedFoot(p: Pin, ctx: ViewCtx): HTMLElement {
  const foot = h("div", { class: "published-foot" });
  if (p.response) foot.appendChild(h("p", { class: "response" }, p.response));
  const row = h("div", { class: "actions" });
  if (p.commit_url) {
    row.appendChild(h("a", { class: "commit", href: p.commit_url, target: "_blank", rel: "noopener noreferrer" }, "commit ↗"));
  }
  row.appendChild(h("span", { class: "spacer" }));
  row.appendChild(h("button", { class: "btn ghost", onClick: () => ctx.actions.edit(p.id) }, "Edit"));
  row.appendChild(h("button", { class: "btn ghost", onClick: () => ctx.actions.unpublish(p.id) }, "Unpublish"));
  foot.appendChild(row);
  return foot;
}
