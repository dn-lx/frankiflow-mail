// SECURITY: normalises and splits CSS from received mail and tests it for anything
// that could fetch a resource. Used by sanitize-css.ts.

import { PLACEHOLDER_IMG } from "./sanitize-urls.ts";

// ---------------------------------------------------------------------------
// CSS
// ---------------------------------------------------------------------------

function decodeCssEscapes(css: string): string {
  return css.replace(
    /\\(?:([0-9a-fA-F]{1,6})(?:\r\n|[ \t\n\r\f])?|(\r\n|[\n\r\f])|([\s\S]))/g,
    (
      _m,
      hex: string | undefined,
      nl: string | undefined,
      ch: string | undefined,
    ) => {
      if (hex) {
        const cp = parseInt(hex, 16);
        if (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff))
          return "�";
        return String.fromCodePoint(cp);
      }
      if (nl) return "";
      return ch ?? "";
    },
  );
}

function removeCssComments(css: string): string {
  let out = css;
  let prev: string;
  do {
    prev = out;
    out = out.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, "");
  } while (out !== prev);
  return out;
}

/**
 * Brings CSS into a canonical form that is analysed *and emitted*, so what the
 * checks see is exactly what the browser parses: escapes are decoded, every
 * remaining backslash is dropped (no escape can survive), comments are removed,
 * and `<` is dropped so `<style>` text can never close its element.
 */
export function normalizeCss(css: string): string {
  const decoded = decodeCssEscapes(css)
    .replace(/\\/g, "")
    .replace(/[\u0000-\u0008\u000b\u000e-\u001f\u007f<]/g, "");
  let out = removeCssComments(decoded);
  let prev: string;
  do {
    prev = out;
    out = out.replace(/@import\b[^;]*(?:;|$)/gi, "");
  } while (out !== prev);
  return out.replace(/expression\s*\(/gi, "none(");
}

// Any CSS function that can take a URL. Over-matching (e.g. `url (`) is harmless.
export const CSS_FETCH_FN_RE =
  /(?<![\w-])(-webkit-image-set|image-set|-webkit-cross-fade|cross-fade|image|url|src)\s*\(/gi;

export function findClosingParen(text: string, from: number): number {
  let depth = 1;
  let quote: string | null = null;
  for (let i = from; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === "(") {
      depth += 1;
    } else if (ch === ")") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return text.length;
}

export function firstCssArgument(inner: string): string {
  const trimmed = inner.trim();
  const q = trimmed[0];
  if (q === '"' || q === "'") {
    const end = trimmed.indexOf(q, 1);
    return end === -1 ? trimmed.slice(1) : trimmed.slice(1, end);
  }
  return trimmed;
}

export function collectCssUrls(inner: string): string[] {
  const urls: string[] = [];
  for (const m of inner.matchAll(/(["'])([^"']*)\1/g)) urls.push(m[2]!);
  for (const m of inner.matchAll(/(?:url|src)\s*\(\s*([^)"'\s]+)/gi))
    urls.push(m[1]!);
  return urls;
}

/** Strictly well-formed inline image URLs. Anything else in CSS that can fetch counts as remote. */
const SAFE_DATA_URL_RE =
  /url\(\s*(?:"data:image\/[a-z0-9.+-]+(?:;[a-z0-9=._+-]+)*,[a-z0-9+/=%._~-]*"|'data:image\/[a-z0-9.+-]+(?:;[a-z0-9=._+-]+)*,[a-z0-9+/=%._~-]*'|data:image\/[a-z0-9.+-]+(?:;[a-z0-9=._+-]+)*,[a-z0-9+/=%._~-]*)\s*\)/gi;
const SAFE_FRAG_URL_RE =
  /url\(\s*(?:"#[a-z0-9_.:-]+"|'#[a-z0-9_.:-]+'|#[a-z0-9_.:-]+)\s*\)/gi;
const CSS_FETCH_HINT_RE =
  /url\s*\(|image-set|image\s*\(|cross-fade|@import|src\s*\(|expression\s*\(|\\/i;

export function isStrictlyLocalCss(css: string): boolean {
  const rest = css
    .split(`url("${PLACEHOLDER_IMG}")`)
    .join("")
    .replace(SAFE_DATA_URL_RE, "")
    .replace(SAFE_FRAG_URL_RE, "");
  return !CSS_FETCH_HINT_RE.test(rest);
}

/**
 * Splits a CSS string at a top-level delimiter (`;` or `}`), respecting quotes and parentheses.
 */
export function splitCssTopLevel(css: string, delimiter: ";" | "}"): string[] {
  const parts: string[] = [];
  let start = 0;
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < css.length; i += 1) {
    const ch = css[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === "(") {
      depth += 1;
    } else if (ch === ")") {
      if (depth > 0) depth -= 1;
    } else if (depth === 0 && ch === delimiter) {
      parts.push(css.slice(start, delimiter === "}" ? i + 1 : i));
      start = i + 1;
    }
  }
  const tail = css.slice(start);
  if (tail.trim()) parts.push(tail);
  return parts;
}
