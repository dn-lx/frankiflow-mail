// Phone notifications (Web Push) for a signed-in user on this device.
// Everything the browser or the network offers comes in through PushEnv, so tests can mock it
// and the demo never touches any of it (only the live settings screen builds a real PushEnv).

export const PUSH_ENDPOINT = '/api/mail-push';
export const PUSH_RECORD_KEY = 'ffmail-phone-notifications';
const READY_TIMEOUT_MS = 8000;
const SIGNOUT_TIMEOUT_MS = 4000;

export type PushLang = 'de' | 'en';
export type PushState = 'unsupported' | 'install' | 'denied' | 'off' | 'on';
export type PushAuth = { userId: string; token: string };

// The slice of a browser PushSubscription we use.
export type PushSub = {
  endpoint: string;
  options?: { applicationServerKey?: ArrayBuffer | ArrayBufferView | null };
  toJSON(): unknown;
  unsubscribe(): Promise<boolean>;
};
export type PushReg = {
  pushManager: {
    getSubscription(): Promise<PushSub | null>;
    subscribe(options: { userVisibleOnly: boolean; applicationServerKey: Uint8Array }): Promise<PushSub>;
  };
};

export type PushEnv = {
  supported: boolean; // Notification, service worker and PushManager all exist
  ios: boolean; // iPhone or iPad
  standalone: boolean; // opened from the Home Screen
  permission(): string; // Notification.permission, or 'denied' if unknown
  requestPermission(): Promise<string>; // Notification.requestPermission
  getRegistration(): Promise<PushReg | undefined>; // existing /sw.js registration, scope /
  register(): Promise<unknown>; // register /sw.js with scope /
  ready(): Promise<PushReg>; // navigator.serviceWorker.ready
  getAuth(): Promise<PushAuth | null>; // db.auth.getSession(): user id and access token
  fetch: typeof fetch;
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
};

// 'push:...' codes are shown by the settings screen; the rest are passed through.
export class PushError extends Error {}
const fail = (code: string) => new PushError(code);

// URL-safe base64 public key to the bytes PushManager wants.
export function decodeApplicationServerKey(key: string): Uint8Array {
  const clean = key.trim().replace(/=+$/, '').replace(/-/g, '+').replace(/_/g, '/');
  if (!clean || !/^[A-Za-z0-9+/]+$/.test(clean) || clean.length % 4 === 1) throw fail('push:bad-key');
  const raw = atob(clean + '='.repeat((4 - (clean.length % 4)) % 4));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

// Which user and subscription on this device opted in. Without it the device counts as off.
type Record_ = { userId: string; endpoint: string };
function readRecord(env: PushEnv): Record_ | null {
  try {
    const value = JSON.parse(env.storage?.getItem(PUSH_RECORD_KEY) ?? 'null') as Partial<Record_> | null;
    return value && typeof value.userId === 'string' && typeof value.endpoint === 'string'
      ? { userId: value.userId, endpoint: value.endpoint } : null;
  } catch { return null; }
}
function writeRecord(env: PushEnv, record: Record_ | null): void {
  try {
    if (record) env.storage?.setItem(PUSH_RECORD_KEY, JSON.stringify(record));
    else env.storage?.removeItem(PUSH_RECORD_KEY);
  } catch { /* storage unavailable: the device just shows as off */ }
}

function withTimeout<T>(promise: Promise<T>, ms: number, code: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(fail(code)), ms); });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// The /sw.js registration (scope /), registering it if nobody did yet. Never waits forever.
async function readyRegistration(env: PushEnv): Promise<PushReg> {
  if (!(await env.getRegistration())) await env.register();
  return withTimeout(env.ready(), READY_TIMEOUT_MS, 'push:sw-unavailable');
}

export async function readPushState(env: PushEnv, userId: string): Promise<PushState> {
  // iPhone and iPad only offer push to an app added to the Home Screen (iOS 16.4+).
  if (env.ios && !env.standalone) return 'install';
  if (!env.supported) return 'unsupported';
  if (env.permission() === 'denied') return 'denied';
  const record = readRecord(env);
  if (env.permission() !== 'granted' || !record || record.userId !== userId) return 'off';
  try {
    const sub = await (await env.getRegistration())?.pushManager.getSubscription();
    if (sub && sub.endpoint === record.endpoint) return 'on';
  } catch { /* treated as off */ }
  writeRecord(env, null);
  return 'off';
}

async function post(env: PushEnv, auth: PushAuth, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await env.fetch(PUSH_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.token}` },
      body: JSON.stringify(body),
    });
  } catch { throw fail('network:offline'); }
  let payload: Record<string, unknown> = {};
  try { payload = JSON.parse(await response.text()) as Record<string, unknown>; } catch { /* checked below */ }
  if (response.status === 401) throw fail('auth:required');
  if (!response.ok) throw fail('push:failed');
  return payload;
}

function sameKey(sub: PushSub, key: Uint8Array): boolean {
  const have = sub.options?.applicationServerKey;
  if (!have) return true; // unknown: keep it
  const bytes = have instanceof ArrayBuffer ? new Uint8Array(have)
    : new Uint8Array(have.buffer, have.byteOffset, have.byteLength);
  return bytes.length === key.length && bytes.every((b, i) => b === key[i]);
}

// Call this straight from the click handler (no await before it): the permission prompt needs the gesture.
export async function enablePushNotifications(env: PushEnv, language: PushLang): Promise<PushState> {
  const permission = env.supported ? await env.requestPermission() : 'unsupported';
  if (permission === 'unsupported') throw fail('push:unsupported');
  if (permission === 'denied') return 'denied';
  if (permission !== 'granted') return 'off'; // dismissed: nothing is stored or sent

  const auth = await env.getAuth();
  if (!auth) throw fail('auth:required');
  const { publicKey } = await post(env, auth, { action: 'key' });
  if (typeof publicKey !== 'string') throw fail('push:failed');
  const key = decodeApplicationServerKey(publicKey);

  const reg = await readyRegistration(env);
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub, key)) { await sub.unsubscribe(); sub = null; }
  const created = !sub;
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  try {
    const result = await post(env, auth, { action: 'subscribe', subscription: sub.toJSON(), language });
    if (result.ok !== true) throw fail('push:failed');
  } catch (error) {
    // Do not leave a device subscription the server does not know about.
    if (created) await sub.unsubscribe().catch(() => false);
    throw error;
  }
  writeRecord(env, { userId: auth.userId, endpoint: sub.endpoint });
  return 'on';
}

// Switch off: the server forgets the endpoint first; if that fails the device stays on, so retry works.
export async function disablePushNotifications(env: PushEnv): Promise<PushState> {
  const record = readRecord(env);
  const sub = await (await env.getRegistration())?.pushManager.getSubscription();
  const endpoint = sub?.endpoint ?? record?.endpoint;
  if (endpoint) {
    const auth = await env.getAuth();
    if (!auth) throw fail('auth:required');
    const result = await post(env, auth, { action: 'unsubscribe', endpoint });
    if (result.ok !== true) throw fail('push:failed');
  }
  await sub?.unsubscribe();
  writeRecord(env, null);
  return 'off';
}

// On sign-out, while the token still works. Best effort and quick; never blocks or fails the sign-out.
// Only touches a subscription this app recorded for the signed-in user.
export async function cleanupPushOnSignOut(env: PushEnv): Promise<void> {
  const record = readRecord(env);
  if (!record || !env.supported) return;
  const run = async () => {
    // Even an expired session or a stalled API must not hold up local opt-out.
    const remote = async () => {
      const auth = await env.getAuth();
      if (auth?.userId === record.userId) {
        await post(env, auth, { action: 'unsubscribe', endpoint: record.endpoint });
      }
    };
    const local = async () => {
      const sub = await (await env.getRegistration())?.pushManager.getSubscription();
      if (sub?.endpoint === record.endpoint) await sub.unsubscribe();
    };
    await Promise.allSettled([remote(), local()]);
  };
  try { await withTimeout(run(), SIGNOUT_TIMEOUT_MS, 'push:timeout'); } catch { /* ignore */ }
  writeRecord(env, null);
}

// The real browser, for the live settings screen and sign-out. `getAuth` comes from the live backend.
export function browserPushEnv(getAuth: PushEnv['getAuth']): PushEnv {
  const w = typeof window === 'undefined' ? undefined : window;
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  const sw = nav?.serviceWorker;
  const ios = !!nav && (/iPad|iPhone|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1));
  let storage: PushEnv['storage'] = null;
  try { storage = w?.localStorage ?? null; } catch { /* blocked */ }
  return {
    supported: !!w && 'Notification' in w && !!sw && 'PushManager' in w,
    ios,
    standalone: !!w && (w.matchMedia?.('(display-mode: standalone)').matches === true
      || (nav as { standalone?: boolean } | undefined)?.standalone === true),
    permission: () => (typeof Notification === 'undefined' ? 'denied' : Notification.permission),
    requestPermission: () => Notification.requestPermission(),
    getRegistration: async () => (await sw?.getRegistration('/')) as unknown as PushReg | undefined,
    register: () => sw!.register('/sw.js', { scope: '/' }),
    ready: () => sw!.ready as unknown as Promise<PushReg>,
    getAuth,
    fetch: (input, init) => fetch(input, init),
    storage,
  };
}
