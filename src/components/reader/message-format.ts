// Pure helpers for showing a message: the short recipient line and the HTML / plain
// text decision. Used by MessageView.

import type { TranslateVars } from "@/lib/i18n";

function shortRecipientName(
  raw: string,
  userSet: Set<string>,
  meLabel: string,
): string {
  const cleaned = raw.trim();
  const angleMatch = /^(.*?)<([^>]+)>$/.exec(cleaned);
  const addr = (angleMatch ? angleMatch[2]! : cleaned).trim().toLowerCase();
  if (userSet.has(addr)) return meLabel;
  if (angleMatch && angleMatch[1]!.trim()) {
    return angleMatch[1]!
      .trim()
      .replace(/^["']|["']$/g, "")
      .split(/\s+/)[0]!;
  }
  return addr.split("@")[0] || cleaned;
}

export function formatRecipientSummary(
  to: string[],
  cc: string[],
  userAddresses: string[],
  t: (key: string, vars?: TranslateVars) => string,
): string {
  const all = [...to, ...cc].filter(Boolean);
  if (all.length === 0) return "";
  const userSet = new Set(userAddresses.map((a) => a.toLowerCase()));
  const meLabel = t("reader.toMe");
  const names = all.map((r) => shortRecipientName(r, userSet, meLabel));
  const shown = names.slice(0, 2).join(", ");
  const extra = names.length > 2 ? ` +${names.length - 2}` : "";
  return t("reader.toPrefix", { list: `${shown}${extra}` });
}

/**
 * Checks whether `htmlBody` carries rich HTML (tables, images, styles, headings, links, formatting)
 * as opposed to plain text auto-wrapped in `<p>` / `<br>` tags.
 * Plain-text messages render directly on the themed card surface (avoiding bright white glare in dark mode),
 * while rich HTML / newsletters or messages with no `textBody` render in the sandboxed `<SafeHtmlFrame>`.
 */
export function isRichHtmlBody(htmlBody: string, textBody: string): boolean {
  const trimmed = htmlBody.trim();
  if (!trimmed) return false;
  if (!textBody || !textBody.trim()) return true;
  if (
    /<(style|table|img|picture|svg|video|audio|iframe|form|ul|ol|li|h[1-6]|blockquote|hr|div|span|a|b|strong|i|em|u|code|pre|font|center)\b/i.test(
      trimmed,
    )
  ) {
    return true;
  }
  if (
    /\s(style|class|bgcolor|background|color|width|height|align)=/i.test(
      trimmed,
    )
  ) {
    return true;
  }
  return false;
}
