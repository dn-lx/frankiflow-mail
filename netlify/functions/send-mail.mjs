// Sends mail. Netlify limits a request to about 6 MB, so larger files arrive as staged uploads
// (an uploadId instead of content) and are delivered by netlify/lib/send-mail/large-files.mjs.
import { Resend } from 'resend';
import { createHandler } from '../lib/send-mail/handler.mjs';
import { createClient } from '../lib/neon.mjs';

const handler = createHandler({ createClient, Resend, env: name => process.env[name] });
export default request => handler(request);
export const config = { path: '/api/send-mail' };
