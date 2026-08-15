/**
 * Host theme adoption.
 *
 * The widget reads the host page's own design and dresses itself to match, so
 * it looks native on any site with no configuration. This is not a cosmetic
 * extra: embedded widgets that look like foreign objects on a designed site are
 * the single most common aesthetic complaint about this product category.
 *
 * Resolution cascade, first hit wins:
 *   1. explicit  --vitrin-* custom properties set by the host owner
 *   2. the host's own CSS variables under common names (--accent, --primary, …)
 *   3. <meta name="theme-color">
 *   4. computed styles of real elements on the page
 *   5. built-in defaults
 *
 * Two rules that are NOT negotiable:
 *
 *   a) Contrast is verified, never assumed. Inheriting host colours blindly
 *      produces unreadable pairs. Every chosen pair is checked and falls back
 *      when it fails.
 *
 *   b) Blending in perfectly is NOT the goal. A toggle nobody notices collects
 *      zero pins. We inherit the body font and the palette; we never inherit
 *      the display font, and the accent stays assertive enough to be seen.
 */

export interface Theme {
  bg: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  border: string;
  font: string;
  /** Monospace family for the widget's editorial micro-labels (eyebrows, counts,
   *  tags). Inherited from the host's code/pre so the chrome speaks the host's
   *  own typographic voice; falls back to a system mono stack. */
  mono: string;
  radius: string;
  dark: boolean;
}

const DEFAULTS: Theme = {
  bg: "#ffffff",
  surface: "#ffffff",
  text: "#16161a",
  muted: "#6b6b73",
  accent: "#c73e2e",
  accentText: "#ffffff",
  border: "#e4e4e7",
  font: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
  mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  radius: "8px",
  dark: false,
};

/** Names real sites commonly use for their brand colour, in priority order. */
const ACCENT_VARS = [
  "--vitrin-accent",
  "--accent",
  "--primary",
  "--brand",
  "--color-primary",
  "--color-accent",
  "--theme-primary",
];

// --- colour maths -----------------------------------------------------------

/** Parses rgb()/rgba()/#hex into [r,g,b]. Returns null for anything else,
 *  including `transparent`, `currentColor`, gradients and colour functions we
 *  cannot cheaply resolve. Callers treat null as "no signal". */
function parse(color: string): [number, number, number] | null {
  const c = color.trim();
  if (!c || c === "transparent" || c === "currentColor") return null;

  const rgb = c.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  if (rgb) {
    const a = c.match(/[\d.]+\s*\)$/);
    if (c.startsWith("rgba") && a && parseFloat(a[0]) < 0.5) return null; // too sheer
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  }

  const hex = c.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1]!;
    const full = h.length === 3 ? [...h].map((ch) => ch + ch).join("") : h;
    return [
      parseInt(full.slice(0, 2), 16),
      parseInt(full.slice(2, 4), 16),
      parseInt(full.slice(4, 6), 16),
    ];
  }
  return null;
}

/** WCAG relative luminance. */
function luminance([r, g, b]: [number, number, number]): number {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** WCAG contrast ratio, 1..21. */
export function contrast(a: string, b: string): number {
  const pa = parse(a);
  const pb = parse(b);
  if (!pa || !pb) return 1;
  const [l1, l2] = [luminance(pa), luminance(pb)].sort((x, y) => y - x) as [number, number];
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Saturation proxy — used to reject greys picked up as "accent". */
function chroma(color: string): number {
  const p = parse(color);
  if (!p) return 0;
  return (Math.max(...p) - Math.min(...p)) / 255;
}

const isDark = (color: string): boolean => {
  const p = parse(color);
  return p ? luminance(p) < 0.4 : false;
};

// --- probes -----------------------------------------------------------------

function cssVar(name: string): string | null {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v && parse(v) ? v : null;
}

function firstVar(names: readonly string[]): string | null {
  for (const n of names) {
    const v = cssVar(n);
    if (v) return v;
  }
  return null;
}

function metaThemeColor(): string | null {
  const el = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  const v = el?.content?.trim();
  return v && parse(v) ? v : null;
}

/** Reads a computed property from the first element that yields a usable value. */
function fromElements(selectors: readonly string[], prop: string): string | null {
  for (const sel of selectors) {
    for (const el of document.querySelectorAll(sel)) {
      const v = getComputedStyle(el).getPropertyValue(prop).trim();
      if (v && v !== "none" && v !== "normal" && parse(v)) return v;
    }
  }
  return null;
}

/** Detects the host's link/button colour as an accent candidate.
 *  Greys are rejected — a grey "accent" makes the widget invisible. */
function detectAccent(): string | null {
  const explicit = firstVar(ACCENT_VARS) ?? metaThemeColor();
  if (explicit && chroma(explicit) > 0.12) return explicit;

  for (const sel of ["a[href]", "button", '[role="button"]', "h1 em", "h1 span"]) {
    for (const el of document.querySelectorAll(sel)) {
      const s = getComputedStyle(el);
      for (const cand of [s.color, s.backgroundColor, s.borderColor]) {
        if (parse(cand) && chroma(cand) > 0.18) return cand;
      }
    }
  }
  return explicit; // may be a grey; better than nothing
}

/** Body font only — never the display/heading font. Headline faces are made for
 *  large sizes and read badly in 11px UI chrome. */
function detectFont(): string | null {
  const body = getComputedStyle(document.body).fontFamily?.trim();
  if (body) return body;
  return fromElements(["p", "li"], "font-family");
}

/** Monospace family from the host's code/pre. Editorial micro-labels read as the
 *  host's own voice when they borrow its mono; a generic fallback otherwise. */
function detectMono(): string | null {
  return fromElements(["code", "pre", "kbd", "samp"], "font-family");
}

function detectRadius(): string | null {
  for (const sel of ["button", "input", ".card", '[class*="btn"]']) {
    for (const el of document.querySelectorAll(sel)) {
      const r = getComputedStyle(el).borderRadius?.trim();
      if (r && r !== "0px" && !r.includes("%")) return r;
    }
  }
  return null;
}

// --- assembly ---------------------------------------------------------------

/**
 * Reads the host page once and returns a theme. Must be called after
 * DOMContentLoaded. Never throws — any failure yields DEFAULTS, because a
 * mis-themed widget is a nuisance and a crashed widget is a broken host page.
 */
export function detectTheme(): Theme {
  try {
    const t: Theme = { ...DEFAULTS };

    const bg = cssVar("--vitrin-bg") ?? getComputedStyle(document.body).backgroundColor;
    if (parse(bg)) t.bg = bg;
    t.dark = isDark(t.bg);

    // Dark hosts need light chrome; flip the defaults before anything else.
    if (t.dark) {
      t.text = "#f4f4f5";
      t.muted = "#a1a1aa";
      t.border = "rgba(255,255,255,0.14)";
      t.surface = "rgba(255,255,255,0.06)";
    } else {
      t.surface = "#ffffff";
    }

    const text = cssVar("--vitrin-text") ?? getComputedStyle(document.body).color;
    if (parse(text) && contrast(text, t.bg) >= 4.5) t.text = text;

    const accent = cssVar("--vitrin-accent") ?? detectAccent();
    if (accent && parse(accent)) {
      // Only adopt an accent we can actually put text on and see against the
      // surface. Otherwise keep the default — visibility beats fidelity.
      const onWhite = contrast("#ffffff", accent);
      const onBlack = contrast("#16161a", accent);
      if (Math.max(onWhite, onBlack) >= 4.5 && contrast(accent, t.surface) >= 1.6) {
        t.accent = accent;
        t.accentText = onWhite >= onBlack ? "#ffffff" : "#16161a";
      }
    }

    const font = cssVar("--vitrin-font") ?? detectFont();
    if (font) t.font = font;

    const mono = cssVar("--vitrin-mono") ?? detectMono();
    if (mono) t.mono = mono;

    const radius = cssVar("--vitrin-radius") ?? detectRadius();
    if (radius) t.radius = radius;

    return t;
  } catch {
    return { ...DEFAULTS };
  }
}

/** Serialises a theme into the custom properties the widget's stylesheet reads. */
export function themeVars(t: Theme): string {
  return [
    `--vt-bg:${t.bg}`,
    `--vt-surface:${t.surface}`,
    `--vt-text:${t.text}`,
    `--vt-muted:${t.muted}`,
    `--vt-accent:${t.accent}`,
    `--vt-accent-text:${t.accentText}`,
    `--vt-border:${t.border}`,
    `--vt-font:${t.font}`,
    `--vt-mono:${t.mono}`,
    `--vt-radius:${t.radius}`,
  ].join(";");
}
