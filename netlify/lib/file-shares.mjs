// Expiring download links for private archived files (large mail attachments).
// The capability is a random 256-bit token that lives only in the link's #fragment: the browser never
// sends it in a URL, a Referer or a log line. The server keeps only its SHA-256 as the key of a share
// record in a separate private Blobs store, and serves the file in parts of at most 3 MiB.
import { createHash, randomBytes } from 'node:crypto';

export const SHARE_DAYS = 7;
export const SHARE_TTL_MS = SHARE_DAYS * 24 * 60 * 60 * 1000;
export const PART_BYTES = 3 * 1024 * 1024;
export const SHARES_STORE = 'frankiflow-mail-file-shares';
const FILES_STORE = 'frankiflow-mail-attachments'; // see neon.mjs
const SITE_NAME = 'frankiflow-mail';
const TOKEN = /^[A-Za-z0-9_-]{43}$/; // 32 bytes, base64url
const SEGMENT = /^[A-Za-z0-9._-]+$/;

// Production and develop share one site-wide Blobs store, so every record and part is keyed by the
// deploy environment and a token made on one can never be opened on the other.
const ENVIRONMENTS = {
  production: 'https://mail.frankiflow.de',
  develop: 'https://develop--frankiflow-mail.netlify.app',
};

// Which deploy this is, from the trusted Netlify environment (never from a request). Null = no links.
export function shareEnvironment(env = name => process.env[name]) {
  const site = env('SITE_NAME');
  if (site && site !== SITE_NAME) return null;
  const context = env('CONTEXT');
  const branch = env('BRANCH');
  const name = context === 'production' && branch === 'main' ? 'production'
    : context === 'branch-deploy' && branch === 'develop' ? 'develop' : null;
  return name && { name, origin: ENVIRONMENTS[name] };
}

// Archive storage paths are plain slash separated names: no empty, "." or ".." segment, no backslash.
export const isSafePath = path => typeof path === 'string' && path.length > 0 && path.length <= 500
  && path.split('/').every(segment => SEGMENT.test(segment) && segment !== '.' && segment !== '..');

const cleanFilename = name => String(name ?? '').replace(/[\u0000-\u001f\u007f\\/"<>:*?|]+/g, '_')
  .replace(/^[.\s]+|\s+$/g, '').slice(0, 200) || 'download';

const hashOf = token => createHash('sha256').update(token).digest('hex');

async function defaultStore(name) {
  const { getStore } = await import('@netlify/blobs');
  return getStore({ name, consistency: 'strong' });
}

function defaults(deps = {}) {
  let shares; let files;
  return {
    env: deps.env || (name => process.env[name]),
    now: deps.now || Date.now,
    random: deps.random || randomBytes,
    shares: deps.shares || { get: async (...a) => (shares ||= await defaultStore(SHARES_STORE)).get(...a),
      set: async (...a) => (shares ||= await defaultStore(SHARES_STORE)).set(...a),
      delete: async (...a) => (shares ||= await defaultStore(SHARES_STORE)).delete(...a) },
    files: deps.files || { get: async (...a) => (files ||= await defaultStore(FILES_STORE)).get(...a) },
  };
}

// deps (tests only): env(name), now(), random(n), shares and files stores with get/set/delete.
// Returns the full link. Call it from the server only, after the file is archived.
export async function createShare({ path, filename, size, availableAt } = {}, deps) {
  const d = defaults(deps);
  const environment = shareEnvironment(d.env);
  if (!environment) throw new Error('Download links are not available in this environment');
  if (!isSafePath(path)) throw new Error('Invalid file path');
  if (!Number.isSafeInteger(size) || size < 0) throw new Error('Invalid file size');
  const start = availableAt ?? d.now();
  if (!Number.isSafeInteger(start) || start < 0) throw new Error('Invalid availability time');

  const token = Buffer.from(d.random(32)).toString('base64url');
  if (!TOKEN.test(token)) throw new Error('Could not create a secure token');
  const record = { path, filename: cleanFilename(filename), size, availableAt: start, expiresAt: start + SHARE_TTL_MS };
  await d.shares.set(`${environment.name}/${hashOf(token)}`, JSON.stringify(record));
  return `${environment.origin}/download.html#${token}`;
}

const json = (body, status) => Response.json(body, { status, headers: headers() });
const headers = (extra = {}) => ({
  'cache-control': 'private, no-store, max-age=0', 'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff', ...extra,
});

// Splits the file into stored parts the first time a link is opened, so each later request reads
// one part instead of the whole file again.
async function prepare(d, key, record) {
  if (Number.isSafeInteger(record.parts)) return record;
  if (!isSafePath(record.path)) return null;
  const bytes = await d.files.get(record.path, { type: 'arrayBuffer' });
  if (!bytes) return null;
  const parts = Math.ceil(bytes.byteLength / PART_BYTES);
  for (let i = 0; i < parts; i++) await d.shares.set(`${key}/p${i}`, bytes.slice(i * PART_BYTES, (i + 1) * PART_BYTES));
  const ready = { ...record, size: bytes.byteLength, parts };
  await d.shares.set(key, JSON.stringify(ready));
  return ready;
}

async function expire(d, key, record) {
  try {
    for (let i = 0; i < (record.parts || 0); i++) await d.shares.delete(`${key}/p${i}`);
    await d.shares.delete(key);
  } catch { /* the link stays expired either way */ }
}

// POST /api/file-download, body {"token"} -> {filename,size,parts,partSize}; {"token","part":n} -> bytes.
export async function handleDownload(request, deps) {
  if (request.method !== 'POST') return json({ error: 'method' }, 405);
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: 'forbidden' }, 403);
  let body;
  try {
    const text = await request.text();
    if (text.length > 512) return json({ error: 'request' }, 413);
    body = JSON.parse(text);
  } catch { return json({ error: 'request' }, 400); }
  const token = body?.token;
  const part = body?.part;
  if (typeof token !== 'string' || !TOKEN.test(token)) return json({ error: 'invalid' }, 404);
  if (part !== undefined && !(Number.isSafeInteger(part) && part >= 0)) return json({ error: 'request' }, 400);

  try {
    const d = defaults(deps);
    const environment = shareEnvironment(d.env);
    if (!environment) return json({ error: 'invalid' }, 404);
    const key = `${environment.name}/${hashOf(token)}`;
    const raw = await d.shares.get(key, { type: 'json' });
    const now = d.now();
    if (!raw || !isSafePath(raw.path) || !(now >= raw.availableAt)) return json({ error: 'invalid' }, 404);
    if (now >= raw.expiresAt) {
      await expire(d, key, raw);
      return json({ error: 'expired' }, 410);
    }
    const record = await prepare(d, key, raw);
    if (!record) return json({ error: 'unavailable' }, 404);
    if (part === undefined) {
      return json({ filename: record.filename, size: record.size, parts: record.parts, partSize: PART_BYTES }, 200);
    }
    if (part >= record.parts) return json({ error: 'request' }, 400);
    const bytes = await d.shares.get(`${key}/p${part}`, { type: 'arrayBuffer' });
    if (!bytes) return json({ error: 'unavailable' }, 404);
    return new Response(bytes, { status: 200, headers: headers({
      'content-type': 'application/octet-stream', 'content-length': String(bytes.byteLength) }) });
  } catch {
    console.error('file-download failed'); // no token, path or error text: they could identify a file
    return json({ error: 'unavailable' }, 500);
  }
}
