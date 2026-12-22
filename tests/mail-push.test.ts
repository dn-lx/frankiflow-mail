import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore plain JavaScript module (server code, no type declarations)
import { createPushHandler, notifyUsers, isTrustedEndpoint, pushEnvironment, MAX_SUBSCRIPTIONS_PER_USER, PUSH_TTL_SECONDS } from '../netlify/lib/mail-push.mjs';

const PROD = 'https://mail.frankiflow.de';
const MAIN_ALIAS = 'https://main--frankiflow-mail.netlify.app';
const DEV = 'https://develop--frankiflow-mail.netlify.app';
const ALICE = '11111111-1111-1111-1111-111111111111';
const BOB = '22222222-2222-2222-2222-222222222222';
const FCM = 'https://fcm.googleapis.com/fcm/send/device-alice';
const T0 = Date.UTC(2026, 11, 20, 12);

const P256DH = Buffer.from([4, ...Array.from({ length: 64 }, (_, i) => i + 1)]).toString('base64url');
const AUTH = Buffer.from(Array.from({ length: 16 }, (_, i) => i + 40)).toString('base64url');
const sub = (endpoint = FCM, extra: Record<string, unknown> = {}) => ({ endpoint, expirationTime: null, keys: { p256dh: P256DH, auth: AUTH }, ...extra });

// A Blobs-like store kept in memory (strong consistency, onlyIfNew, prefix listing).
function fakeStore() {
  const map = new Map<string, string>();
  return {
    map,
    async get(key: string, options?: { type?: string }) {
      const value = map.get(key);
      if (value === undefined) return null;
      return options?.type === 'json' ? JSON.parse(value) : value;
    },
    async set(key: string, value: string, options?: { onlyIfNew?: boolean }) {
      if (options?.onlyIfNew && map.has(key)) return { modified: false };
      map.set(key, value);
      return { modified: true };
    },
    async delete(key: string) { map.delete(key); },
    async list({ prefix = '' }: { prefix?: string } = {}) {
      return { blobs: [...map.keys()].filter(key => key.startsWith(prefix)).map(key => ({ key })), directories: [] };
    },
  };
}

type Sent = { subscription: any; payload: string; options: any };
function fakeWebpush(behaviour: (subscription: any) => unknown = () => ({ statusCode: 201 })) {
  const sent: Sent[] = [];
  let generated = 0;
  return {
    sent,
    get generated() { return generated; },
    generateVAPIDKeys() { generated++; return { publicKey: `public-${generated}`, privateKey: `private-secret-${generated}` }; },
    async sendNotification(subscription: any, payload: string, options: any) {
      sent.push({ subscription, payload, options });
      const outcome = behaviour(subscription);
      if (outcome instanceof Error) throw outcome;
      return outcome;
    },
  };
}
const failure = (statusCode: number) => Object.assign(new Error('push failed'), { statusCode });

function setup(webpushBehaviour?: (subscription: any) => unknown, realKeys = false) {
  const subscriptions = fakeStore();
  const keys = fakeStore();
  const webpush = fakeWebpush(webpushBehaviour);
  const logs: unknown[][] = [];
  const logger = { error: (...a: unknown[]) => logs.push(a), warn: (...a: unknown[]) => logs.push(a) };
  const clock = { now: T0 };
  const deps = { subscriptions, keys, webpush, logger, now: () => clock.now };
  const accounts: Record<string, { id: string; active: boolean } | null> = {
    'Bearer alice': { id: ALICE, active: true }, 'Bearer bob': { id: BOB, active: true },
    'Bearer gone': { id: '33333333-3333-3333-3333-333333333333', active: false }, 'Bearer bad': null,
  };
  const createClient = ({ authorization }: { authorization: string }) => {
    const account = accounts[authorization];
    return {
      auth: { getUser: async () => ({ data: { user: account ? { id: account.id } : null }, error: account ? null : { message: 'Invalid JWT' } }) },
      from: () => {
        const query: any = { select: () => query, eq: () => query,
          maybeSingle: async () => ({ data: account?.active ? { user_id: account.id } : null, error: null }) };
        return query;
      },
    };
  };
  const handler = createPushHandler({ createClient, ...deps, webpush: realKeys ? undefined : webpush });
  const call = (body: unknown, who: string | null = 'alice', init: { origin?: string; method?: string; headers?: Record<string, string> } = {}) =>
    handler(new Request(`${init.origin ?? PROD}/api/mail-push`, {
      method: init.method ?? 'POST',
      headers: { ...(who ? { authorization: `Bearer ${who}` } : {}), ...init.headers },
      body: (init.method ?? 'POST') === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
    }));
  const subscribe = (who: string, subscription: unknown = sub(), language: unknown = 'de', origin?: string) =>
    call({ action: 'subscribe', subscription, language }, who, { origin });
  return { subscriptions, keys, webpush, logs, clock, deps, call, subscribe };
}

describe('mail-push: sign-in', () => {
  it('rejects missing, invalid and inactive users before reading anything', async () => {
    const s = setup();
    assert.equal((await s.call({ action: 'key' }, null)).status, 401);
    assert.equal((await s.call({ action: 'key' }, 'bad')).status, 401);
    assert.equal((await s.call({ action: 'key' }, 'gone')).status, 403);
    assert.equal(s.keys.map.size, 0);
    assert.equal(s.webpush.generated, 0);
  });

  it('accepts only POST, a known deployment and a same-origin caller', async () => {
    const s = setup();
    assert.equal((await s.call(undefined, 'alice', { method: 'GET' })).status, 405);
    assert.equal((await s.call({ action: 'key' }, 'alice', { origin: 'https://evil.example.com' })).status, 404);
    assert.equal((await s.call({ action: 'key' }, 'alice', { headers: { origin: 'https://evil.example.com' } })).status, 403);
    assert.equal((await s.call({ action: 'key' }, 'alice', { headers: { origin: PROD } })).status, 200);
  });

  it('rejects unknown actions, bad JSON and oversized bodies', async () => {
    const s = setup();
    assert.equal((await s.call({ action: 'other' })).status, 400);
    assert.equal((await s.call('not json')).status, 400);
    assert.equal((await s.call([1])).status, 400);
    assert.equal((await s.call({ action: 'key', padding: 'x'.repeat(5000) })).status, 413);
    assert.equal((await s.call('x'.repeat(5000), 'alice', { headers: { 'content-length': '5000' } })).status, 413);
  });
});

describe('mail-push: public key', () => {
  it('uses the installed Web Push library to generate the browser key without contacting a push service', async () => {
    const s = setup(undefined, true);
    const response = await s.call({ action: 'key' });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(Object.keys(body), ['publicKey']);
    assert.equal(Buffer.from(body.publicKey, 'base64url').length, 65);
    assert.equal(s.webpush.generated, 0);
  });

  it('creates one pair per environment, shared by requests at the same time, and never reveals the private key', async () => {
    const s = setup();
    const replies = await Promise.all([s.call({ action: 'key' }), s.call({ action: 'key' }, 'bob')]);
    const bodies = await Promise.all(replies.map((r: Response) => r.json()));
    assert.equal(bodies[0].publicKey, bodies[1].publicKey);
    assert.deepEqual(Object.keys(bodies[0]), ['publicKey']);
    const stored = JSON.parse(s.keys.map.get('production/vapid')!);
    assert.equal(stored.publicKey, bodies[0].publicKey);
    assert.equal(s.keys.map.size, 1);
    assert.ok(!JSON.stringify(bodies).includes('private'));
    const again = await (await s.call({ action: 'key' })).json();
    assert.equal(again.publicKey, bodies[0].publicKey);
  });

  it('keeps production (with its main alias) apart from develop', async () => {
    const s = setup();
    const key = async (origin: string) => (await (await s.call({ action: 'key' }, 'alice', { origin })).json()).publicKey;
    const prod = await key(PROD);
    assert.equal(await key(MAIN_ALIAS), prod);
    assert.notEqual(await key(DEV), prod);
    assert.deepEqual([...s.keys.map.keys()].sort(), ['develop/vapid', 'production/vapid']);
  });
});

describe('mail-push: subscribe and unsubscribe', () => {
  it('stores a valid subscription privately and answers only {ok:true}', async () => {
    const s = setup();
    const reply = await s.subscribe('alice');
    assert.equal(reply.status, 200);
    assert.deepEqual(await reply.json(), { ok: true });
    assert.equal(reply.headers.get('cache-control'), 'private, no-store, max-age=0');
    const records = [...s.subscriptions.map.entries()].filter(([key]) => key.startsWith(`production/user/${ALICE}/`));
    assert.equal(records.length, 1);
    const record = JSON.parse(records[0][1]);
    assert.equal(record.endpoint, FCM);
    assert.equal(record.language, 'de');
    assert.equal(record.keys.auth, AUTH);
  });

  it('keeps develop and production subscriptions apart', async () => {
    const s = setup();
    await s.subscribe('alice', sub(), 'en', DEV);
    assert.ok([...s.subscriptions.map.keys()].every(key => key.startsWith('develop/')));
    await notifyUsers({ url: `${PROD}/api/receive-mail`, userIds: [ALICE] }, s.deps);
    assert.equal(s.webpush.sent.length, 0);
    await notifyUsers({ url: `${DEV}/api/receive-mail`, userIds: [ALICE] }, s.deps);
    assert.equal(s.webpush.sent.length, 1);
  });

  it('treats the same endpoint twice as one subscription and updates its language', async () => {
    const s = setup();
    await s.subscribe('alice', sub(), 'de');
    await s.subscribe('alice', sub(), 'en');
    const records = [...s.subscriptions.map.entries()].filter(([key]) => key.includes('/user/'));
    assert.equal(records.length, 1);
    assert.equal(JSON.parse(records[0][1]).language, 'en');
  });

  it('accepts only trusted HTTPS push hosts', async () => {
    for (const endpoint of [
      'https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x',
      'https://web.push.apple.com/x', 'https://16.web.push.apple.com/x', 'https://wns2-par02p.notify.windows.com/w/?token=x',
    ]) assert.equal(isTrustedEndpoint(endpoint), true, endpoint);
    for (const endpoint of [
      'http://fcm.googleapis.com/x', 'https://example.com/x', 'https://evil.example.com/fcm.googleapis.com',
      'https://fcm.googleapis.com.evil.com/x', 'https://evilfcm.googleapis.com/x', 'https://evilweb.push.apple.com/x',
      'https://web.push.apple.com.evil.com/x', 'https://notify.windows.com/x', 'https://user:pass@fcm.googleapis.com/x',
      'https://fcm.googleapis.com@evil.com/x', 'https://fcm.googleapis.com:8443/x', 'https://fcm.googleapis.com:443/x',
      'https://fcm.googleapis.com./x', 'https://localhost/x', 'https://127.0.0.1/x', 'https://[::1]/x', 'ftp://fcm.googleapis.com/x',
      '//fcm.googleapis.com/x', 'https://fcm.googleapis.com\\@evil.com/x', 'https://fcm.googleapis.com/' + 'a'.repeat(1100), '', 42, null,
    ]) assert.equal(isTrustedEndpoint(endpoint as string), false, String(endpoint));
    const s = setup();
    assert.equal((await s.subscribe('alice', sub('https://evil.example.com/push'))).status, 400);
    assert.equal(s.subscriptions.map.size, 0);
  });

  it('rejects bad keys, languages, expired subscriptions and malformed bodies', async () => {
    const s = setup();
    const status = async (subscription: unknown, language: unknown = 'de') => (await s.subscribe('alice', subscription, language)).status;
    assert.equal(await status({ ...sub(), keys: { p256dh: 'short', auth: AUTH } }), 400);
    assert.equal(await status({ ...sub(), keys: { p256dh: P256DH, auth: 'short' } }), 400);
    assert.equal(await status({ ...sub(), keys: { p256dh: Buffer.alloc(65, 7).toString('base64url'), auth: AUTH } }), 400); // not an uncompressed point
    assert.equal(await status({ endpoint: FCM }), 400);
    assert.equal(await status(null), 400);
    assert.equal(await status(sub(), 'fr'), 400);
    assert.equal(await status(sub(), null), 400);
    assert.equal(await status(sub(FCM, { expirationTime: T0 - 1 })), 400);
    assert.equal(await status(sub(FCM, { expirationTime: 'soon' })), 400);
    assert.equal(s.subscriptions.map.size, 0);
  });

  it('limits the number of devices per user', async () => {
    const s = setup();
    for (let i = 0; i < MAX_SUBSCRIPTIONS_PER_USER; i++) assert.equal((await s.subscribe('alice', sub(`https://fcm.googleapis.com/fcm/send/d${i}`))).status, 200);
    assert.equal((await s.subscribe('alice', sub('https://fcm.googleapis.com/fcm/send/extra'))).status, 400);
    assert.equal((await s.subscribe('alice', sub('https://fcm.googleapis.com/fcm/send/d0'))).status, 200);
    assert.equal((await s.subscribe('bob', sub('https://fcm.googleapis.com/fcm/send/other'))).status, 200);
  });

  it('never lets another user overwrite or delete an endpoint', async () => {
    const s = setup();
    await s.subscribe('alice', sub(), 'de');
    const before = new Map(s.subscriptions.map);
    assert.equal((await s.subscribe('bob', sub(), 'en')).status, 409);
    assert.deepEqual(s.subscriptions.map, before);

    const gone = await s.call({ action: 'unsubscribe', endpoint: FCM }, 'bob');
    assert.equal(gone.status, 200); // same answer as for an unknown endpoint
    assert.deepEqual(s.subscriptions.map, before);

    // two users racing for a new endpoint: exactly one wins
    const other = sub('https://fcm.googleapis.com/fcm/send/contested');
    const [a, b] = await Promise.all([s.subscribe('alice', other), s.subscribe('bob', other)]);
    assert.deepEqual([a.status, b.status].sort(), [200, 409]);
    const owners = [...s.subscriptions.map.keys()].filter(key => key.includes('/user/') && key !== [...before.keys()].find(k => k.includes('/user/')));
    assert.equal(owners.length, 1);
  });

  it('lets the owner unsubscribe, and subscribe again afterwards', async () => {
    const s = setup();
    await s.subscribe('alice');
    const reply = await s.call({ action: 'unsubscribe', endpoint: FCM }, 'alice');
    assert.deepEqual(await reply.json(), { ok: true });
    assert.equal(s.subscriptions.map.size, 0);
    assert.equal((await s.call({ action: 'unsubscribe', endpoint: FCM }, 'alice')).status, 200);
    assert.equal((await s.subscribe('bob')).status, 200);
    assert.equal((await s.call({ action: 'unsubscribe', endpoint: 5 }, 'alice')).status, 400);
  });

  it('logs no endpoint, key or error text when the store fails', async () => {
    const s = setup();
    s.subscriptions.set = async () => { throw new Error(`boom ${FCM} ${AUTH}`); };
    const reply = await s.subscribe('alice');
    assert.equal(reply.status, 500);
    assert.deepEqual(await reply.json(), { error: 'failed' });
    const text = JSON.stringify(s.logs);
    for (const secret of [FCM, AUTH, P256DH, 'boom']) assert.ok(!text.includes(secret));
  });
});

describe('mail-push: notifications', () => {
  const inbound = (origin = PROD) => `${origin}/api/receive-mail`;

  it('sends only {language} to the devices of the given users', async () => {
    const s = setup();
    await s.subscribe('alice', sub(FCM), 'de');
    await s.subscribe('alice', sub('https://updates.push.services.mozilla.com/wpush/v2/a'), 'en');
    await s.subscribe('bob', sub('https://16.web.push.apple.com/bob'), 'en');
    const result = await notifyUsers({ url: inbound(), userIds: [ALICE, ALICE, 'not a user id!'] }, s.deps);
    assert.deepEqual(result, { sent: 2, removed: 0, failed: 0 });
    assert.deepEqual(s.webpush.sent.map(item => item.subscription.endpoint).sort(), [FCM, 'https://updates.push.services.mozilla.com/wpush/v2/a'].sort());
    for (const item of s.webpush.sent) {
      const payload = JSON.parse(item.payload);
      assert.deepEqual(Object.keys(payload), ['language']);
      assert.ok(['de', 'en'].includes(payload.language));
      assert.equal(item.options.TTL, PUSH_TTL_SECONDS);
      assert.ok(item.options.timeout > 0 && item.options.timeout <= 10000);
      assert.equal(item.options.vapidDetails.subject, PROD);
      assert.equal(item.options.vapidDetails.publicKey, JSON.parse(s.keys.map.get('production/vapid')!).publicKey);
      assert.deepEqual(item.subscription.keys, { p256dh: P256DH, auth: AUTH });
    }
  });

  it('does nothing without users, without subscriptions or for an unknown deployment', async () => {
    const s = setup();
    await s.subscribe('alice');
    assert.deepEqual(await notifyUsers({ url: inbound(), userIds: [] }, s.deps), { sent: 0, removed: 0, failed: 0 });
    assert.deepEqual(await notifyUsers({ url: inbound(), userIds: [BOB] }, s.deps), { sent: 0, removed: 0, failed: 0 });
    assert.deepEqual(await notifyUsers({ url: 'https://evil.example.com/x', userIds: [ALICE] }, s.deps), { sent: 0, removed: 0, failed: 0 });
    assert.deepEqual(await notifyUsers({ url: 'not a url', userIds: [ALICE] }, s.deps), { sent: 0, removed: 0, failed: 0 });
    assert.equal(s.webpush.sent.length, 0);
  });

  it('removes subscriptions the push service reports as gone, and keeps the others', async () => {
    for (const statusCode of [404, 410]) {
      const s = setup(subscription => subscription.endpoint.endsWith('/dead') ? failure(statusCode) : { statusCode: 201 });
      await s.subscribe('alice', sub('https://fcm.googleapis.com/fcm/send/dead'));
      await s.subscribe('alice', sub('https://fcm.googleapis.com/fcm/send/alive'));
      const result = await notifyUsers({ url: inbound(), userIds: [ALICE] }, s.deps);
      assert.deepEqual(result, { sent: 1, removed: 1, failed: 0 });
      assert.deepEqual([...s.subscriptions.map.keys()].filter(k => k.includes('/user/')).length, 1);
      assert.equal([...s.subscriptions.map.keys()].filter(k => k.includes('/owner/')).length, 1);
      // the freed endpoint can now be claimed by someone else
      assert.equal((await s.subscribe('bob', sub('https://fcm.googleapis.com/fcm/send/dead'))).status, 200);
    }
  });

  it('keeps subscriptions after temporary failures and redirects', async () => {
    for (const statusCode of [429, 500, 502, 301, 302, 307]) {
      const s = setup(() => failure(statusCode));
      await s.subscribe('alice');
      const result = await notifyUsers({ url: inbound(), userIds: [ALICE] }, s.deps);
      assert.deepEqual(result, { sent: 0, removed: 0, failed: 1 });
      assert.equal(s.subscriptions.map.size, 2);
    }
  });

  it('removes expired subscriptions without contacting the provider', async () => {
    const s = setup();
    await s.subscribe('alice', sub(FCM, { expirationTime: T0 + 1000 }));
    s.clock.now = T0 + 2000;
    const result = await notifyUsers({ url: inbound(), userIds: [ALICE] }, s.deps);
    assert.deepEqual(result, { sent: 0, removed: 1, failed: 0 });
    assert.equal(s.webpush.sent.length, 0);
    assert.equal(s.subscriptions.map.size, 0);
  });

  it('never contacts an untrusted endpoint, even one found in the store', async () => {
    const s = setup();
    await s.subscriptions.set(`production/user/${ALICE}/planted`, JSON.stringify({ ...sub('https://169.254.169.254/latest'), language: 'de' }));
    await s.subscriptions.set(`production/user/${ALICE}/odd`, 'null');
    const result = await notifyUsers({ url: inbound(), userIds: [ALICE] }, s.deps);
    assert.equal(s.webpush.sent.length, 0);
    assert.equal(result.sent, 0);
  });

  it('never throws and leaks nothing when stores or the provider fail', async () => {
    const s = setup();
    await s.subscribe('alice');
    s.subscriptions.list = async () => { throw new Error(`down ${FCM}`); };
    assert.deepEqual(await notifyUsers({ url: inbound(), userIds: [ALICE] }, s.deps), { sent: 0, removed: 0, failed: 1 });
    const t = setup(() => { throw new Error(`provider ${AUTH}`); });
    await t.subscribe('alice');
    assert.equal((await notifyUsers({ url: inbound(), userIds: [ALICE] }, t.deps)).failed, 1);
    const text = JSON.stringify([...s.logs, ...t.logs]);
    for (const secret of [FCM, AUTH, 'down', 'provider', 'private-secret']) assert.ok(!text.includes(secret));
  });

  it('knows the deployments', () => {
    assert.equal(pushEnvironment(`${MAIN_ALIAS}/x`)?.name, 'production');
    assert.equal(pushEnvironment(`${PROD}/x`)?.origin, PROD);
    assert.equal(pushEnvironment(`${DEV}/x`)?.name, 'develop');
    assert.equal(pushEnvironment('https://v2--frankiflow-mail.netlify.app/x'), null);
    assert.equal(pushEnvironment('http://localhost:3000/x'), null);
  });
});
