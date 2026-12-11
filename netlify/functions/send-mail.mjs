// The Supabase send-mail function, running on Netlify against Neon.
// Netlify limits a request to about 6 MB, so large attachments fail here.
import { Resend } from 'resend';
import { createHandler } from '../../supabase/functions/send-mail/handler.mjs';
import { createClient } from '../lib/neon.mjs';

const handler = createHandler({ createClient, Resend, env: name => process.env[name] });
export default request => handler(request);
export const config = { path: '/api/send-mail' };
