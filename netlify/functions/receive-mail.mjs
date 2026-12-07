// Resend inbound webhook. Needs RESEND_API_KEY, RESEND_WEBHOOK_SECRET and DATABASE_URL.
// Push notifications are not sent from here yet.
import { neon } from '@neondatabase/serverless';
import { getStore } from '@netlify/blobs';
import { Resend } from 'resend';
import { createReceiver } from '../lib/receive-mail.mjs';

const env = name => process.env[name];
const handler = createReceiver({
  query: (text, params) => neon(env('DATABASE_URL')).query(text, params),
  saveFile: (path, bytes, contentType) => getStore({ name: 'frankiflow-mail-attachments', consistency: 'strong' })
    .set(path, new Blob([bytes]), { metadata: { contentType } }),
  Resend,
  env,
});

export default request => handler(request);
export const config = { path: '/api/receive-mail' };
