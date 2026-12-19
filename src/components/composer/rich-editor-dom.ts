// Pure helpers about the DOM of the writing window's text box: which part is the
// user's own text, above signature and quote. Used by the RichEditor hooks.

/** Blocks that are not the user's own text: signature, quote header and quoted original. */
const MARKER_SELECTOR =
  "[data-ff-signature],[data-ff-quote-header],[data-ff-quote]";
/** Attribute that carries the placeholder text; never saved (DOMPurify drops unknown data-* attributes). */
export const PLACEHOLDER_ATTR = "data-ff-placeholder";

/** Top-level nodes before the first signature / quote block: where the user writes. */
export function ownNodes(root: HTMLElement): Node[] {
  const out: Node[] = [];
  for (const child of Array.from(root.childNodes)) {
    if (child instanceof Element && child.matches(MARKER_SELECTOR)) break;
    out.push(child);
  }
  return out;
}

export function isBlank(node: Node): boolean {
  if ((node.textContent ?? "").trim()) return false;
  return !(node instanceof Element && node.querySelector("img,li,hr,table"));
}

/** True when `node` sits in the user's own text area of `root`. */
export function inOwnArea(root: HTMLElement, node: Node | null): boolean {
  if (!node || node === root || !root.contains(node)) return false;
  let n: Node = node;
  while (n.parentNode && n.parentNode !== root) n = n.parentNode;
  return ownNodes(root).includes(n);
}
