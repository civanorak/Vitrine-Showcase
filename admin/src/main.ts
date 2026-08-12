/**
 * Dashboard entry point. Plain TS, no framework: a single mutable `state`, an
 * `actions` object that mutates it and re-renders, and a `render()` that rebuilds
 * the DOM from scratch each time. At Phase-A scale (tens to a few hundred pins)
 * full re-render is simpler than diffing and fast enough to be invisible — KISS
 * over a virtual DOM nobody needs here.
 *
 * After every successful mutation we re-fetch from the server rather than patch
 * local state. The server is the source of truth for status transitions, and a
 * refetch is one cheap round-trip that removes a whole class of drift bugs.
 */

import type { Pin, Reason } from "@shared/types";
import { fetchPins, login, updatePin } from "./api";
import { reasonMap } from "./format";
import { h, mount } from "./dom";
import { renderList, isInbox, isPublished, type ViewCtx } from "./views";

export type ViewName = "inbox" | "worklist" | "published";

export interface AppActions {
  edit(id: number): void;
  cancel(): void;
  dismiss(id: number): void;
  saveDraft(id: number, d: { response: string; commit_url: string }): void;
  publish(id: number, d: { response: string; commit_url: string }): void;
  unpublish(id: number): void;
}

interface State {
  auth: "checking" | "out" | "in";
  pins: Pin[];
  reasons: Reason[];
  view: ViewName;
  editingId: number | null;
  busyId: number | null;
  notice: string | null;
}

const state: State = {
  auth: "checking", pins: [], reasons: [], view: "inbox",
  editingId: null, busyId: null, notice: null,
};

const root = document.getElementById("app")!;

// --- data ------------------------------------------------------------------

async function loadPins(): Promise<void> {
  const r = await fetchPins();
  if (r.ok) {
    state.pins = [...r.data.pins];
    state.reasons = [...r.data.reasons];
    state.auth = "in";
  } else if (r.status === 401) {
    state.auth = "out";
  } else {
    state.notice = r.error;
  }
  render();
}

/** Run a mutation, surface its error, then refetch. Guards double-submit via busyId. */
async function mutate(id: number, run: () => Promise<{ ok: boolean; error?: string; status?: number }>): Promise<void> {
  if (state.busyId !== null) return;
  state.busyId = id;
  state.notice = null;
  render();
  const r = await run();
  state.busyId = null;
  if (!r.ok) {
    if (r.status === 401) { state.auth = "out"; render(); return; }
    state.notice = r.error ?? "update failed";
    render();
    return;
  }
  state.editingId = null;
  await loadPins();
}

const actions: AppActions = {
  edit(id) { state.editingId = id; state.notice = null; render(); },
  cancel() { state.editingId = null; render(); },
  dismiss(id) { void mutate(id, () => updatePin({ id, status: "dismissed" })); },
  saveDraft(id, d) {
    if (d.response.trim() === "") { state.notice = "Write a response before saving a draft."; render(); return; }
    void mutate(id, () => updatePin({ id, status: "new", response: d.response, commit_url: d.commit_url }));
  },
  publish(id, d) {
    if (d.response.trim() === "") { state.notice = "Publishing requires a response — that is the product's whole promise."; render(); return; }
    void mutate(id, () => updatePin({ id, status: "published", response: d.response, commit_url: d.commit_url }));
  },
  unpublish(id) { void mutate(id, () => updatePin({ id, status: "new" })); },
};

// --- render ----------------------------------------------------------------

function render(): void {
  if (state.auth === "checking") { mount(root, h("div", { class: "boot" }, "…")); return; }
  if (state.auth === "out") { mount(root, renderLogin()); return; }

  const ctx: ViewCtx = {
    pins: state.pins, reason: reasonMap(state.reasons), view: state.view,
    editingId: state.editingId, busyId: state.busyId, actions,
  };
  mount(root, h("div", { class: "app" }, renderHeader(), renderTabs(), renderNotice(), renderList(ctx)));
}

function renderHeader(): HTMLElement {
  const received = state.pins.filter((p) => p.source === "organic").length;
  const fresh = state.pins.filter(isInbox).length;
  const published = state.pins.filter(isPublished).length;
  return h("header", { class: "topbar" },
    h("div", { class: "brand" }, h("span", { class: "logo" }, "Vitrin"), h("span", { class: "site" }, "civanorak")),
    h("div", { class: "counters" },
      counter("received", received), counter("new", fresh), counter("published", published),
    ),
  );
}

const counter = (label: string, n: number): HTMLElement =>
  h("div", { class: "counter" }, h("span", { class: "n" }, String(n)), h("span", { class: "l" }, label));

function renderTabs(): HTMLElement {
  const tab = (view: ViewName, label: string): HTMLElement =>
    h("button", {
      class: `tab ${state.view === view ? "on" : ""}`,
      onClick: () => { state.view = view; state.editingId = null; state.notice = null; render(); },
    }, label);
  return h("nav", { class: "tabs" }, tab("inbox", "Inbox"), tab("worklist", "Worklist"), tab("published", "Published"));
}

function renderNotice(): HTMLElement | false {
  return state.notice ? h("div", { class: "notice", role: "alert" }, state.notice) : false;
}

// --- login gate ------------------------------------------------------------

function renderLogin(): HTMLElement {
  const pw = h("input", { class: "in", type: "password", placeholder: "Dashboard password", autofocus: true }) as HTMLInputElement;
  const err = h("div", { class: "login-err" }, state.notice ?? "");

  const submit = async (): Promise<void> => {
    state.notice = null;
    const r = await login(pw.value);
    if (r.ok) { state.auth = "checking"; render(); await loadPins(); return; }
    state.notice = r.status === 429 ? "Too many attempts. Wait an hour." : "Wrong password.";
    (err as HTMLElement).textContent = state.notice;
    pw.value = ""; pw.focus();
  };

  const form = h("form", { class: "login", onSubmit: (e: Event) => { e.preventDefault(); void submit(); } },
    h("div", { class: "logo big" }, "Vitrin"),
    h("p", { class: "login-lede" }, "Owner dashboard. One password guards every private critique."),
    pw, err,
    h("button", { class: "btn solid full", type: "submit" }, "Enter"),
  );
  return h("div", { class: "login-wrap" }, form);
}

// --- boot ------------------------------------------------------------------

void loadPins();
