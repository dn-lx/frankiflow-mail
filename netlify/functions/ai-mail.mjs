// The AI helper for writing and translating mail.
import { createHandler } from '../lib/ai-mail/handler.mjs';
import { createClient } from '../lib/neon.mjs';

const handler = createHandler({ createClient, env: name => process.env[name] });
export default request => handler(request);
export const config = { path: '/api/ai-mail' };
