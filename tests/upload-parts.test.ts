import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore: plain JavaScript module without types
import { takeUpload, putPart, sweepUploads, CHUNK_SIZE, UPLOAD_TTL_MS } from '../netlify/lib/upload-parts.mjs';
import { stageFile } from '../src/lib/backend/live/upload-parts.ts';

const ALICE = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';
const UPLOAD = '33333333-3333-4333-8333-333333333333';

// A fake of the Netlify Blobs store methods the staging code uses.
function fakeStore(options: { failDelete?: boolean } = {}) {
  const items = new Map<string, { data: Uint8Array; metadata: Record<string, unknown> }>();
  return {
    items,
    async set(key: string, data: Uint8Array, { metadata }: { metadata: Record<string, unknown> }) {
      items.set(key, { data: new Uint8Array(data), metadata });
    },
    async getWithMetadata(key: string) {
      const item = items.get(key);
      return item ? { data: item.data.buffer.slice(0), metadata: item.metadata } : null;
    },
    async getMetadata(key: string) {
      const item = items.get(key);
      return item ? { metadata: item.metadata } : null;
    },
    async delete(key: string) {
      if (options.failDelete) throw new Error('delete failed');
      items.delete(key);
    },
    async list({ prefix }: { prefix: string }) {
      return { blobs: [...items.keys()].filter((key) => key.startsWith(prefix)).map((key) => ({ key })) };
    },
  };
}

function pattern(size: number) {
  const bytes = new Uint8Array(size);
  for (let i = 0; i < size; i += 1) bytes[i] = (i * 31 + (i >> 12)) & 255;
  return bytes;
}

// Plays the server side of POST /api/attachments?stage=… for stageFile.
function fakeServer(store: ReturnType<typeof fakeStore>, user: string, token = 'good', statuses: number[] = []) {
  const seen: { size: number; authorization: string | null }[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: string, init: RequestInit) => {
    const query = new URL(input, 'https://mail.test').searchParams;
    const headers = new Headers(init.headers);
    const body = new Uint8Array(await (init.body as Blob).arrayBuffer());
    seen.push({ size: body.byteLength, authorization: headers.get('authorization') });
    const forced = statuses.shift();
    if (forced) return new Response('{}', { status: forced });
    if (headers.get('authorization') !== `Bearer ${token}`) return new Response('{}', { status: 401 });
    try {
      await putPart(user, query.get('stage'), Number(query.get('index')), Number(query.get('total')), body, { store });
      return Response.json({ ok: true });
    } catch (error) {
      return new Response('{}', { status: (error as { status?: number }).status ?? 500 });
    }
  }) as typeof fetch;
  return { seen, restore: () => { globalThis.fetch = original; } };
}

const rejects = (promise: Promise<unknown>, status: number) =>
  assert.rejects(promise, (error: { status?: number }) => error.status === status);

test('a 50 MiB file survives stage and take, and the parts are deleted', async () => {
  const store = fakeStore();
  const server = fakeServer(store, ALICE);
  const bytes = pattern(50 * 1024 * 1024);
  try {
    const { uploadId, size } = await stageFile(new Blob([bytes]), 'good');
    assert.equal(size, bytes.length);
    assert.equal(server.seen.length, 17);
    assert.ok(server.seen.every((call) => call.size <= CHUNK_SIZE && call.authorization === 'Bearer good'));
    assert.equal(store.items.size, 17);
    const joined = await takeUpload(ALICE, uploadId, size, { store });
    assert.ok(Buffer.compare(joined, bytes) === 0);
    assert.equal(store.items.size, 0);
    await rejects(takeUpload(ALICE, uploadId, size, { store }), 404);
  } finally {
    server.restore();
  }
});

test('stageFile refuses bad sizes, does not retry refusals and retries server errors', async () => {
  const store = fakeStore();
  const server = fakeServer(store, ALICE, 'good', [500, 500]);
  try {
    await assert.rejects(stageFile(new Blob([]), 'good'));
    await assert.rejects(stageFile({ size: 50 * 1024 * 1024 + 1 } as Blob, 'good'));
    assert.equal(server.seen.length, 0);
    const staged = await stageFile(new Blob([pattern(10)]), 'good');
    assert.equal(server.seen.length, 3);
    assert.equal((await takeUpload(ALICE, staged.uploadId, 10, { store })).length, 10);
    server.seen.length = 0;
    await assert.rejects(stageFile(new Blob([pattern(10)]), 'wrong'));
    assert.equal(server.seen.length, 1);
    assert.equal(store.items.size, 0);
  } finally {
    server.restore();
  }
});

test('a wrong size or a missing part fails and still deletes what was staged', async () => {
  const store = fakeStore();
  const bytes = pattern(CHUNK_SIZE * 2 + 5);
  const stage = async (indexes: number[]) => {
    for (const index of indexes) await putPart(ALICE, UPLOAD, index, 3, bytes.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE), { store });
  };
  await stage([0, 1, 2]);
  await rejects(takeUpload(ALICE, UPLOAD, bytes.length - 1, { store }), 400);
  assert.equal(store.items.size, 0);
  await stage([0, 1, 2]);
  await rejects(takeUpload(ALICE, UPLOAD, bytes.length + 1, { store }), 400);
  await stage([0, 2]);
  await rejects(takeUpload(ALICE, UPLOAD, bytes.length, { store }), 404);
  assert.equal(store.items.size, 0);
  await stage([0, 1, 2]);
  assert.ok(Buffer.compare(await takeUpload(ALICE, UPLOAD, bytes.length, { store }), bytes) === 0);
  await rejects(takeUpload(ALICE, UPLOAD, 0, { store }), 400);
  await rejects(takeUpload(ALICE, UPLOAD, 50 * 1024 * 1024 + 1, { store }), 400);
  await rejects(takeUpload(ALICE, UPLOAD, 1.5, { store }), 400);
});

test('another user cannot take or disturb an upload', async () => {
  const store = fakeStore();
  const bytes = pattern(CHUNK_SIZE + 10);
  await putPart(ALICE, UPLOAD, 0, 2, bytes.slice(0, CHUNK_SIZE), { store });
  await putPart(ALICE, UPLOAD, 1, 2, bytes.slice(CHUNK_SIZE), { store });
  await rejects(takeUpload(BOB, UPLOAD, bytes.length, { store }), 404);
  assert.equal(store.items.size, 2);
  assert.ok([...store.items.keys()].every((key) => key.startsWith(`${ALICE}/${UPLOAD}/`)));
  assert.ok(Buffer.compare(await takeUpload(ALICE, UPLOAD, bytes.length, { store }), bytes) === 0);
});

test('ids, indexes and part sizes are bounded and cannot traverse', async () => {
  const store = fakeStore();
  const one = new Uint8Array(4);
  for (const bad of ['../' + ALICE, `${UPLOAD}/../x`, 'x', '', `${UPLOAD}/0`]) {
    await rejects(putPart(ALICE, bad, 0, 1, one, { store }), 400);
    await rejects(takeUpload(ALICE, bad, 4, { store }), 400);
  }
  for (const bad of ['../x', '', `${BOB}/`, undefined]) await rejects(putPart(bad, UPLOAD, 0, 1, one, { store }), 401);
  await rejects(putPart(ALICE, UPLOAD, 1, 1, one, { store }), 400);
  await rejects(putPart(ALICE, UPLOAD, -1, 1, one, { store }), 400);
  await rejects(putPart(ALICE, UPLOAD, 0, 18, one, { store }), 400);
  await rejects(putPart(ALICE, UPLOAD, 0, 1.5, one, { store }), 400);
  await rejects(putPart(ALICE, UPLOAD, 0, 1, new Uint8Array(0), { store }), 413);
  await rejects(putPart(ALICE, UPLOAD, 0, 1, new Uint8Array(CHUNK_SIZE + 1), { store }), 413);
  await rejects(putPart(ALICE, UPLOAD, 0, 2, new Uint8Array(CHUNK_SIZE - 1), { store }), 400);
  assert.equal(store.items.size, 0);
});

test('expired parts are refused and swept; a user cannot stage unlimited parts', async () => {
  const store = fakeStore();
  const start = 1_000_000;
  await putPart(ALICE, UPLOAD, 0, 1, new Uint8Array(8), { store, now: start });
  await putPart(BOB, UPLOAD, 0, 1, new Uint8Array(8), { store, now: start });
  await rejects(takeUpload(ALICE, UPLOAD, 8, { store, now: start + UPLOAD_TTL_MS + 1 }), 404);
  assert.equal(store.items.size, 1, 'only the taker\'s own upload is cleaned');
  await putPart(ALICE, UPLOAD, 0, 1, new Uint8Array(8), { store, now: start });
  const other = '44444444-4444-4444-8444-444444444444';
  // A later part of the same user removes the abandoned one.
  await putPart(ALICE, other, 0, 1, new Uint8Array(8), { store, now: start + UPLOAD_TTL_MS + 1 });
  assert.deepEqual([...store.items.keys()].filter((key) => key.startsWith(ALICE)), [`${ALICE}/${other}/0`]);
  assert.equal(await sweepUploads(BOB, { store, now: start + UPLOAD_TTL_MS + 1 }), 0);
  assert.equal(store.items.size, 1);

  const full = fakeStore();
  for (let i = 0; i < 51; i += 1) await putPart(ALICE, crypto.randomUUID(), 0, 1, new Uint8Array(1), { store: full });
  await rejects(putPart(ALICE, crypto.randomUUID(), 0, 1, new Uint8Array(1), { store: full }), 429);
  await putPart(BOB, crypto.randomUUID(), 0, 1, new Uint8Array(1), { store: full });
  // An interrupted upload can resume after the other files have expired.
  await putPart(ALICE, UPLOAD, 1, 2, new Uint8Array(1), { store: full, now: Date.now() + UPLOAD_TTL_MS + 1 });
  assert.equal(full.items.size, 2);
});

test('a failing cleanup does not hide the joined file', async () => {
  const store = fakeStore({ failDelete: true });
  await putPart(ALICE, UPLOAD, 0, 1, new Uint8Array([1, 2, 3]), { store });
  assert.deepEqual([...(await takeUpload(ALICE, UPLOAD, 3, { store }))], [1, 2, 3]);
  assert.equal(store.items.size, 1);
});
