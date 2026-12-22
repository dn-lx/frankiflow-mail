// Large files: takes staged uploads, keeps each email within the provider's size limit by sending
// the largest files as expiring download links, and adds those links to the outgoing email.
import { HttpError } from "./attachments.mjs";

// Resend accepts about 40 MB per email, counted with attachments in base64; leave room for the body.
export const ATTACHMENT_BUDGET = 39_000_000;
export const LINK_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

export const base64Length = (size) => Math.ceil(size / 3) * 4;
const sizeOf = (file) => file.bytes ? file.bytes.length : file.size;
export const toBase64 = (bytes) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("base64");

// Picks the files to send as links: the largest files without a contentId first, until the rest
// fits the budget. Inline images (contentId) are never linked, so they must fit on their own.
export function linkedFiles(files) {
  let total = files.reduce((sum, file) => sum + base64Length(sizeOf(file)), 0);
  const linked = new Set();
  for (const file of files.filter(file => !file.contentId).sort((a, b) => sizeOf(b) - sizeOf(a))) {
    if (total <= ATTACHMENT_BUDGET) break;
    linked.add(file);
    total -= base64Length(sizeOf(file));
  }
  if (total > ATTACHMENT_BUDGET) throw new HttpError("Inline images are too large to send in one email.");
  return linked;
}

// Takes each staged upload, which consumes it. Call only after sign-in, sender permission and
// every count and size check have passed.
export async function resolveUploads(files, userId, takeUpload) {
  const resolved = [];
  for (const file of files) {
    if (file.bytes) { resolved.push(file); continue; }
    let bytes;
    try { bytes = await takeUpload(userId, file.uploadId, file.size); }
    catch (error) {
      const status = Number(error?.status ?? error?.statusCode);
      if (status >= 400 && status < 500) throw new HttpError("send:upload-missing", 410);
      throw error;
    }
    if (!(bytes instanceof Uint8Array)) throw new HttpError("send:upload-missing", 410);
    // The limits were checked with the declared size; the actual file must match it.
    if (bytes.length !== file.size) throw new HttpError("send:upload-mismatch");
    resolved.push({ filename: file.filename, contentType: file.contentType, ...(file.contentId ? { contentId: file.contentId } : {}), bytes });
  }
  return resolved;
}

function safeUrl(value) {
  let url = null;
  try { url = new URL(String(value)); } catch { /* rejected below */ }
  const local = url?.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
  if (!url || !(url.protocol === "https:" || local) || url.username || url.password) throw new Error("The download link service returned an invalid URL.");
  return url.href;
}

// Creates a download link for each linked file from its archived copy (records match files by index).
export async function createLinks(files, records, linked, availableAt, createShare) {
  const links = [];
  for (const [index, file] of files.entries()) {
    if (!linked.has(file)) continue;
    const url = await createShare({ path: records[index].storage_path, filename: file.filename, size: file.bytes.length, availableAt });
    links.push({ filename: file.filename, size: file.bytes.length, url: safeUrl(url) });
  }
  return links;
}

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const oneLine = (value) => String(value).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").trim();
const megabytes = (size) => `${(size / 1024 / 1024).toFixed(1)} MB`;

// Adds the links below the message for the provider only; the saved copy keeps its own bodies.
// A text-only email stays text-only, and an HTML email with no text keeps letting the provider derive it.
export function withLinks({ text, html }, links, availableAt) {
  if (!links.length) return { text, html };
  const until = `${new Date(availableAt + LINK_DAYS * DAY).toISOString().slice(0, 16).replace("T", " ")} UTC`;
  const heading = `Download links, valid for ${LINK_DAYS} days (until ${until}):`;
  const textBlock = [heading, ...links.map(link => `- ${oneLine(link.filename)} (${megabytes(link.size)}): ${link.url}`)].join("\n");
  const htmlBlock = `<div style="margin-top:16px"><p>${escapeHtml(heading)}</p><ul>${links.map(link =>
    `<li><a href="${escapeHtml(link.url)}">${escapeHtml(oneLine(link.filename))}</a> (${megabytes(link.size)})</li>`).join("")}</ul></div>`;
  const end = html ? (Array.from(html.matchAll(/<\/body\s*>/gi)).at(-1)?.index ?? -1) : -1;
  return {
    text: text ? `${text}\n\n${textBlock}` : html ? text : textBlock,
    html: html && (end < 0 ? html + htmlBlock : html.slice(0, end) + htmlBlock + html.slice(end)),
  };
}
