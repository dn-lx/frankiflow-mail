// Attachment limits for the composer. Pure, no path aliases: tested directly in Node.
// Inline `data:image/*` images in the body are sent as attachments too (docs/v2/live-contract.md
// section 5), so they count toward the file count and the total size.

/** Limits from docs/v2/live-contract.md section 5 (lower than the 20 MB product limit). */
export const MAX_FILE_BYTES = 8 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 18 * 1024 * 1024;
export const MAX_FILES = 14;
/** Largest pasted image that is inlined instead of attached. */
export const INLINE_IMAGE_LIMIT = 1.5 * 1024 * 1024;

export interface InlineStats {
  count: number;
  /** Decoded bytes. */
  bytes: number;
  /** Decoded size of the largest single image (each one must fit the per-file limit). */
  largest?: number;
}

/** Decoded size of a base64 string (whitespace ignored). */
export function base64Bytes(b64: string): number {
  const clean = b64.replace(/\s+/g, '');
  if (!clean) return 0;
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
}

const INLINE_IMG = /<img\b[^>]*?\bsrc\s*=\s*(["'])data:image\/[a-z0-9.+-]+;base64,([^"']*)\1/gi;

/** Inline data images in composer HTML: how many, and their decoded size. */
export function inlineImageStats(html: string): InlineStats {
  let count = 0;
  let bytes = 0;
  let largest = 0;
  for (const match of html.matchAll(INLINE_IMG)) {
    const size = base64Bytes(match[2]);
    count += 1;
    bytes += size;
    if (size > largest) largest = size;
  }
  return { count, bytes, largest };
}

export type LimitProblem =
  | { kind: 'file'; name: string }
  /** An image in the text is larger than the per-file limit. */
  | { kind: 'inlineFile'; bytes: number }
  | { kind: 'count'; count: number }
  | { kind: 'total'; bytes: number }
  | null;

/** Checks the whole set (attached files plus inline images) against the send limits. */
export function checkAttachmentLimits(
  files: readonly { filename: string; size: number }[],
  inline: InlineStats = { count: 0, bytes: 0 },
): LimitProblem {
  const big = files.find((f) => f.size > MAX_FILE_BYTES);
  if (big) return { kind: 'file', name: big.filename };
  if ((inline.largest ?? 0) > MAX_FILE_BYTES) return { kind: 'inlineFile', bytes: inline.largest ?? 0 };
  const count = files.length + inline.count;
  if (count > MAX_FILES) return { kind: 'count', count };
  const bytes = files.reduce((sum, f) => sum + f.size, 0) + inline.bytes;
  if (bytes > MAX_TOTAL_BYTES) return { kind: 'total', bytes };
  return null;
}

/**
 * Checks one batch (for example a paste with regular files and images to inline) as a whole,
 * before anything is added: existing attachments, images already in the text, images still
 * being read from earlier pastes, plus every new file and image. Null means the whole batch fits.
 */
export function checkBatchLimits(
  existing: readonly { filename: string; size: number }[],
  inline: InlineStats,
  addedFiles: readonly { filename: string; size: number }[],
  addedInline: readonly { filename: string; size: number }[],
): LimitProblem {
  // Only the new items are checked one by one: a problem that is already there is reported on send.
  const big = [...addedFiles, ...addedInline].find((f) => f.size > MAX_FILE_BYTES);
  if (big) return { kind: 'file', name: big.filename };
  const sum = (list: readonly { size: number }[]) => list.reduce((n, f) => n + f.size, 0);
  const count = existing.length + inline.count + addedFiles.length + addedInline.length;
  if (count > MAX_FILES) return { kind: 'count', count };
  const bytes = sum(existing) + inline.bytes + sum(addedFiles) + sum(addedInline);
  if (bytes > MAX_TOTAL_BYTES) return { kind: 'total', bytes };
  return null;
}
