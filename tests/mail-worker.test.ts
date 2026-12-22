// Home-screen install (manifest, icons, layout metadata) and the new-mail service worker.
// The worker's real event handlers run in a node:vm sandbox with mocked browser objects.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const swSource = read('public/sw.js');
const ORIGIN = 'https://mail.example.test';
const INBOX = `${ORIGIN}/mail/`;

type Listener = (event: Record<string, unknown>) => unknown;
type FakeWindow = { url: string; focus?: () => Promise<void>; navigate?: () => Promise<void> };

/** Runs public/sw.js in a fresh sandbox and records everything it does. */
function loadWorker(opts: { caches?: string[]; windows?: FakeWindow[]; focusFails?: boolean } = {}) {
  const listeners: Record<string, Listener> = {};
  const log = {
    deleted: [] as string[],
    shown: [] as { title: string; options: unknown }[],
    opened: [] as string[],
    focused: [] as string[],
    navigated: [] as string[],
    calls: [] as string[],
  };
  const windows: FakeWindow[] = (opts.windows ?? []).map((w) => ({
    url: w.url,
    focus: async () => {
      if (opts.focusFails) throw new Error('no focus');
      log.focused.push(w.url);
    },
    navigate: async () => {
      log.navigated.push(w.url);
    },
  }));
  const sandbox: Record<string, unknown> = {
    URL,
    JSON,
    Promise,
    location: { origin: ORIGIN },
    addEventListener: (type: string, fn: Listener) => {
      listeners[type] = fn;
    },
    skipWaiting: async () => {
      log.calls.push('skipWaiting');
    },
    caches: {
      keys: async () => opts.caches ?? [],
      delete: async (key: string) => {
        log.deleted.push(key);
        return true;
      },
    },
    clients: {
      claim: async () => {
        log.calls.push('claim');
      },
      matchAll: async () => windows,
      openWindow: async (url: string) => {
        log.opened.push(url);
      },
    },
    registration: {
      unregister: async () => {
        log.calls.push('unregister');
      },
      showNotification: async (title: string, options: unknown) => {
        log.shown.push({ title, options: JSON.parse(JSON.stringify(options)) });
      },
    },
  };
  sandbox.self = sandbox;
  vm.runInContext(swSource, vm.createContext(sandbox));

  /** Fires an event and waits for what the handler passed to waitUntil. */
  async function fire(type: string, event: Record<string, unknown> = {}) {
    const pending: Promise<unknown>[] = [];
    const handler = listeners[type];
    assert.ok(handler, `no ${type} handler`);
    await handler({ ...event, waitUntil: (p: Promise<unknown>) => pending.push(p) });
    await Promise.all(pending);
  }
  return { listeners, log, fire };
}

const push = (payload: unknown) => ({
  data: {
    json: () => {
      if (payload instanceof Error) throw payload;
      return payload;
    },
  },
});
const click = () => {
  let closed = 0;
  return { event: { notification: { close: () => closed++ } }, closed: () => closed };
};

// ---- worker ----

test('worker only listens for install, activate, push and notificationclick (no fetch handler)', () => {
  const { listeners } = loadWorker();
  assert.deepEqual(Object.keys(listeners).sort(), ['activate', 'install', 'notificationclick', 'push']);
  assert.ok(!/caches\.(open|put|add)|\.match\(/.test(swSource), 'worker must not store anything');
});

test('install activates the new worker promptly', async () => {
  const { fire, log } = loadWorker();
  await fire('install');
  assert.deepEqual(log.calls, ['skipWaiting']);
});

test('activate removes only the old app caches, takes over, and leaves open tabs alone', async () => {
  const { fire, log } = loadWorker({
    caches: ['frankiflow-mail-dev-v21', 'frankiflow-mail-dev-v3', 'someone-else'],
    windows: [{ url: `${INBOX}?draft=1` }],
  });
  await fire('activate');
  assert.deepEqual(log.deleted, ['frankiflow-mail-dev-v21', 'frankiflow-mail-dev-v3']);
  assert.deepEqual(log.calls, ['claim']);
  assert.deepEqual(log.navigated, [], 'open drafts must not be reloaded');
});

test('activate still takes over when Cache Storage fails', async () => {
  const listeners: Record<string, Listener> = {};
  const calls: string[] = [];
  const sandbox: Record<string, unknown> = {
    Promise,
    addEventListener: (t: string, fn: Listener) => (listeners[t] = fn),
    caches: { keys: async () => { throw new Error('denied'); } },
    clients: { claim: async () => { calls.push('claim'); } },
  };
  sandbox.self = sandbox;
  vm.runInContext(swSource, vm.createContext(sandbox));
  const pending: Promise<unknown>[] = [];
  listeners.activate!({ waitUntil: (p: Promise<unknown>) => pending.push(p) });
  await Promise.all(pending);
  assert.deepEqual(calls, ['claim']);
});

for (const [language, body] of [
  ['de', 'Neue E-Mail eingegangen.'],
  ['en', 'You have new mail.'],
] as const) {
  test(`push with language ${language} shows the generic notification with icon and badge`, async () => {
    const { fire, log } = loadWorker();
    await fire('push', push({ language }));
    assert.deepEqual(log.shown, [
      {
        title: 'FrankiFlow Mail',
        options: { body, lang: language, icon: '/mail-icon-192.png', badge: '/mail-badge.png', tag: 'new-mail', renotify: true },
      },
    ]);
  });
}

test('push shows a generic English notification for missing, unknown or unreadable payloads', async () => {
  for (const payload of [{ language: 'fr' }, {}, null, 'text', new Error('not json')]) {
    const { fire, log } = loadWorker();
    await fire('push', push(payload));
    assert.equal(log.shown.length, 1);
    assert.equal((log.shown[0]!.options as { body: string }).body, 'You have new mail.');
  }
  const { fire, log } = loadWorker();
  await fire('push', {});
  assert.equal(log.shown.length, 1, 'a push without data still shows a notification');
});

test('push never shows private or untrusted payload content', async () => {
  const { fire, log } = loadWorker();
  await fire(
    'push',
    push({
      language: 'de',
      title: 'Salary review',
      body: 'Your bonus is 10000',
      from: 'boss@example.test',
      subject: 'Confidential',
      url: 'https://evil.example/phish',
      icon: 'https://evil.example/i.png',
      tag: 'x',
      data: { url: 'https://evil.example/' },
    }),
  );
  const shown = JSON.stringify(log.shown);
  for (const secret of ['Salary', 'bonus', 'boss@', 'Confidential', 'evil.example']) {
    assert.ok(!shown.includes(secret), `leaked ${secret}`);
  }
  assert.equal(log.shown[0]!.title, 'FrankiFlow Mail');
});

test('notification click focuses an open mail window without navigating it', async () => {
  const { fire, log } = loadWorker({
    windows: [{ url: `${ORIGIN}/settings/` }, { url: `${INBOX}?compose=draft-1` }],
  });
  const c = click();
  await fire('notificationclick', c.event);
  assert.equal(c.closed(), 1);
  assert.deepEqual(log.focused, [`${INBOX}?compose=draft-1`]);
  assert.deepEqual(log.navigated, []);
  assert.deepEqual(log.opened, []);
});

test('notification click focuses another open window rather than discarding it', async () => {
  const { fire, log } = loadWorker({ windows: [{ url: `${ORIGIN}/settings/` }] });
  await fire('notificationclick', click().event);
  assert.deepEqual(log.focused, [`${ORIGIN}/settings/`]);
  assert.deepEqual(log.navigated, []);
  assert.deepEqual(log.opened, []);
});

test('notification click opens the inbox when no window is open or focusing fails', async () => {
  const none = loadWorker();
  await none.fire('notificationclick', click().event);
  assert.deepEqual(none.log.opened, [INBOX]);

  const failing = loadWorker({ windows: [{ url: INBOX }], focusFails: true });
  await failing.fire('notificationclick', click().event);
  assert.deepEqual(failing.log.opened, [INBOX]);
  assert.deepEqual(failing.log.navigated, []);
});

test('notification click ignores any url carried by the notification', async () => {
  const { fire, log } = loadWorker();
  const event = {
    notification: { close() {}, data: { url: 'https://evil.example/phish' }, tag: 'x' },
    action: 'https://evil.example/',
  };
  await fire('notificationclick', event);
  assert.deepEqual(log.opened, [INBOX]);
});

// ---- manifest, icons, layout, registration ----

const manifest = JSON.parse(read('public/manifest.webmanifest'));

function pngSize(path: string) {
  const buf = readFileSync(new URL(`../public/${path}`, import.meta.url));
  assert.equal(buf.subarray(1, 4).toString(), 'PNG', `${path} is not a PNG`);
  return `${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}`;
}

test('manifest describes a standalone FrankiFlow Mail app starting at /mail/', () => {
  assert.equal(manifest.id, '/');
  assert.equal(manifest.name, 'FrankiFlow Mail');
  assert.equal(manifest.start_url, '/mail/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.theme_color, '#0c3447');
  assert.equal(manifest.background_color, '#0c3447');
});

test('manifest icons are versioned, exist at their declared size, and cover any and maskable', () => {
  const byPurpose = (purpose: string) => manifest.icons.filter((i: { purpose: string }) => i.purpose === purpose);
  assert.deepEqual(
    byPurpose('any').map((i: { sizes: string }) => i.sizes).sort(),
    ['192x192', '512x512'],
  );
  assert.deepEqual(byPurpose('maskable').map((i: { sizes: string }) => i.sizes), ['512x512']);
  for (const icon of manifest.icons as { src: string; sizes: string; type: string }[]) {
    assert.match(icon.src, /^\/[\w-]+\.png\?v=\d+$/);
    assert.equal(icon.type, 'image/png');
    assert.equal(pngSize(icon.src.split('?')[0]!.slice(1)), icon.sizes);
  }
  assert.equal(new Set(manifest.icons.map((i: { src: string }) => i.src.split('?v=')[1])).size, 1);
});

test('Apple and notification icons exist at the sizes the app uses', () => {
  assert.equal(pngSize('apple-touch-icon.png'), '180x180');
  assert.equal(pngSize('mail-badge.png'), '96x96');
  assert.equal(pngSize('mail-icon-192.png'), '192x192');
  assert.ok(existsSync(new URL('../public/icon.svg', import.meta.url)));
});

test('layout links the versioned manifest and Apple icon, keeps the SVG favicon, and mounts the worker', () => {
  const layout = read('src/app/layout.tsx');
  assert.match(layout, /manifest:\s*"\/manifest\.webmanifest\?v=\d+"/);
  assert.match(layout, /icon:\s*"\/icon\.svg"/);
  assert.match(layout, /url:\s*"\/apple-touch-icon\.png\?v=\d+"/);
  assert.match(layout, /appleWebApp:\s*\{\s*capable:\s*true/);
  assert.match(layout, /<MailWorker \/>/);
  assert.equal(layout.match(/manifest\.webmanifest\?v=(\d+)/)![1], manifest.icons[0].src.split('?v=')[1]);
});

test('worker component registers /sw.js and never asks for notification permission', () => {
  const component = read('src/components/providers/mail-worker.tsx');
  assert.match(component, /^'use client';/);
  assert.match(component, /serviceWorker\.register\('\/sw\.js'/);
  assert.ok(!/requestPermission|Notification\.|PushManager|\.subscribe\(/.test(component));
});
