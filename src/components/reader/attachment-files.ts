// Pure helpers for mail attachments: size text, type checks and the browser download.
// Used by the attachment list under a message.

import type { AttachmentMeta } from "@/lib/backend/types";

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

export function isImageAttachment(attachment: AttachmentMeta): boolean {
  return attachment.contentType.toLowerCase().startsWith("image/");
}

/** Only a declared `application/pdf` may be opened in a tab; the filename is attacker-controlled. */
export function isPdfAttachment(attachment: AttachmentMeta): boolean {
  return attachment.contentType.trim().toLowerCase() === "application/pdf";
}

/** A `data:` URL must itself declare `application/pdf` before it may be opened. */
export function canOpenAsPdf(url: string): boolean {
  const trimmed = url.trim();
  if (/^data:/i.test(trimmed))
    return /^data:application\/pdf[;,]/i.test(trimmed);
  return /^(blob:|https:)/i.test(trimmed);
}

export function triggerDownload(url: string, filename: string): void {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
}
