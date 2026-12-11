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

test('ignores other events', async () => {
  const handler = receiver(() => 'set', () => ({ type: 'email.opened', data: { email_id: '1' } }));
  assert.equal((await handler(post(signed))).status, 200);
});
