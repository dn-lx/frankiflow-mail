// Attached files: checking uploads, keeping our own copy, and fetching lost ones back.

export const BUCKET = "frankiflow-mail-attachments";
export const MAX_FILE = 8 * 1024 * 1024;
export const MAX_TOTAL = 18 * 1024 * 1024;
// Staged uploads (sent as an uploadId instead of base64 content) may be larger.
export const MAX_STAGED_FILE = 50 * 1024 * 1024;
export const MAX_COMBINED = 60 * 1024 * 1024;
export const cleanText = (value, max = 100000) => String(value ?? "").slice(0, max);

export class HttpError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
export function checked(result) {
  if (result.error) throw new Error(result.error.message || "Mail storage request failed");
  return result.data;
}
// Validates all files (count, sizes, encoding) before anything is stored or sent. Staged uploads
// are only described here; their bytes are taken later by resolveUploads in large-files.mjs.
export function decodeAttachments(input) {
  if (input == null) return [];
  if (!Array.isArray(input) || input.length > 14) throw new HttpError("Attach at most 14 files.");
  let total = 0, combined = 0;
  const files = input.map((item) => {
    const filename = cleanText(item?.filename, 180).trim();
    if (item?.uploadId != null) {
      const { uploadId, size } = item;
      if (!filename || item.content != null || typeof uploadId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(uploadId) || !Number.isSafeInteger(size) || size < 1)
        throw new HttpError("An attachment has an invalid filename or upload reference.");
      if (size > MAX_STAGED_FILE) throw new HttpError("Each attachment must be 50 MB or smaller.");
      combined += size;
      const contentType = cleanText(item.contentType || "application/octet-stream", 120).replace(/[\r\n]/g, "");
      return { filename, contentType, ...(item.contentId ? { contentId: cleanText(item.contentId, 240) } : {}), uploadId, size };
    }
    const content = typeof item?.content === "string" ? item.content.replace(/\s/g, "") : "";
    if (!filename || !content || content.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(content))
      throw new HttpError("An attachment has an invalid filename or base64 content.");
    if (content.length > Math.ceil(MAX_FILE / 3) * 4) throw new HttpError("Each attachment must be 8 MB or smaller.");
    let bytes;
    try { bytes = Uint8Array.from(atob(content), c => c.charCodeAt(0)); }
    catch { throw new HttpError("An attachment could not be decoded."); }
    total += bytes.length;
    combined += bytes.length;
    if (bytes.length > MAX_FILE || total > MAX_TOTAL) throw new HttpError("Attachments must be 8 MB each and 18 MB combined or smaller.");
    const contentType = cleanText(item.contentType || "application/octet-stream", 120).replace(/[\r\n]/g, "");
    return { filename, content, contentType, ...(item.contentId ? { contentId: cleanText(item.contentId, 240) } : {}), bytes };
  });
  if (combined > MAX_COMBINED) throw new HttpError("Attachments must be 60 MB combined or smaller.");
  return files;
}
// Stores our own copy of each sent file.
export async function archiveFiles(client, message, files, { repair = false } = {}) {
  const records = [];
  for (const file of files) {
    const id = file.archiveId || crypto.randomUUID();
    const record = { id, message_id: message.id, filename: file.filename, content_type: file.contentType,
      size_bytes: file.bytes.length, storage_path: file.archivePath || `${message.account_id}/${message.id}/${id}` };
    if (repair) checked(await client.from("frankiflow_mail_attachments").upsert(record, { onConflict: "id" }));
    else checked(await client.from("frankiflow_mail_attachments").insert(record));
    // The metadata row also authorizes authenticated cleanup if this upload fails.
    checked(await client.storage.from(BUCKET).upload(record.storage_path, file.bytes, { contentType: file.contentType, upsert: repair }));
    records.push(record);
  }
  return records;
}
// The same input always gives the same id, so repeating a repair does not create duplicates.
async function deterministicId(value) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  hash[6] = (hash[6] & 15) | 80;
  hash[8] = (hash[8] & 63) | 128;
  const hex = Array.from(hash.slice(0, 16), n => n.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
async function downloadFile(url, fetchImpl) {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:") throw new Error("The provider returned an invalid attachment URL.");
  const response = await fetchImpl(url, { redirect: "error" });
  if (!response.ok || !response.body) throw new Error("The original attachment could not be downloaded.");
  const reader = response.body.getReader(), chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > MAX_FILE) throw new Error("The original attachment exceeds 8 MB.");
      chunks.push(value);
    }
  } catch (error) { await reader.cancel().catch(() => {}); throw error; }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}
// Waits and tries again when Resend says we are asking too often.
async function providerLookup(operation) {
  for (let attempt = 0; ; attempt++) {
    const result = await operation();
    if (attempt < 3 && (result.error?.statusCode === 429 || result.error?.name === "rate_limit_exceeded")) {
      await new Promise(resolve => setTimeout(resolve, 1100 * (attempt + 1)));
      continue;
    }
    return checked(result);
  }
}
// Repair tool: fetches the files of an already sent mail back from Resend and stores them.
export async function recoverAttachments(client, resend, message, fetchImpl = fetch) {
  if (message.direction !== "outbound") throw new HttpError("Only sent attachments can be recovered from the sending provider.");
  const emailId = message.resend_email_id || message.provider_message_id;
  if (!emailId) throw new HttpError("This message has no sending-provider reference.");
  const files = [];
  const existing = checked(await client.from("frankiflow_mail_attachments").select("id,filename,size_bytes,storage_path").eq("message_id", message.id)) || [];
  const reused = new Set();
  let after;
  let total = 0;
  do {
    const page = await providerLookup(() => resend.emails.attachments.list({ emailId, limit: 100, ...(after ? { after } : {}) }));
    for (const item of page?.data || []) {
      if (files.length >= 14) throw new Error("The provider returned more than 14 attachments.");
      const attachment = await providerLookup(() => resend.emails.attachments.get({ emailId, id: item.id }));
      const bytes = await downloadFile(attachment.download_url, fetchImpl);
      if (Number.isFinite(attachment.size) && bytes.length !== attachment.size) throw new Error("The recovered attachment size does not match the provider's original.");
      total += bytes.length;
      if (total > MAX_TOTAL) throw new Error("Recovered attachments exceed 18 MB combined.");
      const filename = cleanText(attachment.filename || item.filename || "Attachment", 180);
      let match;
      for (const candidate of existing) {
        if (reused.has(candidate.id) || candidate.filename !== filename || Number(candidate.size_bytes) !== bytes.length) continue;
        const stored = await client.storage.from(BUCKET).download(candidate.storage_path);
        if (stored.error || !stored.data) continue;
        const original = new Uint8Array(await stored.data.arrayBuffer());
        if (original.length === bytes.length && original.every((value, index) => value === bytes[index])) { match = candidate; reused.add(candidate.id); break; }
      }
      files.push({ filename, contentType: cleanText(attachment.content_type || "application/octet-stream", 120), bytes,
        archiveId: match?.id || await deterministicId(`${message.id}:${item.id}`), archivePath: match?.storage_path });
    }
    const next = page?.has_more ? page.data.at(-1)?.id : undefined;
    if (page?.has_more && (!next || next === after)) throw new Error("The provider attachment listing could not be completed.");
    after = next;
  } while (after);
  if (!files.length) throw new HttpError("The provider no longer has attachments for this message. Keep the original file; do not resend the email.", 404);
  const records = await archiveFiles(client, message, files, { repair: true });
  checked(await client.from("frankiflow_mail_messages").update({ has_attachments: true }).eq("id", message.id));
  return { ok: true, recovered: records.length, mail_message_id: message.id, files: await Promise.all(files.map(async file => ({
    filename: file.filename, size_bytes: file.bytes.length,
    sha256: Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", file.bytes)), n => n.toString(16).padStart(2, "0")).join(""),
  }))) };
}
