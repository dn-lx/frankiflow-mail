// SECURITY: cleans the HTML of received mail before it is shown. It removes scripts,
// forms and hidden tracking images, and blocks remote images unless allowed.
// Used by MessageView. Change with care and run the tests (tests/sanitize.test.ts).

import DOMPurify from "dompurify";
import { rewriteCss } from "./sanitize-css.ts";
import {
  PLACEHOLDER_IMG,
  isDangerousUrl,
  isFragmentRef,
  isLocalResource,
  rewriteSrcset,
} from "./sanitize-urls.ts";

export interface PurifyLike {
  sanitize(dirty: string, config?: Record<string, unknown>): string;
  addHook?(
    hookName: string,
    cb: (currentNode: Element, hookEvent: unknown, config: unknown) => void,
  ): void;
  removeHook?(hookName: string): void;
  removeAllHooks?(): void;
}

export interface SanitizeOptions {
  allowRemoteImages: boolean;
  /** Injectable DOMPurify instance for Node/unit tests where global `window` is absent. */
  purify?: PurifyLike;
}

export interface SanitizeResult {
  html: string;
  blockedImages: number;
  hasTrackingPixel: boolean;
}

const FORBID_TAGS = [
  "script",
  "noscript",
  "template",
  "iframe",
  "frame",
  "frameset",
  "object",
  "embed",
  "applet",
  "form",
  "input",
  "button",
  "select",
  "textarea",
  "base",
  "link",
  "meta",
  "video",
  "audio",
  "track",
  "portal",
];

/** Attributes that may carry a navigable or loadable URL; scrubbed for script-like schemes. */
const URL_ATTRS = [
  "href",
  "xlink:href",
  "src",
  "poster",
  "action",
  "formaction",
  "background",
  "lowsrc",
  "dynsrc",
];

/** Attributes that make the browser fetch a resource on any element. */
const RESOURCE_ATTRS = [
  "src",
  "poster",
  "background",
  "lowsrc",
  "dynsrc",
  "data",
  "codebase",
];

/** Elements where `href` is a navigation link (user-initiated) rather than a fetched resource. */
const LINK_TAGS = new Set(["a", "area"]);

/** SVG presentation attributes that accept CSS `url(...)` values. */
const CSS_VALUE_ATTRS = [
  "fill",
  "stroke",
  "filter",
  "mask",
  "clip-path",
  "marker",
  "marker-start",
  "marker-mid",
  "marker-end",
  "cursor",
];

function parseDimension(raw: string | null): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase().replace(/px$/, "");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  return Number(cleaned);
}

function getInlineStyleProp(styleText: string, prop: string): string | null {
  const re = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, "i");
  const m = re.exec(styleText);
  return m ? m[1]!.trim().toLowerCase() : null;
}

// A tiny or hidden image exists only to tell the sender that the mail was opened.
function isTrackingPixel(el: Element, tag: string): boolean {
  if (tag !== "img" && tag !== "image") return false;
  const styleText = el.getAttribute("style") ?? "";

  const display = getInlineStyleProp(styleText, "display");
  if (display === "none") return true;
  const visibility = getInlineStyleProp(styleText, "visibility");
  if (visibility === "hidden") return true;
  const opacity = getInlineStyleProp(styleText, "opacity");
  if (opacity === "0" || opacity === "0.0") return true;

  const attrW = parseDimension(el.getAttribute("width"));
  const attrH = parseDimension(el.getAttribute("height"));
  const styleW = parseDimension(getInlineStyleProp(styleText, "width"));
  const styleH = parseDimension(getInlineStyleProp(styleText, "height"));

  const w = styleW ?? attrW;
  const h = styleH ?? attrH;

  if (w !== null && h !== null && w <= 1 && h <= 1) return true;
  if (w === 0 || h === 0) return true;

  return false;
}

function getDefaultPurify(): PurifyLike {
  if (typeof window === "undefined") {
    throw new Error(
      "sanitizeEmailHtml requires a purify instance outside the browser",
    );
  }
  return DOMPurify as unknown as PurifyLike;
}

/**
 * Sanitizes untrusted email HTML using DOMPurify.
 * Strips dangerous tags/handlers/URIs, enforces external link attributes,
 * removes 1x1/hidden tracking pixels, and optionally blocks remote images.
 *
 * Remote blocking is an allowlist (only `data:image/*` and `cid:` survive). The
 * rendering iframe additionally enforces a CSP (see `components/reader/frame-policy.ts`),
 * which is the primary control; this sanitizer is the second layer.
 */
export function sanitizeEmailHtml(
  html: string,
  options: SanitizeOptions,
): SanitizeResult {
  if (!html || !html.trim()) {
    return { html: "", blockedImages: 0, hasTrackingPixel: false };
  }

  const purify = options.purify ?? getDefaultPurify();
  const allowRemote = options.allowRemoteImages;
  let blockedImages = 0;
  let hasTrackingPixel = false;

  const afterAttributes = (node: Element) => {
    if (!node || node.nodeType !== 1) return;
    const tag = node.nodeName.toLowerCase();

    // 1. Always drop 1x1 or hidden tracking pixels.
    if (isTrackingPixel(node, tag)) {
      hasTrackingPixel = true;
      node.parentNode?.removeChild(node);
      return;
    }

    // 2. Scrub dangerous URLs on all URL-bearing attributes.
    for (const attr of URL_ATTRS) {
      const val = node.getAttribute(attr);
      if (val == null) continue;
      const isNavigation =
        ((attr === "href" || attr === "xlink:href") && LINK_TAGS.has(tag)) ||
        attr === "action" ||
        attr === "formaction";
      if (isDangerousUrl(val, !isNavigation)) {
        node.removeAttribute(attr);
      }
    }

    // 3. Rewrite links to open safely in a new tab.
    if (
      LINK_TAGS.has(tag) &&
      (node.hasAttribute("href") || node.hasAttribute("xlink:href"))
    ) {
      node.setAttribute("target", "_blank");
      node.setAttribute("rel", "noopener noreferrer");
    }

    // 4. Resource attributes: allowlist when remote content is blocked.
    let elementBlocked = false;
    let bgAttrBlocked = false;
    const originals: string[] = [];
    const remember = (v: string) => {
      originals.push(v);
    };

    for (const attr of RESOURCE_ATTRS) {
      const val = node.getAttribute(attr);
      if (val == null) continue;
      if (!val.trim()) {
        node.removeAttribute(attr);
        continue;
      }
      if (allowRemote || isLocalResource(val)) continue;
      remember(val);
      if ((attr === "src" && tag === "img") || attr === "poster") {
        node.setAttribute(attr, PLACEHOLDER_IMG);
      } else {
        if (attr === "background") bgAttrBlocked = true;
        node.removeAttribute(attr);
      }
      elementBlocked = true;
    }

    const srcset = node.getAttribute("srcset");
    if (srcset != null) {
      const res = rewriteSrcset(srcset, allowRemote);
      if (res.blocked) {
        remember(srcset);
        elementBlocked = true;
      }
      if (res.kept) node.setAttribute("srcset", res.kept);
      else node.removeAttribute("srcset");
    }

    // href / xlink:href on non-link elements (SVG image, use, feImage, pattern...) is a fetch.
    if (!LINK_TAGS.has(tag)) {
      for (const attr of ["href", "xlink:href"]) {
        const val = node.getAttribute(attr);
        if (val == null) continue;
        if (allowRemote || isLocalResource(val) || isFragmentRef(val)) continue;
        remember(val);
        node.removeAttribute(attr);
        elementBlocked = true;
      }
    }

    if (originals.length > 0) node.setAttribute("data-src", originals[0]!);
    if (elementBlocked) blockedImages += 1;

    // 5. CSS in presentation attributes and inline styles.
    for (const attr of CSS_VALUE_ATTRS) {
      const val = node.getAttribute(attr);
      if (val == null || !val.includes("(")) continue;
      const res = rewriteCss(val, allowRemote, "value");
      blockedImages += res.blockedCount;
      node.setAttribute(attr, res.css);
    }

    const styleAttr = node.getAttribute("style");
    if (styleAttr) {
      const res = rewriteCss(styleAttr, allowRemote, "inline", bgAttrBlocked);
      blockedImages += res.blockedCount;
      node.setAttribute("style", res.css);
    }

    // 6. <style> element text (HTML `STYLE` and SVG `style` alike).
    if (tag === "style" && node.textContent) {
      const res = rewriteCss(node.textContent, allowRemote, "stylesheet");
      blockedImages += res.blockedCount;
      node.textContent = res.css;
    }
  };

  purify.addHook?.("afterSanitizeAttributes", afterAttributes);
  try {
    const clean = purify.sanitize(html, {
      FORBID_TAGS,
      ALLOW_DATA_ATTR: false,
      ADD_ATTR: ["target", "rel", "data-src"],
      WHOLE_DOCUMENT: false,
      FORCE_BODY: true,
    });
    return { html: clean, blockedImages, hasTrackingPixel };
  } finally {
    purify.removeHook?.("afterSanitizeAttributes");
  }
}
