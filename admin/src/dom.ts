/**
 * A ~30-line hyperscript so the dashboard can build DOM without a framework and
 * without ever touching innerHTML. Every text value goes through textContent,
 * which is the whole point: pin comments are untrusted visitor input, and a
 * `.innerHTML =` anywhere in this app would be a stored-XSS hole in the one place
 * the owner reads attacker-controlled text. Building nodes makes that impossible
 * by construction — there is no string-to-HTML path to misuse.
 */

type Child = Node | string | number | false | null | undefined;
type Attrs = Record<string, string | number | boolean | ((e: Event) => void) | undefined>;

export function h(tag: string, attrs: Attrs = {}, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") {
      el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    } else if (k === "class") {
      el.className = String(v);
    } else {
      el.setAttribute(k, String(v));
    }
  }
  for (const c of children) append(el, c);
  return el;
}

function append(el: HTMLElement, c: Child): void {
  if (c === null || c === undefined || c === false) return;
  el.appendChild(typeof c === "string" || typeof c === "number"
    ? document.createTextNode(String(c))
    : c);
}

/** Replace all children of a node in one shot. */
export function mount(root: HTMLElement, node: Node): void {
  root.replaceChildren(node);
}
