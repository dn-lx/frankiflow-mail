// Chunked staging of large files. Netlify buffers about 6 MB per request, so the browser sends a
// file in 3 MiB parts. They wait in a private Netlify Blobs store keyed `user/upload/index`,
// then `takeUpload` joins them (and deletes them) for the attachment or send handler.
export const CHUNK_SIZE = 3 * 1024 * 1024;
export const MAX_UPLOAD = 50 * 1024 * 1024;
export const MAX_PARTS = Math.ceil(MAX_UPLOAD / CHUNK_SIZE);
export const UPLOAD_TTL_MS = 60 * 60 * 1000;
// Per user: at most this many parts wait at once (two full-size uploads and a bit).
const MAX_STAGED_PARTS = 3 * MAX_PARTS;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const fail = (message, status) => Object.assign(new Error(message), { status });
let shared;
async function defaultStore() {
  // Loaded on first use, so tests with a fake store never need the package.
  const { getStore } = await import('@netlify/blobs');
  return (shared ??= getStore({ name: 'frankiflow-mail-uploads', consistency: 'strong' }));
}

function ids(userId, uploadId) {
  if (!ID.test(String(userId))) throw fail('Unauthorized', 401);
  if (!ID.test(String(uploadId))) throw fail('Bad upload', 400);
  return `${String(userId).toLowerCase()}/${String(uploadId).toLowerCase()}`;
}
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

// Removes parts of this user that are past their expiry (abandoned uploads). Never throws.
export async function sweepUploads(userId, { store, now = Date.now() } = {}) {
  try {
    if (!ID.test(String(userId))) return 0;
    store ??= await defaultStore();
    let kept = 0;
    const { blobs } = await store.list({ prefix: `${String(userId).toLowerCase()}/` });
    for (const { key } of blobs) {
      const meta = await store.getMetadata(key);
      if (!meta || !(Number(meta.metadata?.expires) > now)) await store.delete(key).catch(() => {});
      else kept += 1;
    }
    return kept;
  } catch {
    return 0;
  }
}

// Stores part `index` of `total` for an upload. Returns nothing.
export async function putPart(userId, uploadId, index, total, bytes, { store, now = Date.now() } = {}) {
  const base = ids(userId, uploadId);
  if (!integer(total, 1, MAX_PARTS) || !integer(index, 0, total - 1)) throw fail('Bad part', 400);
  const length = bytes?.byteLength ?? 0;
  if (length < 1 || length > CHUNK_SIZE || index * CHUNK_SIZE + length > MAX_UPLOAD) throw fail('Bad part size', 413);
  if (index < total - 1 && length !== CHUNK_SIZE) throw fail('Bad part size', 400);
  store ??= await defaultStore();
  const key = `${base}/${index}`;
  // Sweep once per file. Subsequent parts only need the count, not a
  // separate metadata request for every previously uploaded part.
  let staged = index === 0 ? await sweepUploads(userId, { store, now })
    : (await store.list({ prefix: base.split('/')[0] + '/' })).blobs.length;
  if (index !== 0 && staged >= MAX_STAGED_PARTS) staged = await sweepUploads(userId, { store, now });
  if (staged >= MAX_STAGED_PARTS && !(await store.getMetadata(key))) throw fail('Too many staged files', 429);
  await store.set(key, bytes, { metadata: { expires: now + UPLOAD_TTL_MS, total, length } });
}

// Deletes every part of one upload.
export async function dropUpload(userId, uploadId, { store } = {}) {
  const base = ids(userId, uploadId);
  store ??= await defaultStore();
  const { blobs } = await store.list({ prefix: `${base}/` });
  let failed = false;
  for (const { key } of blobs) await store.delete(key).catch(() => { failed = true; });
  if (failed) throw fail('Cleanup failed', 500);
}

// Joins the parts of a finished upload of `size` bytes and deletes them, also when it fails.
// Rejects with an error that has a `status`: 400 bad request, 404 missing or expired parts.
export async function takeUpload(userId, uploadId, size, { store, now = Date.now() } = {}) {
  const base = ids(userId, uploadId);
  if (!integer(size, 1, MAX_UPLOAD)) throw fail('Bad size', 400);
  store ??= await defaultStore();
  const total = Math.ceil(size / CHUNK_SIZE);
  try {
    const out = new Uint8Array(size);
    for (let index = 0; index < total; index += 1) {
      const part = await store.getWithMetadata(`${base}/${index}`, { type: 'arrayBuffer' });
      const meta = part?.metadata;
      if (!part || !(Number(meta?.expires) > now)) throw fail('Upload part missing', 404);
      const want = index < total - 1 ? CHUNK_SIZE : size - CHUNK_SIZE * (total - 1);
      if (meta.total !== total || part.data.byteLength !== want || meta.length !== want) throw fail('Upload does not match its size', 400);
      out.set(new Uint8Array(part.data), index * CHUNK_SIZE);
    }
    return out;
  } finally {
    // A failed cleanup must not hide the result; the expiry sweep removes what is left.
    await dropUpload(userId, uploadId, { store }).catch(() => {});
  }
}
