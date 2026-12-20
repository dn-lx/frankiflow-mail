import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore plain JavaScript module (server code, no type declarations)
import { createShare, handleDownload, shareEnvironment, PART_BYTES, SHARE_TTL_MS } from '../netlify/lib/file-shares.mjs';

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 11, 20, 12);
const PATH = '11111111-1111-1111-1111-111111111111/22222222-2222-2222-2222-222222222222/att-big_file.bin';
const PROD = 'https://mail.frankiflow.de';
const DEV = 'https://develop--frankiflow-mail.netlify.app';

// A Blobs-like store kept in memory. Counts reads so tests can check how often the file is read.
function fakeStore(initial: Record<string, ArrayBuffer> = {}) {
  const map = new Map<string, string | ArrayBuffer>(Object.entries(initial));
  const reads: string[] = [];
  return {
    map, reads,
    async get(key: string, options: { type: string }) {
      reads.push(key);
      const value = map.get(key);
      if (value === undefined) return null;
      if (options.type === 'json') return JSON.parse(value as string);
      return value as ArrayBuffer;
    },
    async set(key: string, value: string | ArrayBuffer) { map.set(key, value); },
    async delete(key: string) { map.delete(key); },
  };
}

function bytesOf(length: number) {
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i++) bytes[i] = (i * 31 + (i >> 8)) & 255;
  return bytes;
}

function setup(file: Uint8Array | null, origin = PROD, clock = { now: T0 }) {
  const shares = fakeStore();
  const files = fakeStore(file ? { [PATH]: file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer } : {});
  const deps = (url = origin) => ({ url, now: () => clock.now, shares, files });
  const fragmentToken = (link: string) => new URL(link).hash.slice(1);
  const open = (token: unknown, part?: number, init: { method?: string; headers?: Record<string, string>; vars?: string } = {}) =>
    handleDownload(new Request((init.vars ?? origin) + '/api/file-download', {
      method: init.method || 'POST', headers: init.headers,
      body: (init.method || 'POST') === 'POST' ? JSON.stringify({ token, part }) : undefined,
    }), deps(init.vars));
  return { shares, files, clock, deps, fragmentToken, open };
}

async function readAll(s: ReturnType<typeof setup>, token: string) {
  const info = await (await s.open(token)).json();
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < info.parts; i++) {
    const response = await s.open(token, i);
    assert.equal(response.status, 200);
    const chunk = new Uint8Array(await response.arrayBuffer());
    assert.ok(chunk.byteLength <= 3 * 1024 * 1024);
    chunks.push(chunk);
  }
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0));
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.byteLength; }
  return { info, out };
}

describe('createShare', () => {
  it('uses the deployed URL without build-only variables', async () => {
    const s = setup(bytesOf(10));
    const url = 'https://develop--frankiflow-mail.netlify.app/api/send-mail';
    const deps = { ...s.deps(), url };
    const link = await createShare({ path: PATH, filename: 'a.bin', size: 10 }, deps);
    assert.equal(new URL(link).origin, new URL(url).origin);
    const open = (host: string) => handleDownload(new Request(host + '/api/file-download', {
      method: 'POST', body: JSON.stringify({ token: s.fragmentToken(link) }),
    }), deps);
    assert.equal((await open(new URL(url).origin)).status, 200);
    assert.equal((await open('https://mail.frankiflow.de')).status, 404);
    assert.equal((await open('https://unknown.example')).status, 404);
  });
  it('maps the main alias to production and rechecks the archive when the cache expires', async () => {
    const s = setup(bytesOf(10));
    const link = await createShare({ path: PATH, filename: 'a.bin', size: 10 }, s.deps('https://main--frankiflow-mail.netlify.app'));
    assert.equal(new URL(link).origin, PROD);
    const token = s.fragmentToken(link);
    assert.equal((await s.open(token)).status, 200);
    assert.equal((await s.open(token, 0)).status, 200);
    assert.equal(s.files.reads.length, 1);
    s.clock.now += 60_000;
    assert.equal((await s.open(token, 0)).status, 200);
    assert.equal(s.files.reads.length, 2);
    s.clock.now += SHARE_TTL_MS - 60_001;
    const deps = s.deps();
    deps.files.get = async () => { s.clock.now++; return new ArrayBuffer(10); };
    const response = await handleDownload(new Request(PROD + '/api/file-download', {
      method: 'POST', body: JSON.stringify({ token, part: 0 }),
    }), deps);
    assert.equal(response.status, 410);
  });

  it('returns a canonical link with the token only in the fragment', async () => {
    for (const [vars, origin] of [[PROD, 'https://mail.frankiflow.de'], [DEV, 'https://develop--frankiflow-mail.netlify.app']] as const) {
      const s = setup(bytesOf(10), vars);
      const link = await createShare({ path: PATH, filename: 'a.bin', size: 10 }, s.deps());
      const url = new URL(link);
      assert.equal(url.origin, origin);
      assert.equal(url.pathname, '/download.html');
      assert.equal(url.search, '');
      assert.match(url.hash, /^#[A-Za-z0-9_-]{43}$/);
    }
  });

  it('makes a different token every time and stores only its hash, never the token or a readable path key', async () => {
    const s = setup(bytesOf(10));
    const a = s.fragmentToken(await createShare({ path: PATH, filename: 'a.bin', size: 10 }, s.deps()));
    const b = s.fragmentToken(await createShare({ path: PATH, filename: 'a.bin', size: 10 }, s.deps()));
    assert.notEqual(a, b);
    assert.equal(s.shares.map.size, 2);
    for (const key of s.shares.map.keys()) {
      assert.ok(!key.includes(a) && !key.includes(b) && !key.includes('att-big'));
      assert.match(key, /^production\/[0-9a-f]{64}$/);
    }
  });

  it('expires exactly seven days after availableAt, now or scheduled', async () => {
    const s = setup(bytesOf(10));
    await createShare({ path: PATH, filename: 'a.bin', size: 10 }, s.deps());
    await createShare({ path: PATH, filename: 'b.bin', size: 10, availableAt: T0 + 3 * DAY }, s.deps());
    const records = [...s.shares.map.values()].map(v => JSON.parse(v as string));
    assert.equal(SHARE_TTL_MS, 7 * DAY);
    assert.deepEqual(records.map(r => [r.availableAt, r.expiresAt]), [[T0, T0 + 7 * DAY], [T0 + 3 * DAY, T0 + 10 * DAY]]);
  });

  it('refuses environments that are neither production nor develop', async () => {
    const s = setup(null);
    for (const vars of ['https://unknown.example', 'https://mail.frankiflow.de.evil.example', 'http://mail.frankiflow.de']) {
      assert.equal(shareEnvironment(vars), null);
      await assert.rejects(createShare({ path: PATH, filename: 'a', size: 1 }, s.deps(vars)));
    }
    assert.equal(s.shares.map.size, 0);
  });

  it('rejects traversal and malformed paths, sizes and times', async () => {
    const s = setup(null);
    for (const path of ['../secret', 'a/../b', '/abs/file', 'a//b', 'a/./b', 'a\\b', '', 'a/b/', 'a/%2e%2e/b', 'a/b\u0000', undefined, 5]) {
      await assert.rejects(createShare({ path, filename: 'a', size: 1 }, s.deps()), /path/i);
    }
    for (const size of [-1, 1.5, NaN, '10', undefined]) await assert.rejects(createShare({ path: PATH, filename: 'a', size }, s.deps()), /size/i);
    for (const availableAt of [-1, 1.5, NaN, '5']) await assert.rejects(createShare({ path: PATH, filename: 'a', size: 1, availableAt }, s.deps()), /time/i);
    assert.equal(s.shares.map.size, 0);
  });
});

describe('download', () => {
  it('delivers the exact bytes in parts of at most 3 MiB, reading the file once', async () => {
    for (const length of [0, 1, PART_BYTES - 1, PART_BYTES, PART_BYTES + 1, 2 * PART_BYTES, 7 * PART_BYTES + 12345]) {
      const file = bytesOf(length);
      const s = setup(file);
      const token = s.fragmentToken(await createShare({ path: PATH, filename: 'big file.bin', size: length }, s.deps()));
      const { info, out } = await readAll(s, token);
      assert.equal(info.size, length);
      assert.equal(info.partSize, PART_BYTES);
      assert.equal(info.parts, Math.ceil(length / PART_BYTES));
      assert.equal(info.filename, 'big file.bin');
      assert.ok(Buffer.from(out).equals(Buffer.from(file)), `bytes differ for length ${length}`);
      assert.equal(s.files.reads.filter(k => k === PATH).length, 1, 'whole file read once');
      // a second visit reads parts only
      await readAll(s, token);
      assert.equal(s.files.reads.filter(k => k === PATH).length, 1);
    }
  });

  it('answers with an opaque, uncached binary part that does not reveal the stored path', async () => {
    const s = setup(bytesOf(100));
    const token = s.fragmentToken(await createShare({ path: PATH, filename: 'a.bin', size: 100 }, s.deps()));
    const info = await s.open(token);
    assert.equal(info.headers.get('cache-control'), 'private, no-store, max-age=0');
    assert.equal(info.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(info.headers.get('access-control-allow-origin'), null);
    assert.ok(!JSON.stringify(await info.json()).includes('att-big'));
    const part = await s.open(token, 0);
    assert.equal(part.headers.get('content-type'), 'application/octet-stream');
    assert.equal(part.headers.get('content-length'), '100');
    assert.equal(part.headers.get('cache-control'), 'private, no-store, max-age=0');
    assert.equal(part.headers.get('access-control-allow-origin'), null);
  });

  it('rejects unknown, malformed and missing tokens the same way', async () => {
    const s = setup(bytesOf(10));
    await createShare({ path: PATH, filename: 'a.bin', size: 10 }, s.deps());
    for (const token of ['A'.repeat(43), 'short', '', undefined, 5, null, '../'.repeat(15), 'A'.repeat(44)]) {
      const response = await s.open(token);
      assert.equal(response.status, 404);
      assert.deepEqual(await response.json(), { error: 'invalid' });
    }
    const empty = await handleDownload(new Request('https://mail.frankiflow.de/api/file-download', { method: 'POST', body: '{}' }), s.deps());
    assert.equal(empty.status, 404);
  });

  it('does not accept a token in the URL', async () => {
    const s = setup(bytesOf(10));
    const token = s.fragmentToken(await createShare({ path: PATH, filename: 'a.bin', size: 10 }, s.deps()));
    const response = await handleDownload(new Request(`https://mail.frankiflow.de/api/file-download?token=${token}`, { method: 'POST', body: '{}' }), s.deps());
    assert.equal(response.status, 404);
  });

  it('keeps production and develop links apart', async () => {
    const s = setup(bytesOf(10));
    const dev = s.fragmentToken(await createShare({ path: PATH, filename: 'a.bin', size: 10 }, s.deps(DEV)));
    assert.equal((await s.open(dev, undefined, { vars: DEV })).status, 200);
    assert.equal((await s.open(dev, undefined, { vars: PROD })).status, 404);
    assert.equal((await s.open(dev, undefined, { vars: 'https://preview.example' })).status, 404);
  });

  it('expires strictly at seven days and not before availableAt', async () => {
    const s = setup(bytesOf(10));
    const token = s.fragmentToken(await createShare({ path: PATH, filename: 'a.bin', size: 10, availableAt: T0 + DAY }, s.deps()));
    s.clock.now = T0 + DAY - 1;
    assert.equal((await s.open(token)).status, 404);
    s.clock.now = T0 + DAY;
    assert.equal((await s.open(token)).status, 200);
    assert.equal((await s.open(token, 0)).status, 200);
    s.clock.now = T0 + DAY + SHARE_TTL_MS - 1;
    assert.equal((await s.open(token, 0)).status, 200);
    s.clock.now = T0 + DAY + SHARE_TTL_MS;
    const expired = await s.open(token, 0);
    assert.equal(expired.status, 410);
    assert.deepEqual(await expired.json(), { error: 'expired' });
    // expired links drop their stored record and parts, and stay expired
    assert.equal(s.shares.map.size, 0);
    assert.equal((await s.open(token)).status, 404);
  });

  it('never reads a path outside the archive, even if a stored record was tampered with', async () => {
    const s = setup(bytesOf(10));
    const token = s.fragmentToken(await createShare({ path: PATH, filename: 'a.bin', size: 10 }, s.deps()));
    const [key] = [...s.shares.map.keys()];
    for (const path of ['../other', '/etc/passwd', 'a/../../b', 'a\\b']) {
      s.shares.map.set(key, JSON.stringify({ path, filename: 'x', size: 1, availableAt: T0, expiresAt: T0 + DAY }));
      assert.equal((await s.open(token)).status, 404);
    }
    assert.deepEqual(s.files.reads, []);
  });

  it('reports a missing archived file without exposing details', async () => {
    const s = setup(null);
    const token = s.fragmentToken(await createShare({ path: PATH, filename: 'a.bin', size: 10 }, s.deps()));
    const response = await s.open(token);
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: 'unavailable' });
  });

  it('rejects bad parts, methods, cross-origin posts and oversized or broken bodies', async () => {
    const s = setup(bytesOf(PART_BYTES + 1));
    const token = s.fragmentToken(await createShare({ path: PATH, filename: 'a.bin', size: PART_BYTES + 1 }, s.deps()));
    for (const part of [-1, 2, 1.5, '0', 1e12]) {
      assert.equal((await s.open(token, part as number)).status, 400);
    }
    assert.equal((await s.open(token, 1)).status, 200);
    assert.equal((await s.open(token, undefined, { method: 'GET' })).status, 405);
    assert.equal((await s.open(token, undefined, { method: 'OPTIONS' })).status, 405);
    assert.equal((await s.open(token, undefined, { headers: { origin: 'https://evil.example' } })).status, 403);
    assert.equal((await s.open(token, undefined, { headers: { origin: 'https://mail.frankiflow.de' } })).status, 200);
    const big = await handleDownload(new Request('https://mail.frankiflow.de/api/file-download', { method: 'POST', body: JSON.stringify({ token, pad: 'x'.repeat(600) }) }), s.deps());
    assert.equal(big.status, 413);
    const broken = await handleDownload(new Request('https://mail.frankiflow.de/api/file-download', { method: 'POST', body: '{nope' }), s.deps());
    assert.equal(broken.status, 400);
  });

  it('cleans the displayed filename', async () => {
    const s = setup(bytesOf(3));
    const token = s.fragmentToken(await createShare({ path: PATH, filename: '../..\\evil"<b>.txt\n', size: 3 }, s.deps()));
    const { filename } = await (await s.open(token)).json();
    assert.ok(!/[\\/"<>\n]/.test(filename));
    assert.ok(!filename.startsWith('.'));
    const blank = s.fragmentToken(await createShare({ path: PATH, filename: '  ', size: 3 }, s.deps()));
    assert.equal((await (await s.open(blank)).json()).filename, 'download');
  });
});
