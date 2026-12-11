// Turns attachments and inline images into what the send function expects.

export const MAX_FILE = 8 * 1024 * 1024;
const MAX_TOTAL = 18 * 1024 * 1024;
export interface FilePayload { filename: string; content: string; contentType: string; contentId?: string }

export function encodeBytes(bytes: Uint8Array): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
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
export function validateFiles(files: FilePayload[]): void {
  if (files.length > 14) throw new Error('send:failed');
  let total = 0;
  for (const file of files) {
    const content = file.content.replace(/\s/g, '');
    if (!file.filename.trim() || !content || content.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(content)) throw new Error('send:failed');
    const size = content.length * 3 / 4 - (content.endsWith('==') ? 2 : content.endsWith('=') ? 1 : 0);
    total += size;
    if (size > MAX_FILE || total > MAX_TOTAL) throw new Error('send:failed');
  }
}
