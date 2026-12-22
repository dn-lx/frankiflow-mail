import test from 'node:test';
import assert from 'node:assert/strict';
import { createReceiver } from '../netlify/lib/receive-mail.mjs';

const signed = { 'svix-id': 'a', 'svix-timestamp': '1', 'svix-signature': 'v1,x' };
const post = headers => new Request('http://x/api/receive-mail', { method: 'POST', body: '{}', headers });
const receiver = (env, verify) => createReceiver({
  query: () => { throw new Error('the database must not be touched'); },
  saveFile: () => {},
  Resend: class { webhooks = { verify }; },
  env,
});

test('refuses to run without secrets', async () => {
  assert.equal((await receiver(() => undefined, () => ({}))(post(signed))).status, 503);
});

test('rejects unsigned and wrongly signed requests', async () => {
  const handler = receiver(() => 'set', () => { throw new Error('bad'); });
  assert.equal((await handler(post({}))).status, 400);
  assert.equal((await handler(post(signed))).status, 400);
});

test('saves the Message-ID of sent mail', async () => {
  for (const type of ['email.sent', 'email.delivered']) {
    const calls = [];
    const handler = createReceiver({
      query: async (text, params) => { calls.push(params); return []; },
      saveFile: () => {},
      Resend: class { webhooks = { verify: () => ({ type, data: { email_id: '1', message_id: '<a@b>' } }) }; },
      env: () => 'set',
    });
    assert.equal((await handler(post(signed))).status, 200);
    assert.deepEqual(calls, [['1', '<a@b>']]);
  }
});

// A whole inbound delivery against a fake database. `existing` = already saved, `inserted` = false when
// another delivery of the same mail wins the race, `account` = null for an unknown alias.
function delivery({ existing = false, inserted = true, account = { id: 'acc1', address: 'info@frankiflow.de' },
  users = [{ user_id: 'u1' }, { user_id: 'u2' }], notify, failQuery } = {}) {
  const calls = [];
  const email = { from: 'Ann <ann@example.com>', to: ['info@frankiflow.de'], subject: 'Hello', text: 'Body text',
    headers: {}, attachments: [], message_id: '<m@example.com>', created_at: '2026-12-20T10:00:00.000Z' };
  const query = async (text, params) => {
    calls.push({ text, params });
    if (failQuery?.(text)) throw new Error('database down');
    if (text.startsWith('select id from public.frankiflow_mail_messages')) return existing ? [{ id: 'old' }] : [];
    if (text.includes('from public.frankiflow_mail_accounts where address')) return account ? [account] : [];
    if (text.includes('insert into public.frankiflow_mail_threads')) return [{ id: 't1' }];
    if (text.includes('insert into public.frankiflow_mail_messages')) return inserted ? [{ id: 'm1' }] : [];
    if (text.includes('frankiflow_mail_user_accounts ua')) return users;
    return [];
  };
  const handler = createReceiver({
    query, saveFile: () => {}, env: () => 'set', notify,
    Resend: class {
      webhooks = { verify: () => ({ type: 'email.received', data: { email_id: 'e1' } }) };
      emails = { receiving: { get: async () => ({ data: email, error: null }) } };
    },
  });
  const send = () => handler(new Request('https://mail.frankiflow.de/api/receive-mail', { method: 'POST', body: '{}', headers: signed }));
  return { calls, send };
}

test('notifies only the active users assigned to the mailbox, once the mail is saved', async () => {
  const notices = [];
  const d = delivery({ notify: async notice => { notices.push(notice); } });
  assert.equal((await d.send()).status, 200);
  assert.deepEqual(notices, [{ url: 'https://mail.frankiflow.de/api/receive-mail', userIds: ['u1', 'u2'] }]);
  const lookup = d.calls.find(call => call.text.includes('frankiflow_mail_user_accounts ua'));
  assert.deepEqual(lookup.params, ['acc1']);
  assert.match(lookup.text, /u\.active = true/);
  assert.match(lookup.text, /ua\.account_id = \$1/);
  assert.ok(d.calls.indexOf(lookup) > d.calls.findIndex(call => call.text.includes('insert into public.frankiflow_mail_messages')));
});

test('does not notify for a repeated delivery, a lost race or an unknown alias', async () => {
  for (const options of [{ existing: true }, { inserted: false }, { account: null }]) {
    const notices = [];
    const d = delivery({ ...options, notify: async notice => { notices.push(notice); } });
    assert.equal((await d.send()).status, 200);
    assert.deepEqual(notices, []);
    assert.ok(!d.calls.some(call => call.text.includes('frankiflow_mail_user_accounts')));
  }
});

test('a failing notification or user lookup never changes the receipt status', async () => {
  const quiet = console.error;
  console.error = () => {};
  try {
    const throwing = delivery({ notify: async () => { throw new Error('push down'); } });
    assert.equal((await throwing.send()).status, 200);
    const lookup = delivery({ notify: async () => { throw new Error('must not run'); }, failQuery: text => text.includes('frankiflow_mail_user_accounts') });
    assert.equal((await lookup.send()).status, 200);
    assert.equal((await delivery().send()).status, 200); // no notifier configured
  } finally { console.error = quiet; }
});

test('ignores other events', async () => {
  const handler = receiver(() => 'set', () => ({ type: 'email.opened', data: { email_id: '1' } }));
  assert.equal((await handler(post(signed))).status, 200);
});
