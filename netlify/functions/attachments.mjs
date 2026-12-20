// Private attachment files, kept in Netlify Blobs.
// POST /api/attachments?path=…  upload;  POST …&from=…  copy;  GET download;  DELETE remove.
// Files over 3 MiB (Netlify buffers about 6 MB per request):
//   POST ?stage=<uuid>&index=<n>&total=<n>   stage one part of at most 3 MiB;
//   POST ?path=…&upload=<uuid>&size=<bytes>  join the staged parts into the file;
//   GET  ?path=…&offset=<n>&length=<n>       read one part; `x-file-size` is the whole size.
import { createClient } from '../lib/neon.mjs';
import { CHUNK_SIZE, putPart, takeUpload } from '../lib/upload-parts.mjs';

const PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/i;
const MAX_FILE = 8 * 1024 * 1024;
const failure = (message, status) => Response.json({ error: message }, { status });
const reply = (result) => result.error
  ? failure(result.error.message, result.error.status || 500)
  : Response.json({ ok: true });

// `deps` lets tests inject the database client and the staging functions; production uses the defaults.
export function createAttachmentHandler({ createClient: makeClient = createClient, putPart: put = putPart, takeUpload: take = takeUpload } = {}) {
// A chunked download asks for the same big file again and again; keep the last one for a minute.
let recent;
async function read(client, files, userId, path) {
  const key = `${userId}:${path}`;
  if (recent?.key === key && recent.until > Date.now()) {
    // The row decides who may read the file, as in the storage client itself.
    const visible = await client.from('frankiflow_mail_attachments').select('storage_path').eq('storage_path', path);
    if (!visible.error && visible.data?.length) return { data: recent.blob, error: null };
  }
  recent = undefined;
  const result = await files.download(path);
  if (!result.error && result.data.size > CHUNK_SIZE) recent = { key, blob: result.data, until: Date.now() + 60_000 };
  return result;
}

return async (request) => {
  const authorization = request.headers.get('authorization');
  if (!authorization) return failure('Unauthorized', 401);
  const url = new URL(request.url);
  const query = url.searchParams;
  const path = query.get('path') || '';
  const from = query.get('from');
  const stage = query.get('stage');
  const upload = query.get('upload');
  const staging = request.method === 'POST' && stage !== null;
  // Older copied rows may use other path shapes; those are only ever read or removed.
  if (!staging && (!path || (request.method === 'POST' && !PATH.test(path)))) return failure('Bad path', 400);
  const client = makeClient({ authorization });
  const user = (await client.auth.getUser()).data.user;
  if (!user) return failure('Unauthorized', 401);
  const files = client.storage.from();
  try {
    if (staging || (request.method === 'POST' && upload !== null)) {
      // Only an active mail user may stage files (the row is visible to its own user only when active).
      const active = await client.from('frankiflow_mail_users').select('user_id').eq('user_id', user.id).eq('active', true);
      if (active.error || !active.data?.length) return failure('Unauthorized', 403);
    }
    if (staging) {
      if (Number(request.headers.get('content-length') || 0) > CHUNK_SIZE) return failure('Part too large', 413);
      const bytes = new Uint8Array(await request.arrayBuffer());
      await put(user.id, stage, Number(query.get('index') || NaN), Number(query.get('total') || NaN), bytes);
      return Response.json({ ok: true });
    }
    if (request.method === 'GET') {
      const length = query.get('length');
      const result = length === null ? await files.download(path) : await read(client, files, user.id, path);
      if (result.error) return reply(result);
      const headers = { 'content-type': result.data.type, 'cache-control': 'private, no-store' };
      if (length === null) return new Response(result.data, { headers });
      const offset = Number(query.get('offset') ?? 0);
      if (!Number.isInteger(offset) || offset < 0 || !Number.isInteger(Number(length)) || Number(length) < 1 || Number(length) > CHUNK_SIZE) {
        return failure('Bad range', 400);
      }
      if (offset > 0 && offset >= result.data.size) return failure('Bad range', 416);
      return new Response(result.data.slice(offset, offset + Number(length)), { headers: { ...headers, 'x-file-size': String(result.data.size) } });
    }
    if (request.method === 'DELETE') {
      recent = undefined;
      return reply(await files.remove([path]));
    }
    if (request.method !== 'POST') return failure('Method not allowed', 405);
    recent = undefined;
    if (from) return reply(await files.copy(from, path));
    const contentType = request.headers.get('content-type') || 'application/octet-stream';
    if (upload !== null) {
      const bytes = await take(user.id, upload, Number(query.get('size') || NaN));
      return reply(await files.upload(path, bytes, { contentType }));
    }
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > MAX_FILE) return failure('File too large', 413);
    return reply(await files.upload(path, bytes, { contentType }));
  } catch (error) {
    // Errors with a status come from the staging code and are safe to show.
    return error?.status ? failure(error.message, error.status) : failure('Attachment request failed', 500);
  }
};
}

export default createAttachmentHandler();

export const config = { path: '/api/attachments' };
