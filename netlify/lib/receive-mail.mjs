// Incoming mail from Resend, for Resend webhooks.
// Runs without a signed-in user, so it needs the database owner connection;
// the Resend webhook signature is what lets a request in.

const MAX_ATTACHMENTS = 20;
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;

const cleanText = (value, max = 250000) => String(value ?? '').slice(0, max);
const asArray = value => Array.isArray(value) ? value.map(String).map(v => v.trim()).filter(Boolean) : [];
const safeFilename = name => name.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 160) || 'attachment';
const textPreview = (text, html) => (text || (html || '')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' '))
  .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim().slice(0, 180);

function parseMailbox(value) {
  const trimmed = value.trim();
  const match = trimmed.match(/^(.*?)\s*<([^>]+)>\s*$/);
  return match
    ? { name: match[1].replace(/^"|"$/g, '').trim() || null, address: match[2].trim().toLowerCase() }
    : { name: null, address: trimmed.toLowerCase() };
}

// The receiving subdomain is only a delivery detail: treat it as the normal company address.
function canonicalRecipient(value) {
  const { address } = parseMailbox(value);
  return address.endsWith('@inbound.frankiflow.de') ? `${address.split('@')[0]}@frankiflow.de` : address;
}

function headerValue(headers, name) {
  const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === name);
  if (!entry) return null;
  return Array.isArray(entry[1]) ? entry[1].map(String).join(' ') : cleanText(entry[1], 4000).trim() || null;
}

const emailAddresses = value =>
  [...new Set((String(value || '').match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || []).map(canonicalRecipient))];

const isShared = address => address === 'mail@frankiflow.de' || address === 'mail@inbound.frankiflow.de';

// query(text, params) -> rows; saveFile(path, bytes, contentType); env(name) -> string;
// notify({ url, userIds }) tells those users' devices about new mail (optional, best effort).
export function createReceiver({ query, saveFile, Resend, env, notify, fetch: download = fetch }) {
  const one = async (text, params) => (await query(text, params))[0] || null;
  const ok = () => new Response('OK', { status: 200 });

  // Which mailbox gets the mail: a directly named one, else the mailbox of the mail it
  // replies to, else (only for the shared address) the primary mailbox.
  async function findAccount(candidates, transportTo, parentAccountId) {
    const direct = candidates.filter(address => !isShared(address));
    if (direct.length) {
      const rows = await query('select id, address from public.frankiflow_mail_accounts where address = any($1::text[])', [direct]);
      const byAddress = new Map(rows.map(a => [String(a.address).toLowerCase(), a]));
      const hit = direct.find(address => byAddress.has(address));
      if (hit) return byAddress.get(hit);
    }
    if (parentAccountId) {
      const parent = await one('select id, address from public.frankiflow_mail_accounts where id = $1', [parentAccountId]);
      if (parent) return parent;
    }
    if (![...candidates, ...transportTo].some(isShared)) return null;
    return one('select id, address from public.frankiflow_mail_accounts where is_primary limit 1', []);
  }

  // Saves one received mail with its thread and attachments. Safe to run twice.
  async function store(resend, event, emailId, url) {
    if (await one('select id from public.frankiflow_mail_messages where resend_email_id = $1', [emailId])) return ok();
    const { data: email, error } = await resend.emails.receiving.get(emailId);
    if (error || !email) throw new Error(error?.message || 'Could not retrieve received email');

    const headers = email.headers || {};
    const transportTo = asArray(email.to).map(canonicalRecipient);
    const visibleTo = emailAddresses(headerValue(headers, 'to'));
    const canonicalTo = visibleTo.length ? visibleTo : transportTo;
    const candidates = [...new Set([
      ...['x-original-to', 'original-recipient', 'x-envelope-to', 'envelope-to', 'x-forwarded-to', 'to']
        .flatMap(name => emailAddresses(headerValue(headers, name))),
      ...transportTo,
      ...asArray(event.data?.received_for).map(canonicalRecipient),
    ])];

    const sender = parseMailbox(cleanText(email.from, 1000));
    const replyToRaw = asArray(email.reply_to)[0];
    const replyTo = replyToRaw ? parseMailbox(replyToRaw).address : sender.address;
    const inReplyTo = headerValue(headers, 'in-reply-to');
    const references = headerValue(headers, 'references');

    const ids = [inReplyTo, references].flatMap(value => value?.match(/<[^>]+>/g) || []);
    const parent = ids.length ? await one(
      'select thread_id, account_id from public.frankiflow_mail_messages where internet_message_id = any($1::text[]) order by created_at desc limit 1',
      [ids]) : null;

    const account = await findAccount(candidates, transportTo, parent?.account_id);
    if (!account) {
      console.warn('Ignoring inbound mail for an unconfigured alias', { emailId });
      return ok();
    }
    const address = String(account.address).toLowerCase();
    const to = canonicalTo.length && !canonicalTo.every(isShared) ? canonicalTo : [address];
    const subject = cleanText(email.subject, 998) || '(no subject)';
    const receivedAt = cleanText(email.created_at || event.data?.created_at, 100) || new Date().toISOString();
    const attachments = Array.isArray(email.attachments) ? email.attachments.slice(0, MAX_ATTACHMENTS) : [];

    const threadId = parent?.thread_id || (await one(
      'insert into public.frankiflow_mail_threads (subject, last_message_at, message_count) values ($1, $2, 0) returning id',
      [subject, receivedAt])).id;

    // No row back means another delivery of the same mail won the race.
    const inserted = await one(
      `insert into public.frankiflow_mail_messages
        (thread_id, account_id, provider_message_id, resend_email_id, internet_message_id, in_reply_to, references_header,
         direction, folder, from_address, from_name, to_addresses, cc_addresses, bcc_addresses, reply_to, subject,
         text_body, html_body, preview, is_read, has_attachments, received_at)
       values ($1,$2,$3,$3,$4,$5,$6,'inbound','inbox',$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,false,$17,$18)
       on conflict do nothing returning id`,
      [threadId, account.id, emailId,
        cleanText(email.message_id || event.data?.message_id, 1000).trim() || null, inReplyTo, references,
        sender.address || 'unknown@invalid.local', sender.name, to,
        asArray(email.cc).map(canonicalRecipient), asArray(email.bcc).map(canonicalRecipient),
        replyTo || sender.address || null, subject,
        cleanText(email.text, 250000) || null, cleanText(email.html, 500000) || null,
        textPreview(email.text, email.html), attachments.length > 0, receivedAt]);
    if (!inserted) return ok();

    for (const attachment of attachments) {
      try {
        const { data: details, error: failed } = await resend.emails.receiving.attachments.get({ id: attachment.id, emailId });
        if (failed || !details?.download_url) throw new Error(failed?.message || 'Attachment URL unavailable');
        if (Number(details.size || 0) > MAX_ATTACHMENT_BYTES) continue;
        const response = await download(details.download_url);
        if (!response.ok) throw new Error(`Attachment download failed: ${response.status}`);
        const bytes = await response.arrayBuffer();
        if (bytes.byteLength > MAX_ATTACHMENT_BYTES) continue;
        const filename = safeFilename(details.filename || attachment.filename || 'attachment');
        const path = `${account.id}/${inserted.id}/${attachment.id}-${filename}`;
        const type = details.content_type || attachment.content_type || null;
        await saveFile(path, bytes, type || 'application/octet-stream');
        await query(
          'insert into public.frankiflow_mail_attachments (message_id, filename, content_type, size_bytes, storage_path) values ($1,$2,$3,$4,$5)',
          [inserted.id, filename, type, bytes.byteLength, path]);
      } catch (failure) {
        console.error('Attachment processing failed', attachment?.id, failure);
      }
    }

    await query('update public.frankiflow_mail_threads set last_message_at = $2, message_count = message_count + 1 where id = $1',
      [threadId, receivedAt]);
    await notifyAssigned(account.id, url);
    return ok();
  }

  // Only for a newly saved mail, and only for active users assigned to its mailbox (the same rule as
  // frankiflow_mail_can_access_account in neon/access.sql). Never changes the receipt status.
  async function notifyAssigned(accountId, url) {
    if (!notify) return;
    try {
      const rows = await query(
        `select distinct ua.user_id from public.frankiflow_mail_user_accounts ua
         join public.frankiflow_mail_users u on u.user_id = ua.user_id and u.active = true
         where ua.account_id = $1`, [accountId]);
      await notify({ url, userIds: rows.map(row => String(row.user_id)) });
    } catch {
      console.error('Push notification failed');
    }
  }

  // Replies are threaded by Message-ID, which is often not known yet when
  // send-mail finishes (and never for scheduled mail). Resend reports it here.
  async function saveMessageId(emailId, messageId) {
    if (messageId) await query(
      `update public.frankiflow_mail_messages set internet_message_id = $2
       where resend_email_id = $1 and direction = 'outbound' and internet_message_id is null`,
      [emailId, messageId]);
    return ok();
  }

  return async function receive(request) {
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
    const apiKey = env('RESEND_API_KEY');
    const webhookSecret = env('RESEND_WEBHOOK_SECRET');
    if (!apiKey || !webhookSecret || !env('DATABASE_URL')) {
      console.error('receive-mail is missing required server secrets');
      return new Response('Not configured', { status: 503 });
    }
    const id = request.headers.get('svix-id');
    const timestamp = request.headers.get('svix-timestamp');
    const signature = request.headers.get('svix-signature');
    if (!id || !timestamp || !signature) return new Response('Invalid signature', { status: 400 });

    const resend = new Resend(apiKey);
    let event;
    try {
      event = resend.webhooks.verify({ payload: await request.text(), headers: { id, timestamp, signature }, webhookSecret });
    } catch {
      return new Response('Invalid signature', { status: 400 });
    }
    const emailId = cleanText(event?.data?.email_id, 200).trim();
    const sent = event?.type === 'email.sent' || event?.type === 'email.delivered';
    if (!emailId || !(sent || event.type === 'email.received')) return ok();
    try {
      if (sent) return await saveMessageId(emailId, cleanText(event.data.message_id, 1000).trim());
      return await store(resend, event, emailId, request.url);
    } catch (failure) {
      console.error('Inbound processing failed', failure);
      return new Response('Processing failed', { status: 500 });
    }
  };
}
