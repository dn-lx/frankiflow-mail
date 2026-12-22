// Sends a big file to /api/attachments in 3 MiB parts (Netlify buffers about 6 MB per request).
// The server joins the parts again with takeUpload (netlify/lib/upload-parts.mjs).
export const CHUNK_SIZE = 3 * 1024 * 1024;
export const MAX_UPLOAD = 50 * 1024 * 1024;
const RETRIES = 2;

async function sendPart(url: string, part: Blob, token: string): Promise<void> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        body: part,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/octet-stream' },
      });
      if (response.ok) return;
      // A refusal (bad token, too large, too many staged files) will not change on a retry.
      if (response.status < 500 || attempt >= RETRIES) {
        throw Object.assign(new Error(`upload rejected (${response.status})`), { status: response.status });
      }
    } catch (error) {
      if (attempt >= RETRIES || (error instanceof Error && error.message.startsWith('upload rejected'))) throw error;
    }
  }
}

export async function stageFile(file: Blob, token: string): Promise<{ uploadId: string; size: number }> {
  const size = file.size;
  if (size < 1 || size > MAX_UPLOAD) throw Object.assign(new Error('upload rejected (size)'), { status: 413 });
  const uploadId = crypto.randomUUID();
  const total = Math.ceil(size / CHUNK_SIZE);
  for (let index = 0; index < total; index += 1) {
    const query = new URLSearchParams({ stage: uploadId, index: String(index), total: String(total) });
    await sendPart(`/api/attachments?${query}`, file.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE), token);
  }
  return { uploadId, size };
}
