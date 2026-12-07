// Private attachment files (replaces the Supabase Storage bucket).
// POST /api/attachments?path=…  upload;  POST …&from=…  copy;  GET download;  DELETE remove.
import { createClient } from '../lib/neon.mjs';

const PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/i;
const MAX_FILE = 8 * 1024 * 1024;
const reply = (result) => result.error
  ? Response.json({ error: result.error.message }, { status: result.error.status || 500 })
  : Response.json({ ok: true });

export default async (request) => {
  const authorization = request.headers.get('authorization');
  if (!authorization) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  const url = new URL(request.url);
  const path = url.searchParams.get('path') || '';
  const from = url.searchParams.get('from');
  // Copied Supabase rows may use other path shapes; those are only ever read or removed.
  if (!path || (request.method === 'POST' && !PATH.test(path))) return Response.json({ error: 'Bad path' }, { status: 400 });
  const client = createClient('', '', { global: { headers: { Authorization: authorization } } });
  if (!(await client.auth.getUser()).data.user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  const files = client.storage.from();
  try {
    if (request.method === 'GET') {
      const result = await files.download(path);
      if (result.error) return reply(result);
      return new Response(result.data, { headers: { 'content-type': result.data.type, 'cache-control': 'private, no-store' } });
    }
    if (request.method === 'DELETE') return reply(await files.remove([path]));
    if (request.method !== 'POST') return Response.json({ error: 'Method not allowed' }, { status: 405 });
    if (from) return reply(await files.copy(from, path));
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > MAX_FILE) return Response.json({ error: 'File too large' }, { status: 413 });
    return reply(await files.upload(path, bytes, { contentType: request.headers.get('content-type') || 'application/octet-stream' }));
  } catch {
    return Response.json({ error: 'Attachment request failed' }, { status: 500 });
  }
};

export const config = { path: '/api/attachments' };
