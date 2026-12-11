// The Supabase ai-mail function, running on Netlify against Neon.
import { createHandler } from '../../supabase/functions/ai-mail/handler.mjs';
import { createClient } from '../lib/neon.mjs';

const handler = createHandler({ createClient, env: name => process.env[name] });
export default request => handler(request);
export const config = { path: '/api/ai-mail' };
