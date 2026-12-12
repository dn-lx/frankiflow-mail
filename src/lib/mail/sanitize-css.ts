// SECURITY: rewrites CSS from received mail so it cannot load remote or dangerous
// resources. Used by sanitize.ts.

import {
  CSS_FETCH_FN_RE,
  collectCssUrls,
  findClosingParen,
  firstCssArgument,
  isStrictlyLocalCss,
  normalizeCss,
  splitCssTopLevel,
} from "./sanitize-css-parse.ts";
import {
  PLACEHOLDER_IMG,
  isDangerousUrl,
  isFragmentRef,
  isLocalResource,
} from "./sanitize-urls.ts";

const WHITE_TEXT_COLOR_RE =
  /^(?:#(?:fff|ffffff|fefefe|f8fafc|f9fafb|f1f5f9|f3f4f6|fafafa|f5f5f5|eee|eeeeee)|white|rgb\(\s*2[45]\d\s*,\s*2[45]\d\s*,\s*2[45]\d\s*\)|rgba\(\s*2[45]\d\s*,\s*2[45]\d\s*,\s*2[45]\d\s*,[^)]+\))(?:\s*!important)?$/i;

const DARK_BG_COLOR_RE =
  /#(?:[0-7][0-9a-f]{5}|[0-7][0-9a-f]{2})\b|\b(?:black|navy|darkslategray|darkslateblue|midnightblue|indigo|maroon|darkgreen|darkblue)\b|rgb\(\s*(?:[0-9]|[1-9]\d|1[01]\d)\s*,/i;

function hasSolidBackgroundInDecls(decls: string[]): boolean {
  for (const d of decls) {
    const colon = d.indexOf(":");
    if (colon === -1) continue;
    const prop = d.slice(0, colon).trim().toLowerCase();
    const val = d.slice(colon + 1).trim();
    if (
      (prop === "background-color" || prop === "background") &&
      DARK_BG_COLOR_RE.test(val)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Rewrites a declaration list (either an inline `style` attribute or the body of a CSS `{ ... }` rule)
 * per declaration:
 * - replaces remote `url(...)` / `image-set(...)` with `none` (or placeholder for non-background properties)
 * - applies the fail-closed check per declaration so one malformed declaration doesn't wipe out the rest
 * - when a remote background image was blocked on a rule/element that has no dark fallback background-color,
 *   neutralises white/near-white `color` declarations on the same rule/element so text remains visible.
 */
function rewriteDeclarationBlock(
  blockCss: string,
  allowRemoteImages: boolean,
  alreadyHasBgBlocked = false,
): { css: string; blockedCount: number; bgBlocked: boolean } {
  const rawDecls = splitCssTopLevel(blockCss, ";");
  let blockedCount = 0;
  let bgBlocked = alreadyHasBgBlocked;
  const keptDecls: string[] = [];

  for (const decl of rawDecls) {
    const trimmed = decl.trim();
    if (!trimmed) continue;
    const colon = trimmed.indexOf(":");
    const prop =
      colon !== -1 ? trimmed.slice(0, colon).trim().toLowerCase() : "";
    const isBgProp = prop === "background" || prop === "background-image";

    const res = rewriteSingleCssFragment(trimmed, allowRemoteImages, isBgProp);
    blockedCount += res.blockedCount;
    if (res.blockedCount > 0 && isBgProp) {
      bgBlocked = true;
    }
    if (res.css.trim()) {
      keptDecls.push(res.css.trim());
    }
  }

  if (
    !allowRemoteImages &&
    bgBlocked &&
    !hasSolidBackgroundInDecls(keptDecls)
  ) {
    for (let i = 0; i < keptDecls.length; i += 1) {
      const d = keptDecls[i]!;
      const colon = d.indexOf(":");
      if (colon === -1) continue;
      const prop = d.slice(0, colon).trim().toLowerCase();
      const val = d.slice(colon + 1).trim();
      if (prop === "color" && WHITE_TEXT_COLOR_RE.test(val)) {
        keptDecls[i] = "color: #1b2430";
      }
    }
  }

  return { css: keptDecls.join("; "), blockedCount, bgBlocked };
}

function rewriteSingleCssFragment(
  fragment: string,
  allowRemoteImages: boolean,
  useNoneForBlockedUrl = false,
): { css: string; blockedCount: number } {
  let blockedCount = 0;
  let out = "";
  let pos = 0;
  const re = new RegExp(CSS_FETCH_FN_RE.source, "gi");
  let m: RegExpExecArray | null;
  while ((m = re.exec(fragment)) !== null) {
    const start = m.index;
    const argStart = start + m[0].length;
    const close = findClosingParen(fragment, argStart);
    const end = Math.min(close + 1, fragment.length);
    const name = m[1]!.toLowerCase();
    const inner = fragment.slice(argStart, close);
    let replacement = fragment.slice(start, end);

    if (name === "url" || name === "src") {
      const value = firstCssArgument(inner);
      if (!value.trim() || isDangerousUrl(value, true)) {
        replacement = "none";
      } else if (
        !allowRemoteImages &&
        !isLocalResource(value) &&
        !isFragmentRef(value)
      ) {
        blockedCount += 1;
        replacement = useNoneForBlockedUrl
          ? "none"
          : `url("${PLACEHOLDER_IMG}")`;
      }
    } else {
      const urls = collectCssUrls(inner);
      if (urls.some((u) => isDangerousUrl(u, true))) {
        replacement = "none";
      } else if (
        !allowRemoteImages &&
        urls.some((u) => !isLocalResource(u) && !isFragmentRef(u))
      ) {
        blockedCount += 1;
        replacement = "none";
      }
    }

    out += fragment.slice(pos, start) + replacement;
    pos = end;
    re.lastIndex = end;
  }
  out += fragment.slice(pos);

  if (!allowRemoteImages && !isStrictlyLocalCss(out)) {
    return { css: "", blockedCount: Math.max(blockedCount, 1) };
  }
  return { css: out, blockedCount };
}

// Styles can load things from the internet too, so each style rule is checked.
function rewriteCssRules(
  text: string,
  allowRemoteImages: boolean,
): { css: string; blockedCount: number } {
  let blockedCount = 0;
  const outRules: string[] = [];

  for (const rule of splitCssTopLevel(text, "}")) {
    const openBrace = rule.indexOf("{");
    const closeBrace = rule.lastIndexOf("}");
    if (openBrace === -1 || closeBrace === -1 || closeBrace < openBrace) {
      const res = rewriteSingleCssFragment(rule, allowRemoteImages, false);
      blockedCount += res.blockedCount;
      if (res.css.trim()) outRules.push(res.css);
      continue;
    }
    const selector = rule.slice(0, openBrace).trim();
    const body = rule.slice(openBrace + 1, closeBrace);
    if (!allowRemoteImages && !isStrictlyLocalCss(selector)) {
      blockedCount += 1;
      continue;
    }
    if (selector.startsWith("@") && body.includes("{")) {
      const innerRes = rewriteCssRules(body, allowRemoteImages);
      blockedCount += innerRes.blockedCount;
      if (innerRes.css.trim()) {
        outRules.push(`${selector}{${innerRes.css}}`);
      }
    } else {
      const declRes = rewriteDeclarationBlock(body, allowRemoteImages, false);
      blockedCount += declRes.blockedCount;
      if (declRes.css.trim()) {
        outRules.push(`${selector}{${declRes.css}}`);
      }
    }
  }

  const joined = outRules.join("\n");
  if (!allowRemoteImages && !isStrictlyLocalCss(joined)) {
    return { css: "", blockedCount: Math.max(blockedCount, 1) };
  }
  return { css: joined, blockedCount };
}

export function rewriteCss(
  css: string,
  allowRemoteImages: boolean,
  mode: "stylesheet" | "inline" | "value" = "stylesheet",
  alreadyHasBgBlocked = false,
): { css: string; blockedCount: number } {
  const text = normalizeCss(css);
  if (mode === "value") {
    return rewriteSingleCssFragment(text, allowRemoteImages, false);
  }
  if (mode === "inline" || !text.includes("{")) {
    const res = rewriteDeclarationBlock(
      text,
      allowRemoteImages,
      alreadyHasBgBlocked,
    );
    if (!allowRemoteImages && !isStrictlyLocalCss(res.css)) {
      return { css: "", blockedCount: Math.max(res.blockedCount, 1) };
    }
    return { css: res.css, blockedCount: res.blockedCount };
  }
  return rewriteCssRules(text, allowRemoteImages);
}
