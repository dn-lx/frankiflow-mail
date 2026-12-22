// Resend inbound webhook. Needs RESEND_API_KEY, RESEND_WEBHOOK_SECRET and DATABASE_URL.
// After a new mail is saved, its assigned users' devices get a generic notification (netlify/lib/mail-push.mjs).
import { neon } from '@neondatabase/serverless';
import { getStore } from '@netlify/blobs';
import { Resend } from 'resend';
import { createReceiver } from '../lib/receive-mail.mjs';
import { notifyUsers } from '../lib/mail-push.mjs';

const env = name => process.env[name];
const handler = createReceiver({
  query: (text, params) => neon(env('DATABASE_URL')).query(text, params),
  saveFile: (path, bytes, contentType) => getStore({ name: 'frankiflow-mail-attachments', consistency: 'strong' })
    .set(path, new Blob([bytes]), { metadata: { contentType } }),
  Resend,
  env,
  notify: notifyUsers,
});

export default request => handler(request);
export const config = { path: '/api/receive-mail' };
