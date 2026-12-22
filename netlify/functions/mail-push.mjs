// Device notification subscriptions: public key, subscribe, unsubscribe. Signed-in users only.
import { createPushHandler } from '../lib/mail-push.mjs';
import { createClient } from '../lib/neon.mjs';

const handler = createPushHandler({ createClient });
export default request => handler(request);
export const config = { path: '/api/mail-push' };
