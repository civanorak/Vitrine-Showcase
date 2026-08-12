/**
 * Compile-time constants injected by Vite's `define` (widget/vite.config.ts).
 * They are replaced with literals at build time and tree-shake cleanly, so
 * `if (__VITRIN_DEBUG__)` blocks vanish entirely from the production bundle.
 */
declare const __VITRIN_VERSION__: string;
declare const __VITRIN_DEBUG__: boolean;

interface Window {
  /** The only global the widget is allowed to define — a debug handle. */
  __vitrin?: unknown;
}
