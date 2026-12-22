// Private device notifications (Web Push). Run by netlify/functions/mail-push.mjs (subscribe and
// unsubscribe, signed-in users only) and by receive-mail after a new inbound mail is saved.
// Subscriptions and this deploy's VAPID key pair live in separate private Netlify Blobs stores, keyed by
// the deployment (production or develop) that the request URL belongs to. A notification carries only
// {language}: never a sender, subject or any other mail content.
import { createHash } from 'node:crypto';

export const SUBSCRIPTIONS_STORE = 'frankiflow-mail-push-subscriptions';
export const KEYS_STORE = 'frankiflow-mail-push-keys';
export const MAX_BODY_BYTES = 4096;
export const MAX_ENDPOINT_LENGTH = 1024;
export const MAX_SUBSCRIPTIONS_PER_USER = 10;
export const PUSH_TTL_SECONDS = 12 * 60 * 60;
export const PUSH_TIMEOUT_MS = 5000;

const ENVIRONMENTS = {
  production: 'https://mail.frankiflow.de',
  develop: 'https://develop--frankiflow-mail.netlify.app',
};
const USER_ID = /^[A-Za-z0-9-]{1,64}$/;
const P256DH = /^[A-Za-z0-9_-]{87}$/; // 65 bytes, base64url
const AUTH = /^[A-Za-z0-9_-]{22}$/; // 16 bytes, base64url

// Exact hosts of the browser push services, and the suffixes that are services' own subdomains.
const PUSH_HOSTS = new Set(['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com']);
const PUSH_SUFFIXES = ['.web.push.apple.com', '.notify.windows.com'];

// Functions do not inherit BRANCH or CONTEXT at runtime: match the request URL against the known
// deployments (the main alias is production), never a caller-provided Origin header.
export function pushEnvironment(url) {
  let origin;
  try { origin = new URL(url).origin; } catch { return null; }
  if (origin === ENVIRONMENTS.production || origin === 'https://main--frankiflow-mail.netlify.app') {
    return { name: 'production', origin: ENVIRONMENTS.production };
  }
  if (origin === ENVIRONMENTS.develop) return { name: 'develop', origin: ENVIRONMENTS.develop };
  return null;
}

// HTTPS only, a trusted push service host, no credentials, no port, no odd host spelling.
export function isTrustedEndpoint(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > MAX_ENDPOINT_LENGTH || !/^https:\/\//.test(endpoint)) return false;
  let url;
  try { url = new URL(endpoint); } catch { return false; }
  const written = endpoint.slice('https://'.length).split(/[/?#]/)[0];
  if (url.protocol !== 'https:' || url.username || url.password || url.port || written !== url.hostname) return false;
  return PUSH_HOSTS.has(url.hostname) || PUSH_SUFFIXES.some(suffix => url.hostname.endsWith(suffix));
}

const sha = value => createHash('sha256').update(value).digest('hex');

async function defaultStore(name) {
  const { getStore } = await import('@netlify/blobs');
  return getStore({ name, consistency: 'strong' });
}
function defaults(deps = {}) {
  let subscriptions; let keys;
  return {
    now: deps.now || Date.now,
    logger: deps.logger || console,
    subscriptions: deps.subscriptions || {
      get: async (...a) => (subscriptions ||= await defaultStore(SUBSCRIPTIONS_STORE)).get(...a),
      set: async (...a) => (subscriptions ||= await defaultStore(SUBSCRIPTIONS_STORE)).set(...a),
      delete: async (...a) => (subscriptions ||= await defaultStore(SUBSCRIPTIONS_STORE)).delete(...a),
      list: async (...a) => (subscriptions ||= await defaultStore(SUBSCRIPTIONS_STORE)).list(...a),
    },
    keys: deps.keys || {
      get: async (...a) => (keys ||= await defaultStore(KEYS_STORE)).get(...a),
      set: async (...a) => (keys ||= await defaultStore(KEYS_STORE)).set(...a),
    },
    webpush: deps.webpush || null,
  };
}
const loadWebpush = async d => d.webpush || (d.webpush = (await import('web-push')).default);

// One VAPID pair per environment, created once. onlyIfNew plus a re-read means that two first
// requests at the same time end up with the same pair.
async function vapidKeys(d, environment) {
  const key = `${environment.name}/vapid`;
  const valid = value => value && typeof value.publicKey === 'string' && typeof value.privateKey === 'string' ? value : null;
  const existing = valid(await d.keys.get(key, { type: 'json' }));
  if (existing) return existing;
  const webpush = await loadWebpush(d);
  await d.keys.set(key, JSON.stringify(webpush.generateVAPIDKeys()), { onlyIfNew: true });
  const stored = valid(await d.keys.get(key, { type: 'json' }));
  if (!stored) throw new Error('Push keys are unavailable');
  return stored;
}

const recordKey = (environment, userId, endpoint) => `${environment.name}/user/${userId}/${sha(endpoint)}`;
const ownerKey = (environment, endpoint) => `${environment.name}/owner/${sha(endpoint)}`;
const userPrefix = (environment, userId) => `${environment.name}/user/${userId}/`;

async function listKeys(d, prefix) {
  const result = await d.subscriptions.list({ prefix });
  return (result?.blobs || []).map(blob => blob.key);
}

// A subscription as sent by the browser (PushSubscriptionJSON), or null when it is not acceptable.
function parseSubscription(value, now) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (!isTrustedEndpoint(value.endpoint)) return null;
  const keys = value.keys;
  if (!keys || typeof keys.p256dh !== 'string' || typeof keys.auth !== 'string') return null;
  if (!P256DH.test(keys.p256dh) || !AUTH.test(keys.auth) || Buffer.from(keys.p256dh, 'base64url')[0] !== 4) return null;
  const expirationTime = value.expirationTime ?? null;
  if (expirationTime !== null && (typeof expirationTime !== 'number' || !Number.isFinite(expirationTime) || expirationTime <= now)) return null;
  return { endpoint: value.endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth }, expirationTime };
}

async function subscribe(d, environment, userId, body) {
  const subscription = parseSubscription(body.subscription, d.now());
  if (!subscription || (body.language !== 'de' && body.language !== 'en')) return { status: 400, body: { error: 'invalid' } };
  const key = recordKey(environment, userId, subscription.endpoint);
  const own = await listKeys(d, userPrefix(environment, userId));
  if (!own.includes(key) && own.length >= MAX_SUBSCRIPTIONS_PER_USER) return { status: 400, body: { error: 'too-many' } };
  // The first user to register an endpoint owns it; nobody else can overwrite or remove it.
  const claim = ownerKey(environment, subscription.endpoint);
  const claimed = await d.subscriptions.set(claim, userId, { onlyIfNew: true });
  if (claimed?.modified === false && (await d.subscriptions.get(claim, { type: 'text' })) !== userId) {
    return { status: 409, body: { error: 'conflict' } };
  }
  await d.subscriptions.set(key, JSON.stringify({ ...subscription, language: body.language, createdAt: d.now() }));
  return { status: 200, body: { ok: true } };
}

async function unsubscribe(d, environment, userId, body) {
  if (typeof body.endpoint !== 'string' || !body.endpoint || body.endpoint.length > MAX_ENDPOINT_LENGTH) {
    return { status: 400, body: { error: 'invalid' } };
  }
  // Only this user's own record is addressed; the owner entry goes only if it is also theirs.
  await d.subscriptions.delete(recordKey(environment, userId, body.endpoint));
  const claim = ownerKey(environment, body.endpoint);
  if ((await d.subscriptions.get(claim, { type: 'text' })) === userId) await d.subscriptions.delete(claim);
  return { status: 200, body: { ok: true } };
}

// Reads at most maxBytes of the request body.
async function readJson(request, maxBytes) {
  const length = Number(request.headers.get('content-length'));
  if (Number.isFinite(length) && length > maxBytes) return { tooLarge: true };
  if (!request.body) return {};
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) { await reader.cancel().catch(() => {}); return { tooLarge: true }; }
    chunks.push(value);
  }
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? { body: parsed } : {};
  } catch { return {}; }
}

// POST /api/mail-push. deps (tests only): subscriptions, keys (blob-like stores), webpush, now, logger.
export function createPushHandler({ createClient, ...deps }) {
  const d = defaults(deps);
  const respond = (status, body) => Response.json(body, { status, headers: {
    'cache-control': 'private, no-store, max-age=0', 'x-content-type-options': 'nosniff' } });
  return async request => {
    if (request.method !== 'POST') return respond(405, { error: 'method' });
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin) return respond(403, { error: 'forbidden' });
    const environment = pushEnvironment(request.url);
    if (!environment) return respond(404, { error: 'unavailable' });
    const authorization = request.headers.get('authorization');
    if (!authorization || !authorization.trim()) return respond(401, { error: 'unauthorized' });
    try {
      // Sign in first, so an unauthenticated caller cannot make us read a body.
      const client = createClient({ authorization });
      let result;
      try { result = await client.auth.getUser(); } catch { return respond(401, { error: 'unauthorized' }); }
      const user = result?.data?.user;
      if (result?.error || !user || !USER_ID.test(String(user.id))) return respond(401, { error: 'unauthorized' });
      const access = await client.from('frankiflow_mail_users').select('user_id').eq('user_id', user.id).eq('active', true).maybeSingle();
      if (access.error) throw new Error('Access check failed');
      if (!access.data) return respond(403, { error: 'denied' });

      const { body, tooLarge } = await readJson(request, MAX_BODY_BYTES);
      if (tooLarge) return respond(413, { error: 'too-large' });
      if (!body) return respond(400, { error: 'invalid' });
      if (body.action === 'key') return respond(200, { publicKey: (await vapidKeys(d, environment)).publicKey });
      const outcome = body.action === 'subscribe' ? await subscribe(d, environment, user.id, body)
        : body.action === 'unsubscribe' ? await unsubscribe(d, environment, user.id, body)
        : { status: 400, body: { error: 'invalid' } };
      return respond(outcome.status, outcome.body);
    } catch {
      d.logger.error('mail-push failed'); // no endpoint, key or error text: they could identify a device
      return respond(500, { error: 'failed' });
    }
  };
}

const withDeadline = (promise, ms) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('timeout')), ms);
  promise.then(resolve, reject).finally(() => clearTimeout(timer));
});

// Tells every device of the given users that new mail arrived. Best effort: it never throws, and a
// failing provider or store never changes the outcome of the mail it reports. Subscriptions that
// the push service reports as gone (404/410) or that have expired are removed.
export async function notifyUsers({ url, userIds }, deps) {
  const d = defaults(deps);
  const result = { sent: 0, removed: 0, failed: 0 };
  try {
    const environment = pushEnvironment(url);
    const users = [...new Set((userIds || []).map(String))].filter(id => USER_ID.test(id));
    if (!environment || !users.length) return result;
    const vapid = await vapidKeys(d, environment);
    const webpush = await loadWebpush(d);
    const remove = async (key, endpoint, userId) => {
      await d.subscriptions.delete(key);
      const claim = ownerKey(environment, endpoint);
      if ((await d.subscriptions.get(claim, { type: 'text' })) === userId) await d.subscriptions.delete(claim);
      result.removed++;
    };
    const deliver = async (key, userId) => {
      let record;
      try {
        record = await d.subscriptions.get(key, { type: 'json' });
        if (!record || !isTrustedEndpoint(record.endpoint) || (record.language !== 'de' && record.language !== 'en')) return;
        if (typeof record.expirationTime === 'number' && record.expirationTime <= d.now()) return await remove(key, record.endpoint, userId);
        await withDeadline(webpush.sendNotification(
          { endpoint: record.endpoint, keys: record.keys },
          JSON.stringify({ language: record.language }),
          { TTL: PUSH_TTL_SECONDS, timeout: PUSH_TIMEOUT_MS, urgency: 'normal',
            vapidDetails: { subject: environment.origin, publicKey: vapid.publicKey, privateKey: vapid.privateKey } }),
        PUSH_TIMEOUT_MS * 2);
        result.sent++;
      } catch (failure) {
        // A redirect (3xx) or any other error leaves the subscription alone; only "gone" removes it.
        if (record && (failure?.statusCode === 404 || failure?.statusCode === 410)) {
          try { await remove(key, record.endpoint, userId); } catch { result.failed++; }
        } else result.failed++;
      }
    };
    const jobs = [];
    for (const userId of users) {
      for (const key of await listKeys(d, userPrefix(environment, userId))) jobs.push(deliver(key, userId));
    }
    await Promise.all(jobs);
  } catch {
    d.logger.error('Push notification failed');
    result.failed++;
  }
  return result;
}
