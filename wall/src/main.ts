/**
 * The public changelog wall.
 *
 * Reads GET /api/changelog?site=<id> (published rows only, already field-
 * whitelisted server-side) and renders the loop's payoff: for each applied
 * change, the anonymous critique that prompted it, the owner's response, and a
 * link to the proof. A headline states the volume — how much was received vs how
 * much was acted on — because "many said X, I changed Y" is the whole story.
 *
 * SECURITY: `comment` and `response` are free text. Everything here is built with
 * `h()`, which only ever calls textContent — there is no innerHTML path, so a
 * comment cannot become markup. The one exception, commit_url, is validated to
 * http(s) before it becomes an href (no javascript: URLs).
 */

import type { Changelog, ChangelogEntry } from "@shared/types";

// --- tiny XSS-safe hyperscript (mirrors admin/src/dom.ts) --------------------

type Child = Node | string | number | false | null | undefined;
type Attrs = Record<string, string | undefined>;

function h(tag: string, attrs: Attrs = {}, ...kids: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined) continue;
    if (k === "class") el.className = v;
    else el.setAttribute(k, v);
  }
  for (const c of kids) {
    if (c === null || c === undefined || c === false) continue;
    el.append(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
  }
  return el;
}

// --- display maps (Phase A) --------------------------------------------------
// Mirror db/seed.sql `sites.reasons`. Kept here (not fetched) because /api/config
// is origin-restricted and the wall is a different origin, so it cannot read it.
// Display-only: a reason relabel in the DB won't break the wall, only its chip
// text drifts until this is updated. Fast-follow: fold labels into the endpoint.
const REASONS: Record<string, { emoji: string; label: string }> = {
  begendim: { emoji: "👍", label: "beğendim" },
  anlamadim: { emoji: "🤔", label: "anlamadım" },
  fazla_uzun: { emoji: "📉", label: "fazla uzun" },
  tasarim_zayif: { emoji: "🎨", label: "tasarım zayıf" },
  yavas: { emoji: "🐌", label: "yavaş / takıldı" },
};

// The portfolio's section ids → readable headings. Falls back to a capitalised id.
// Mirrors the portfolio's data-vitrin-label values so the wall and the in-context
// widget markers name the same section identically.
const SECTIONS: Record<string, string> = {
  hero: "Giriş",
  kimim: "Hakkımda",
  systems: "Projelerim",
  yetkinlikler: "Yetkinlikler",
  how: "Nasıl çalışırım",
  iletisim: "İletişim",
};

const sectionLabel = (id: string): string =>
  SECTIONS[id] ?? id.charAt(0).toUpperCase() + id.slice(1);

const reason = (key: string): { emoji: string; label: string } =>
  REASONS[key] ?? { emoji: "•", label: key };

/** Only http(s) survives as a proof link — never javascript:/data: as an href. */
function safeUrl(u: string | null): string | null {
  if (!u) return null;
  try {
    const parsed = new URL(u);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : null;
  } catch {
    return null;
  }
}

// --- rendering ---------------------------------------------------------------

function stat(n: number, label: string): HTMLElement {
  return h("div", { class: "stat" },
    h("div", { class: "stat-n" }, String(n)),
    h("div", { class: "stat-l" }, label),
  );
}

function entryCard(e: ChangelogEntry): HTMLElement {
  const r = reason(e.reason);
  const url = safeUrl(e.commit_url);
  return h("article", { class: "entry" },
    h("div", { class: "entry-head" },
      h("span", { class: "chip" }, `${r.emoji} ${r.label}`),
      h("time", { class: "date", datetime: e.date }, e.date),
    ),
    e.comment ? h("blockquote", { class: "crit" }, e.comment) : null,
    h("div", { class: "resp" },
      h("span", { class: "resp-tag" }, "Ne yaptım"),
      h("p", { class: "resp-text" }, e.response),
    ),
    url ? h("a", { class: "proof", href: url, target: "_blank", rel: "noopener noreferrer" }, "kanıt →") : null,
  );
}

function sectionBlock(id: string, entries: ChangelogEntry[]): HTMLElement {
  return h("section", { class: "group" },
    h("div", { class: "group-head" },
      h("h2", { class: "group-title" }, sectionLabel(id)),
      h("span", { class: "group-count" }, `${entries.length} değişiklik`),
    ),
    ...entries.map(entryCard),
  );
}

function groupBySection(entries: readonly ChangelogEntry[]): [string, ChangelogEntry[]][] {
  const map = new Map<string, ChangelogEntry[]>();
  for (const e of entries) {
    const list = map.get(e.section) ?? [];
    list.push(e);
    map.set(e.section, list);
  }
  return [...map.entries()];
}

function render(root: HTMLElement, data: Changelog, site: string): void {
  const header = h("header", { class: "top" },
    h("p", { class: "brand" }, "VİTRİN"),
    h("h1", { class: "headline" }, "Ne dediniz, ne değişti"),
    h("p", { class: "lede" },
      `${site} sayfasına bırakılan anonim eleştiriler ve bunların hangilerini uyguladığım — kanıtıyla.`),
    h("div", { class: "stats" },
      stat(data.received, "eleştiri alındı"),
      stat(data.applied, "değişiklik yayınlandı"),
    ),
  );

  const body = data.entries.length === 0
    ? h("div", { class: "empty" }, "Henüz yayınlanmış bir değişiklik yok. İlk eleştiriler geldikçe burası dolacak.")
    : h("div", { class: "groups" },
        ...groupBySection(data.entries).map(([id, list]) => sectionBlock(id, list)));

  const foot = h("footer", { class: "foot" },
    h("span", {}, "Vitrin ile toplandı — "),
    h("span", { class: "foot-dim" }, "anonim, bölüm-bazlı eleştiri katmanı."),
  );

  root.replaceChildren(h("main", { class: "wrap" }, header, body, foot));
}

function renderError(root: HTMLElement): void {
  root.replaceChildren(
    h("main", { class: "wrap" },
      h("div", { class: "empty" }, "Günlük şu an yüklenemedi. Birazdan tekrar dene."),
    ),
  );
}

// --- boot --------------------------------------------------------------------

async function boot(): Promise<void> {
  const root = document.getElementById("app");
  if (!root) return;
  const params = new URLSearchParams(location.search);
  const site = params.get("site")?.trim() || "civanorak";
  
  // Forward other query parameters (e.g., _t cache buster) to the API.
  const query = new URLSearchParams();
  query.set("site", site);
  for (const [k, v] of params.entries()) {
    if (k !== "site") {
      query.set(k, v);
    }
  }

  try {
    const res = await fetch(`/api/changelog?${query.toString()}`);
    if (!res.ok) return renderError(root);
    const data = (await res.json()) as Changelog;
    render(root, data, site);
  } catch {
    renderError(root);
  }
}

void boot();
