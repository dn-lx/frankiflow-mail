import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PUSH_RECORD_KEY, cleanupPushOnSignOut, decodeApplicationServerKey, disablePushNotifications,
  enablePushNotifications, readPushState, type PushEnv, type PushSub,
} from '../src/lib/phone-notifications.ts';

// Base64url of bytes 0xfb 0xff 0xfe 0x01 (uses both URL-safe characters, needs padding).
const KEY = '-__-AQ';
const KEY_BYTES = [0xfb, 0xff, 0xfe, 0x01];

function setup(opts: {
  permission?: string; requested?: string; ios?: boolean; standalone?: boolean; supported?: boolean;
  existing?: boolean; failSubscribePost?: boolean; failUnsubscribePost?: boolean; noRegistration?: boolean;
  hangReady?: boolean; userId?: string; signedOut?: boolean;
} = {}) {
  const calls: string[] = [];
  const posts: { headers: Record<string, string>; body: Record<string, unknown> }[] = [];
  const store = new Map<string, string>();
  let permission = opts.permission ?? 'default';
  let sub: PushSub | null = null;
  const makeSub = (): PushSub => ({
    endpoint: 'https://push.example/endpoint-1',
    toJSON: () => ({ endpoint: 'https://push.example/endpoint-1', keys: { p256dh: 'p', auth: 'a' } }),
    unsubscribe: async () => { calls.push('sub.unsubscribe'); sub = null; return true; },
  });
  if (opts.existing) sub = makeSub();
  let registered = !opts.noRegistration;
  const reg = {
    pushManager: {
      getSubscription: async () => sub,
      subscribe: async (o: { userVisibleOnly: boolean; applicationServerKey: Uint8Array }) => {
        calls.push(`subscribe:${o.userVisibleOnly}:${[...o.applicationServerKey].join(',')}`);
        sub = makeSub();
        return sub;
      },
    },
  };
  const env: PushEnv = {
    supported: opts.supported ?? true,
    ios: opts.ios ?? false,
    standalone: opts.standalone ?? false,
    permission: () => permission,
    requestPermission: async () => { calls.push('requestPermission'); permission = opts.requested ?? 'granted'; return permission; },
    getRegistration: async () => (registered ? reg : undefined),
    register: async () => { calls.push('register'); registered = true; },
    ready: () => (opts.hangReady ? new Promise<never>(() => {}) : Promise.resolve(reg)),
    getAuth: async () => (opts.signedOut ? null : { userId: opts.userId ?? 'user-1', token: 'tok-1' }),
    fetch: (async (_url: unknown, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      posts.push({ headers: init.headers as Record<string, string>, body });
      calls.push(`post:${String(body.action)}`);
      const bad = (body.action === 'subscribe' && opts.failSubscribePost) || (body.action === 'unsubscribe' && opts.failUnsubscribePost);
      if (bad) return new Response('{"error":"x"}', { status: 500 });
      return new Response(JSON.stringify(body.action === 'key' ? { publicKey: KEY } : { ok: true }), { status: 200 });
    }) as unknown as typeof fetch,
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v); }, removeItem: (k) => { store.delete(k); } },
  };
  return { env, calls, posts, store, getSub: () => sub };
}

describe('decodeApplicationServerKey', () => {
  it('decodes URL-safe base64 with missing padding', () => {
    assert.deepEqual([...decodeApplicationServerKey(KEY)], KEY_BYTES);
  });
  it('rejects an empty or invalid key', () => {
    assert.throws(() => decodeApplicationServerKey(''), { message: 'push:bad-key' });
    assert.throws(() => decodeApplicationServerKey('a b!'), { message: 'push:bad-key' });
  });
});

describe('readPushState', () => {
  it('is off by default and never asks for permission', async () => {
    const s = setup();
    assert.equal(await readPushState(s.env, 'user-1'), 'off');
    assert.deepEqual(s.calls, []);
    assert.equal(s.posts.length, 0);
  });
  it('asks to install on iPhone or iPad outside the Home Screen app', async () => {
    assert.equal(await readPushState(setup({ ios: true, supported: false }).env, 'user-1'), 'install');
    assert.equal(await readPushState(setup({ ios: true, standalone: true }).env, 'user-1'), 'off');
  });
  it('reports unsupported browsers and denied permission', async () => {
    assert.equal(await readPushState(setup({ supported: false }).env, 'user-1'), 'unsupported');
    assert.equal(await readPushState(setup({ permission: 'denied' }).env, 'user-1'), 'denied');
  });
});

describe('enablePushNotifications', () => {
  it('asks permission first, subscribes with userVisibleOnly and the decoded key, and tracks the user', async () => {
    const s = setup();
    assert.equal(await enablePushNotifications(s.env, 'de'), 'on');
    assert.equal(s.calls[0], 'requestPermission', 'permission is requested before anything else');
    assert.deepEqual(s.calls, ['requestPermission', 'post:key', 'subscribe:true:' + KEY_BYTES.join(','), 'post:subscribe']);
    assert.equal(s.posts[0]!.headers.Authorization, 'Bearer tok-1');
    assert.deepEqual(s.posts[0]!.body, { action: 'key' });
    assert.deepEqual(s.posts[1]!.body, {
      action: 'subscribe', language: 'de',
      subscription: { endpoint: 'https://push.example/endpoint-1', keys: { p256dh: 'p', auth: 'a' } },
    });
    assert.deepEqual(JSON.parse(s.store.get(PUSH_RECORD_KEY)!), { userId: 'user-1', endpoint: 'https://push.example/endpoint-1' });
    assert.equal(await readPushState(s.env, 'user-1'), 'on');
    assert.equal(await readPushState(s.env, 'user-2'), 'off', 'another user on this device is not opted in');
  });

  it('registers /sw.js when nobody did', async () => {
    const s = setup({ noRegistration: true });
    assert.equal(await enablePushNotifications(s.env, 'en'), 'on');
    assert.ok(s.calls.includes('register'));
  });

  it('reuses an existing device subscription', async () => {
    const s = setup({ existing: true });
    assert.equal(await enablePushNotifications(s.env, 'en'), 'on');
    assert.equal(s.calls.some((c) => c.startsWith('subscribe:')), false);
  });

  it('denied: stores and sends nothing', async () => {
    const s = setup({ requested: 'denied' });
    assert.equal(await enablePushNotifications(s.env, 'en'), 'denied');
    assert.deepEqual(s.calls, ['requestPermission']);
    assert.equal(s.store.size, 0);
    assert.equal(await readPushState(s.env, 'user-1'), 'denied');
  });

  it('a dismissed prompt leaves it off without any request', async () => {
    const s = setup({ requested: 'default' });
    assert.equal(await enablePushNotifications(s.env, 'en'), 'off');
    assert.equal(s.posts.length, 0);
  });

  it('fails without a session, and rolls back a new subscription when the server refuses it, so retry works', async () => {
    await assert.rejects(enablePushNotifications(setup({ signedOut: true }).env, 'en'), { message: 'auth:required' });
    const s = setup({ failSubscribePost: true });
    await assert.rejects(enablePushNotifications(s.env, 'en'), { message: 'push:failed' });
    assert.equal(s.getSub(), null);
    assert.equal(s.store.size, 0);
    assert.equal(await readPushState(s.env, 'user-1'), 'off');
  });

  it('fails with push:sw-unavailable instead of hanging', async () => {
    const s = setup({ hangReady: true });
    const realSetTimeout = globalThis.setTimeout;
    globalThis.setTimeout = ((fn: () => void) => realSetTimeout(fn, 0)) as typeof setTimeout;
    try {
      await assert.rejects(enablePushNotifications(s.env, 'en'), { message: 'push:sw-unavailable' });
    } finally {
      globalThis.setTimeout = realSetTimeout;
    }
  });
});

describe('disablePushNotifications', () => {
  it('tells the server, unsubscribes the device and forgets the record', async () => {
    const s = setup();
    await enablePushNotifications(s.env, 'en');
    s.calls.length = 0;
    assert.equal(await disablePushNotifications(s.env), 'off');
    assert.deepEqual(s.calls, ['post:unsubscribe', 'sub.unsubscribe']);
    assert.deepEqual(s.posts.at(-1)!.body, { action: 'unsubscribe', endpoint: 'https://push.example/endpoint-1' });
    assert.equal(s.store.size, 0);
    assert.equal(s.getSub(), null);
  });

  it('stays on when the server fails, so it can be retried', async () => {
    const s = setup();
    await enablePushNotifications(s.env, 'en');
    const failing = setup({ failUnsubscribePost: true, existing: true, permission: 'granted' });
    failing.store.set(PUSH_RECORD_KEY, s.store.get(PUSH_RECORD_KEY)!);
    await assert.rejects(disablePushNotifications(failing.env), { message: 'push:failed' });
    assert.ok(failing.getSub());
    assert.equal(await readPushState(failing.env, 'user-1'), 'on');
  });
});

describe('cleanupPushOnSignOut', () => {
  it('removes the subscription while the token still works', async () => {
    const s = setup();
    await enablePushNotifications(s.env, 'en');
    s.calls.length = 0;
    await cleanupPushOnSignOut(s.env);
    assert.deepEqual(s.calls, ['post:unsubscribe', 'sub.unsubscribe']);
    assert.equal(s.store.size, 0);
  });

  it('does nothing when this device never opted in, and never throws', async () => {
    const s = setup({ existing: true });
    await cleanupPushOnSignOut(s.env);
    assert.deepEqual(s.calls, []);
    const f = setup({ failUnsubscribePost: true });
    await enablePushNotifications(f.env, 'en');
    await assert.doesNotReject(cleanupPushOnSignOut(f.env));
    assert.equal(f.store.size, 0);
    assert.equal(f.getSub(), null, 'device stops receiving even if the server call failed');
  });

  it('stops device delivery even if the session has expired', async () => {
    const s = setup();
    await enablePushNotifications(s.env, 'en');
    await cleanupPushOnSignOut({ ...s.env, getAuth: async () => { throw new Error('expired'); } });
    assert.equal(s.getSub(), null);
  });

  it('leaves another user\'s subscription at the server alone', async () => {
    const s = setup();
    await enablePushNotifications(s.env, 'en');
    const other = { ...s.env, getAuth: async () => ({ userId: 'user-2', token: 'tok-2' }) };
    s.posts.length = 0;
    await cleanupPushOnSignOut(other);
    assert.equal(s.posts.length, 0);
  });
});
