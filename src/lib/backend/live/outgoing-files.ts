// Turns attachments and inline images into what the send function expects.
// Keep the numbers in step with src/components/composer/limits.ts (the composer checks them first).

export const MAX_FILE = 50 * 1024 * 1024;
export const MAX_TOTAL = 60 * 1024 * 1024;
export const MAX_FILES = 14;
/** Above this combined raw size every file is staged; at or below it files are sent as base64. */
export const STAGE_ABOVE = 2 * 1024 * 1024;
/** The send request (JSON incl. body and inline images) must stay under Netlify's 6 MB request limit. */
export const MAX_REQUEST_BYTES = 6_000_000;

export interface FilePayload { filename: string; content: string; contentType: string; contentId?: string }
/** A file uploaded beforehand (see upload-parts.ts): no `content`. */
export interface StagedPayload { uploadId: string; size: number; filename: string; contentType: string; contentId?: string }
export type OutgoingFile = FilePayload | StagedPayload;
/** Uploads one file and returns its id. Present only when the files must be staged. */
export type Stager = (blob: Blob) => Promise<{ uploadId: string; size: number }>;

export function encodeBytes(bytes: Uint8Array): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

export function isBase64(content: string): boolean {
  const clean = content.replace(/\s/g, '');
  return Boolean(clean) && clean.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(clean);
}

/** Decoded size of a base64 string (whitespace ignored). */
export function base64Size(content: string): number {
  const clean = content.replace(/\s/g, '');
  return Math.max(0, clean.length * 3 / 4 - (clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0));
}

export const isStaged = (file: OutgoingFile): file is StagedPayload => 'uploadId' in file;

/** True when the files together are over 2 MiB raw: all of them (inline images too) are staged. */
export function mustStage(rawSizes: readonly number[]): boolean {
  return rawSizes.reduce((sum, size) => sum + size, 0) > STAGE_ABOVE;
}

/** Staged (no content) or small base64. A large blob is never turned into base64. */
export async function payloadFromBlob(
  blob: Blob,
  meta: { filename: string; contentType: string; contentId?: string },
  stage?: Stager,
): Promise<OutgoingFile> {
  if (blob.size > MAX_FILE) throw new Error('send:failed');
  const common = { filename: meta.filename, contentType: meta.contentType, ...(meta.contentId ? { contentId: meta.contentId } : {}) };
  if (stage) {
    const staged = await stage(blob);
    return { uploadId: staged.uploadId, size: staged.size, ...common };
  }
  if (blob.size > STAGE_ABOVE) throw new Error('send:failed');
  return { ...common, content: encodeBytes(new Uint8Array(await blob.arrayBuffer())) };
}

/** Inline images as sent: unchanged base64, or staged when `stage` is given. */
export async function stageInline(files: FilePayload[], stage?: Stager): Promise<OutgoingFile[]> {
  if (!stage) return files;
  const out: OutgoingFile[] = [];
  for (const file of files) {
    if (!isBase64(file.content)) throw new Error('send:failed');
    const binary = atob(file.content.replace(/\s/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    out.push(await payloadFromBlob(new Blob([bytes], { type: file.contentType }), file, stage));
  }
  return out;
}

// Images pasted into the text are sent as attached files that the HTML points to (cid:),
// because many mail programs do not show images embedded as data.
export function extractInlineImages(html: string): { html: string; attachments: FilePayload[] } {
  const template = document.createElement('template');
  template.innerHTML = html;
  const attachments: FilePayload[] = [];
  template.content.querySelectorAll('img').forEach((image, index) => {
    const match = (image.getAttribute('src') || '').match(/^data:(image\/(?:png|jpe?g|gif|webp));base64,(.+)$/i);
    if (!match) return;
    const contentType = match[1].toLowerCase();
    const extension = contentType.includes('png') ? 'png' : contentType.includes('webp') ? 'webp'
      : contentType.includes('gif') ? 'gif' : 'jpg';
    const contentId = `ff-inline-${Date.now()}-${index}@frankiflow`;
    attachments.push({ filename: `inline-${index + 1}.${extension}`, content: match[2], contentType, contentId });
    image.setAttribute('src', `cid:${contentId}`);
  });
  return { html: template.innerHTML, attachments };
}

// Checks the file limits before the request, so the user gets an error without a wasted upload.
export function validateFiles(files: OutgoingFile[]): void {
  if (files.length > MAX_FILES) throw new Error('send:failed');
  let total = 0;
  let inlineBase64 = 0;
  for (const file of files) {
    if (!file.filename.trim()) throw new Error('send:failed');
    let size: number;
    if (isStaged(file)) {
      if ('content' in file || !file.uploadId || !Number.isInteger(file.size) || file.size <= 0) throw new Error('send:failed');
      size = file.size;
    } else {
      if (!isBase64(file.content)) throw new Error('send:failed');
      size = base64Size(file.content);
      inlineBase64 += size;
    }
    total += size;
    if (size > MAX_FILE || total > MAX_TOTAL) throw new Error('send:failed');
  }
  // Base64 is only for small sets: a large blob is never sent that way.
  if (inlineBase64 > STAGE_ABOVE) throw new Error('send:failed');
}

/** True when the serialized request fits under the request limit. */
export function requestFits(json: string): boolean {
  return new TextEncoder().encode(json).length <= MAX_REQUEST_BYTES;
}
