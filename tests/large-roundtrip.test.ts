import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createMailSender } from '../src/lib/backend/live/mail-sender.ts';
import { createFiles } from '../src/lib/backend/live/client.ts';
import { payloadFromBlob } from '../src/lib/backend/live/outgoing-files.ts';

// The handler and the staging code are plain JavaScript without type declarations.
const { createAttachmentHandler } = await import(new URL('../netlify/functions/attachments.mjs', import.meta.url).href);
const parts = await import(new URL('../netlify/lib/upload-parts.mjs', import.meta.url).href);

type Any = any;
const MiB = 1024 * 1024;
const CHUNK = 3 * MiB;
const ALICE = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';
const path = (n: number) => `${ALICE}/${ALICE}/${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const pattern = (size: number) => Uint8Array.from({ length: size }, (_, i) => (i * 31 + (i >> 12)) & 255);

async function withGlobals(values: Record<string, unknown>, run: () => Promise<void>) {
  const saved = Object.fromEntries(Object.keys(values).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(values)) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  try {
    await run();
  } finally {
    for (const [key, descriptor] of Object.entries(saved)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete (globalThis as Any)[key];
    }
  }
}

// ---------- createMailSender.send ----------

function sender(options: { contactsFail?: boolean; stageStatus?: number } = {}) {
  const calls: { url: string; init: Any }[] = [];
  const contacts: Any[] = [];
  const fetchFake = async (url: string, init: Any) => {
    calls.push({ url, init });
    if (url.startsWith('/api/attachments')) return new Response('{}', { status: options.stageStatus ?? 200 });
    return Response.json({ ok: true, mail_message_id: 'message-1' });
  };
  const query: Any = {
    select: () => query, ilike: () => query, limit: () => query,
    maybeSingle: async () => ({ data: null, error: null }),
    insert: async (value: Any) => {
      contacts.push(value);
      return { data: null, error: options.contactsFail ? { code: '42501' } : null };
    },
  };
  const mailer = createMailSender({
    requireSession: async () => ({ session: { access_token: 'token-1' } as Any, user: { userId: ALICE } as Any }),
    mailboxesFor: async () => [{ id: 'box', address: 'me@example.com', displayName: 'Me', isPrimary: true, canSend: true }],
    draftContext: async () => ({ existing: null, reply: null }),
    filePayload: async (attachment: Any, stage) => payloadFromBlob(attachment.data,
      { filename: attachment.filename, contentType: attachment.contentType }, stage),
    serialized: (task) => task(),
    removeDraft: async () => true,
    notify: () => {},
    database: { from: () => query } as Any,
  });
  const file = (filename: string, size: number) => ({ filename, contentType: 'application/pdf', size, data: new Blob([new Uint8Array(size)]) });
  const draft = (extra: Any = {}): Any => ({ mailboxId: 'box', to: ['to@example.com'], cc: [], bcc: [], subject: 'S', html: '<p>Hi</p>', text: 'Hi', attachments: [], ...extra });
  const sent = () => calls.filter((call) => call.url === '/api/send-mail');
  const staged = () => calls.filter((call) => call.url.startsWith('/api/attachments'));
  return { mailer, calls, contacts, draft, file, fetchFake, sent, staged };
}

async function inSender(options: Any, run: (s: ReturnType<typeof sender>) => Promise<void>) {
  const s = sender(options);
  const { window } = new JSDOM('');
  await withGlobals({ fetch: s.fetchFake, document: window.document }, () => run(s));
}

test('up to 2 MiB in total is sent inline in one request without staging', () => inSender({}, async (s) => {
  const result = await s.mailer.send(s.draft({ attachments: [s.file('a.pdf', 2 * MiB)] }));
  assert.deepEqual(result, { messageId: 'message-1', ok: true, queued: false });
  assert.equal(s.staged().length, 0);
  assert.equal(s.sent().length, 1);
  const body = JSON.parse(s.sent()[0].init.body);
  assert.equal(body.attachments.length, 1);
  assert.equal(typeof body.attachments[0].content, 'string');
  assert.equal('uploadId' in body.attachments[0], false);
  assert.deepEqual(s.contacts.map((contact) => contact.email), ['to@example.com']);
}));

test('over 2 MiB every file is staged with the session token before the single send request', () => inSender({}, async (s) => {
  const result = await s.mailer.send(s.draft({ attachments: [s.file('big.pdf', 7 * MiB), s.file('tiny.pdf', 100)] }));
  assert.equal(result.ok, true);
  // 7 MiB = 3 parts, the 100-byte file is 1 part; staging is finished before the send request.
  assert.equal(s.staged().length, 4);
  assert.equal(s.calls.at(-1)?.url, '/api/send-mail');
  assert.equal(s.sent().length, 1);
  for (const call of s.staged()) assert.equal(call.init.headers.Authorization, 'Bearer token-1');
  assert.equal(s.sent()[0].init.headers.Authorization, 'Bearer token-1');
  const body = JSON.parse(s.sent()[0].init.body);
  assert.deepEqual(body.attachments.map((file: Any) => file.size), [7 * MiB, 100]);
  for (const file of body.attachments) {
    assert.match(file.uploadId, /^[0-9a-f-]{36}$/);
    assert.equal('content' in file, false);
  }
}));

test('inline images count towards the 2 MiB limit and are staged with the files', () => inSender({}, async (s) => {
  const image = Buffer.from(new Uint8Array(2 * MiB + 1)).toString('base64');
  const html = `<p><img src="data:image/png;base64,${image}"></p>`;
  const result = await s.mailer.send(s.draft({ html, attachments: [s.file('a.pdf', 10)] }));
  assert.equal(result.ok, true);
  const body = JSON.parse(s.sent()[0].init.body);
  assert.equal(body.attachments.length, 2);
  for (const file of body.attachments) assert.ok(file.uploadId);
  assert.equal(body.attachments[1].contentType, 'image/png');
  assert.ok(body.html.includes('cid:') && !body.html.includes('data:image'));
}));

test('a request over the size limit is rejected before anything is sent', () => inSender({}, async (s) => {
  const result = await s.mailer.send(s.draft({ text: 'x'.repeat(6_100_000) }));
  assert.deepEqual(result, { ok: false, error: 'send:failed' });
  assert.equal(s.calls.length, 0);
}));

test('a refused staging request fails without sending the mail', () => inSender({ stageStatus: 413 }, async (s) => {
  const result = await s.mailer.send(s.draft({ attachments: [s.file('big.pdf', 4 * MiB)] }));
  assert.equal(result.ok, false);
  assert.equal(result.error, 'send:failed');
  assert.equal(s.sent().length, 0);
}));

test('a failing contact update only warns and never resends', () => inSender({ contactsFail: true }, async (s) => {
  const result = await s.mailer.send(s.draft());
  assert.deepEqual(result, { messageId: 'message-1', ok: true, queued: false, warning: 'send:cleanup' });
  assert.equal(s.sent().length, 1);
}));

// ---------- HTTP attachments handler ----------

function fakeStore() {
  const items = new Map<string, { data: Uint8Array; metadata: Any }>();
  return {
    items,
    async set(key: string, data: Uint8Array, { metadata }: Any) { items.set(key, { data: new Uint8Array(data), metadata }); },
    async getWithMetadata(key: string) {
      const item = items.get(key);
      return item ? { data: item.data.buffer.slice(0), metadata: item.metadata } : null;
    },
    async getMetadata(key: string) { const item = items.get(key); return item ? { metadata: item.metadata } : null; },
    async delete(key: string) { items.delete(key); },
    async list({ prefix }: { prefix: string }) { return { blobs: [...items.keys()].filter((key) => key.startsWith(prefix)).map((key) => ({ key })) }; },
  };
}

function backend(options: { activeUsers?: string[]; put?: Any } = {}) {
  const state: Any = { downloads: 0, puts: 0, files: new Map<string, { owner: string; bytes: Uint8Array; type: string }>(), store: fakeStore() };
  const users: Record<string, string> = { 'Bearer alice': ALICE, 'Bearer bob': BOB };
  const active = options.activeUsers ?? [ALICE, BOB];
  const createClient = ({ authorization }: { authorization: string }) => {
    const userId = users[authorization];
    return {
      auth: { getUser: async () => ({ data: { user: userId ? { id: userId } : null } }) },
      from(table: string) {
        const eqs: Record<string, unknown> = {};
        const query: Any = {
          select: () => query,
          eq(key: string, value: unknown) { eqs[key] = value; return query; },
          then(resolve: Any, reject: Any) {
            const data = table === 'frankiflow_mail_users'
              ? (active.includes(userId) && eqs.active === true ? [{ user_id: userId }] : [])
              : (state.files.get(String(eqs.storage_path))?.owner === userId ? [{ storage_path: eqs.storage_path }] : []);
            return Promise.resolve({ data, error: null }).then(resolve, reject);
          },
        };
        return query;
      },
      storage: {
        from: () => ({
          async download(file: string) {
            state.downloads += 1;
            const entry = state.files.get(file);
            if (!entry || entry.owner !== userId) return { data: null, error: { status: 404, message: 'not found' } };
            return { data: new Blob([entry.bytes], { type: entry.type }), error: null };
          },
          async upload(file: string, bytes: Any, { contentType }: Any) {
            state.files.set(file, { owner: userId, bytes: new Uint8Array(bytes), type: contentType });
            return { data: { path: file }, error: null };
          },
          async remove(paths: string[]) { paths.forEach((file) => state.files.delete(file)); return { data: true, error: null }; },
          async copy(from: string, to: string) {
            const entry = state.files.get(from);
            if (!entry || entry.owner !== userId) return { data: null, error: { status: 404, message: 'not found' } };
            state.files.set(to, entry);
            return { data: true, error: null };
          },
        }),
      },
    };
  };
  const handler = createAttachmentHandler({
    createClient,
    putPart: options.put ?? ((...args: Any[]) => { state.puts += 1; return parts.putPart(...args, { store: state.store }); }),
    takeUpload: (...args: Any[]) => parts.takeUpload(...args, { store: state.store }),
  });
  const call = (query: string, init: Any = {}, who: string | null = 'Bearer alice') => handler(new Request(`https://mail.example/api/attachments?${query}`,
    { ...init, headers: { ...(who ? { authorization: who } : {}), ...init.headers } }));
  const put = (file: string, bytes: Uint8Array, owner = ALICE, type = 'application/pdf') => state.files.set(file, { owner, bytes, type });
  return { state, handler, call, put };
}

test('sign-in, path and method are checked first', async () => {
  const { call } = backend();
  assert.equal((await call(`path=${path(1)}`, {}, null)).status, 401);
  assert.equal((await call(`path=${path(1)}`, {}, 'Bearer nobody')).status, 401);
  assert.equal((await call('', {})).status, 400);
  assert.equal((await call('path=not-a-path', { method: 'POST', body: 'x' })).status, 400);
  assert.equal((await call(`path=${path(1)}`, { method: 'PUT' })).status, 405);
});

test('staging needs an active user and a part within the size limit', async () => {
  const { call, state } = backend({ activeUsers: [ALICE] });
  const id = '33333333-3333-4333-8333-333333333333';
  const stage = `stage=${id}&index=0&total=1`;
  const bob = await call(stage, { method: 'POST', body: 'x' }, 'Bearer bob');
  assert.equal(bob.status, 403);
  assert.equal((await call(`path=${path(1)}&upload=${id}&size=1`, { method: 'POST' }, 'Bearer bob')).status, 403);
  assert.equal(state.puts, 0);
  const big = await call(stage, { method: 'POST', body: 'x', headers: { 'content-length': String(CHUNK + 1) } });
  assert.equal(big.status, 413);
  assert.equal(state.puts, 0);
  assert.equal((await call(stage, { method: 'POST', body: 'x' })).status, 200);
  assert.equal(state.puts, 1);
});

test('a staging error keeps its HTTP status; other errors become 500', async () => {
  const id = '33333333-3333-4333-8333-333333333333';
  const refuse = backend({ put: async () => { throw Object.assign(new Error('Too many staged files'), { status: 429 }); } });
  const refused = await refuse.call(`stage=${id}&index=0&total=1`, { method: 'POST', body: 'x' });
  assert.equal(refused.status, 429);
  assert.deepEqual(await refused.json(), { error: 'Too many staged files' });
  const broken = backend({ put: async () => { throw new Error('secret detail'); } });
  const failed = await broken.call(`stage=${id}&index=0&total=1`, { method: 'POST', body: 'x' });
  assert.equal(failed.status, 500);
  assert.deepEqual(await failed.json(), { error: 'Attachment request failed' });
  // Joining a missing upload reports the 404 of takeUpload.
  const missing = await refuse.call(`path=${path(1)}&upload=${id}&size=10`, { method: 'POST' });
  assert.equal(missing.status, 404);
});

test('range reads validate offset and length and report the file size', async () => {
  const { call, put } = backend();
  put(path(1), Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]));
  const part = await call(`path=${path(1)}&offset=2&length=4`);
  assert.equal(part.status, 200);
  assert.equal(part.headers.get('x-file-size'), '10');
  assert.equal(part.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual([...new Uint8Array(await part.arrayBuffer())], [2, 3, 4, 5]);
  for (const bad of ['offset=0&length=0', `offset=0&length=${CHUNK + 1}`, 'offset=-1&length=4', 'offset=1.5&length=4', 'offset=0&length=x']) {
    assert.equal((await call(`path=${path(1)}&${bad}`)).status, 400, bad);
  }
  assert.equal((await call(`path=${path(1)}&offset=10&length=4`)).status, 416);
  // Without `length` the whole file is returned, without the size header.
  const whole = await call(`path=${path(1)}`);
  assert.equal(whole.headers.get('x-file-size'), null);
  assert.equal((await whole.arrayBuffer()).byteLength, 10);
  assert.equal((await call(`path=${path(1)}&offset=0&length=4`, {}, 'Bearer bob')).status, 404);
});

test('a cached big file is re-checked against its row for every part', async () => {
  const { call, put, state } = backend();
  put(path(2), pattern(CHUNK + 5));
  assert.equal((await call(`path=${path(2)}&offset=0&length=${CHUNK}`)).status, 200);
  assert.equal((await call(`path=${path(2)}&offset=${CHUNK}&length=${CHUNK}`)).status, 200);
  assert.equal(state.downloads, 1);
  // The row is no longer visible to Alice: the cache must not serve her.
  state.files.get(path(2)).owner = BOB;
  assert.equal((await call(`path=${path(2)}&offset=${CHUNK}&length=${CHUNK}`)).status, 404);
  assert.equal(state.downloads, 2);
  // Another user never gets a copy that was cached for Alice.
  put(path(3), pattern(CHUNK + 5));
  await call(`path=${path(3)}&offset=0&length=${CHUNK}`);
  assert.equal((await call(`path=${path(3)}&offset=0&length=${CHUNK}`, {}, 'Bearer bob')).status, 404);
});

test('direct uploads are limited to 8 MiB', async () => {
  const { call, state } = backend();
  assert.equal((await call(`path=${path(4)}`, { method: 'POST', body: new Uint8Array(8 * MiB) })).status, 200);
  assert.equal(state.files.get(path(4)).bytes.length, 8 * MiB);
  assert.equal((await call(`path=${path(5)}`, { method: 'POST', body: new Uint8Array(8 * MiB + 1) })).status, 413);
  assert.equal(state.files.has(path(5)), false);
});

// ---------- client + handler roundtrip ----------

async function roundtrip(run: (files: ReturnType<typeof createFiles>, b: ReturnType<typeof backend>, log: string[]) => Promise<void>, token = 'alice') {
  const b = backend();
  const log: string[] = [];
  const fetchFake = async (url: string, init: Any = {}) => {
    const request = new Request(new URL(url, 'https://mail.example'), init);
    log.push(`${request.method} ${new URL(request.url).search}`);
    return b.handler(request);
  };
  await withGlobals({ fetch: fetchFake }, () => run(createFiles(async () => token), b, log));
}

test('a private multi-part upload and download roundtrip returns the same bytes', () => roundtrip(async (files, b, log) => {
  const bytes = pattern(7 * MiB + 123);
  const uploaded = await files.upload(path(6), new Blob([bytes]), { contentType: 'application/pdf' });
  assert.deepEqual(uploaded, { data: true, error: null });
  // 3 staged parts, then the join request; nothing stays staged.
  assert.equal(log.filter((line) => line.startsWith('POST ?stage=')).length, 3);
  assert.ok(log.at(-1)?.startsWith(`POST ?path=`) && log.at(-1)?.includes('upload='));
  assert.equal(b.state.store.items.size, 0);
  assert.equal(b.state.files.get(path(6)).owner, ALICE);

  log.length = 0;
  const downloaded = await files.download(path(6));
  assert.equal(downloaded.error, null);
  assert.equal(downloaded.data?.type, 'application/pdf');
  assert.ok(Buffer.from(await downloaded.data!.arrayBuffer()).equals(bytes));
  assert.equal(log.length, 3);
  assert.equal(b.state.downloads, 1);

  // A small file goes in one request.
  log.length = 0;
  assert.equal((await files.upload(path(7), new Blob(['hello']), {})).error, null);
  assert.equal(log.length, 1);
  assert.equal(await (await files.download(path(7))).data!.text(), 'hello');
}));

test('another user cannot read a private file through the client', () => roundtrip(async (files, b) => {
  b.put(path(8), pattern(CHUNK + 1));
  const result = await files.download(path(8));
  assert.equal(result.data, null);
  assert.equal(result.error?.status, 404);
}, 'bob'));

test('the client keeps the HTTP status of a refused staging request', async () => {
  const id = (status: number) => (url: string) => url.includes('stage=') ? new Response('{}', { status }) : new Response('{}');
  for (const status of [401, 413, 429]) {
    await withGlobals({ fetch: async (url: string) => id(status)(url) }, async () => {
      const files = createFiles(async () => 'alice');
      const result = await files.upload(path(9), new Blob([new Uint8Array(CHUNK + 1)]), {});
      assert.equal(result.error?.status, status);
    });
  }
  // A network failure stays a 502.
  await withGlobals({ fetch: async () => { throw new TypeError('fetch failed'); } }, async () => {
    const result = await createFiles(async () => 'alice').upload(path(9), new Blob([new Uint8Array(CHUNK + 1)]), {});
    assert.equal(result.error?.status, 502);
  });
});
