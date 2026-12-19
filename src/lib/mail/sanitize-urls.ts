// SECURITY: decides which URLs in received mail are dangerous or remote.
// Used by sanitize.ts and sanitize-css*.ts. Change with care (tests/sanitize.test.ts).

// Neutral 1x1 transparent GIF used as a placeholder when remote images are blocked.
export const PLACEHOLDER_IMG =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

function normalizeUrl(raw: string): string {
  // Browsers strip leading/trailing C0 controls and spaces and drop tab/newline anywhere.
  return raw.replace(/[\u0000- \u007f]/g, "").toLowerCase();
}

/**
 * Allowlist: the only resource URLs that never reach the network are inline
 * `data:image/*` and `cid:` (inline MIME parts). Everything else counts as remote,
 * including scheme-relative, backslash and scheme-without-slashes spellings.
 */
export function isLocalResource(raw: string): boolean {
  const val = normalizeUrl(raw);
  return val.startsWith("cid:") || /^data:image\/[a-z0-9.+-]+[;,]/.test(val);
}

/** A same-document fragment reference (`#id`), used by SVG `use`, gradients etc. */
export function isFragmentRef(raw: string): boolean {
  return normalizeUrl(raw).startsWith("#");
}

export function isDangerousUrl(raw: string, allowDataImage: boolean): boolean {
  const val = normalizeUrl(raw);
  if (val.startsWith("javascript:") || val.startsWith("vbscript:")) return true;
  if (val.startsWith("data:")) {
    if (!allowDataImage) return true;
    return !/^data:image\/[a-z0-9.+-]+[;,]/.test(val);
  }
  return false;
}

// ---------------------------------------------------------------------------
// srcset
// ---------------------------------------------------------------------------

export function rewriteSrcset(
  srcset: string,
  allowRemoteImages: boolean,
): { kept: string | null; blocked: boolean } {
  const parts = srcset
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  let blocked = false;
  const safeParts: string[] = [];
  for (const part of parts) {
    const [url] = part.split(/\s+/);
    if (!url || isDangerousUrl(url, true)) continue;
    if (!allowRemoteImages && !isLocalResource(url)) {
      blocked = true;
      continue;
    }
    safeParts.push(part);
  }
  return { kept: safeParts.length > 0 ? safeParts.join(", ") : null, blocked };
}
