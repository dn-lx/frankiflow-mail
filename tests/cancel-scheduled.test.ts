import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cancelScheduledMessages, scheduledToDraft, type CancelScheduledBackend } from '../src/lib/mail/cancel-scheduled.ts';
import { createDemoBackend } from '../src/lib/backend/demo/index.ts';
import type { Draft, Message, MessagePatch } from '../src/lib/backend/types.ts';
import { createMemoryStorage } from './helpers/memory-storage.ts';

function message(overrides: Partial<Message> = {}): Message {
  return {
    id: 'm1', threadId: 't1', mailboxId: 'mb-info', direction: 'outbound', folder: 'scheduled',
    from: { address: 'info@example.de', name: 'Info' }, to: ['a@example.de'], cc: ['c@example.de'], bcc: [],
    subject: 'Angebot', textBody: 'Hallo', htmlBody: '<p>Hallo</p>', preview: 'Hallo',
    isRead: true, isStarred: false, isPinned: false, priority: 'normal',
    hasAttachments: true,
    attachments: [{ id: 'a1', messageId: 'm1', filename: 'x.pdf', contentType: 'application/pdf', size: 10 }],
    labelIds: [], scheduledAt: '2030-01-01T08:00:00.000Z', inReplyTo: 'parent-1',
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function recorder(mode: 'demo' | 'live' = 'demo') {
  const calls: string[] = [];
  const drafts: Draft[] = [];
  const patches: { ids: string[]; patch: MessagePatch }[] = [];
  const backend: CancelScheduledBackend = {
    mode,
    async saveDraft(d) { calls.push('saveDraft'); drafts.push(d); return { id: `d${drafts.length}` }; },
    async updateMessages(ids, patch) { calls.push('updateMessages'); patches.push({ ids, patch }); },
    async deleteForever(ids) { calls.push(`deleteForever:${ids.join(',')}`); },
  };
  return { backend, calls, drafts, patches };
}

describe('scheduledToDraft', () => {
  it('keeps content, recipients, reply reference and attachments but drops the scheduled time', () => {
    const d = scheduledToDraft(message());
    assert.deepEqual(d, {
      mailboxId: 'mb-info', to: ['a@example.de'], cc: ['c@example.de'], bcc: [], subject: 'Angebot',
      html: '<p>Hallo</p>', text: 'Hallo', inReplyToMessageId: 'parent-1',
      attachments: [{ id: 'a1', messageId: 'm1', filename: 'x.pdf', contentType: 'application/pdf', size: 10 }],
    });
    assert.equal('scheduledAt' in d, false);
    assert.equal('id' in d, false, 'always a new draft');
  });

  it('omits inReplyToMessageId for a new message', () => {
    assert.equal('inReplyToMessageId' in scheduledToDraft(message({ inReplyTo: undefined })), false);
  });
});

describe('cancelScheduledMessages', () => {
  it('saves drafts first, then trashes and deletes only the scheduled copies', async () => {
    const r = recorder();
    const n = await cancelScheduledMessages(r.backend, [
      message({ id: 's1' }),
      message({ id: 'in1', folder: 'inbox', direction: 'inbound' }),
      message({ id: 's2', subject: 'Zweites' }),
    ]);
    assert.equal(n, 2);
    assert.deepEqual(r.calls, ['saveDraft', 'saveDraft', 'updateMessages', 'deleteForever:s1,s2']);
    assert.deepEqual(r.patches, [{ ids: ['s1', 's2'], patch: { folder: 'trash' } }]);
    assert.deepEqual(r.drafts.map((d) => d.subject), ['Angebot', 'Zweites']);
  });

  it('does nothing without scheduled messages', async () => {
    const r = recorder();
    assert.equal(await cancelScheduledMessages(r.backend, [message({ folder: 'sent' })]), 0);
    assert.deepEqual(r.calls, []);
  });

  it('cancels each scheduled message at the provider in live mode, one at a time', async () => {
    const r = recorder('live');
    const cancelled: string[] = [];
    r.backend.cancelScheduled = async (id) => { cancelled.push(id); };
    const n = await cancelScheduledMessages(r.backend, [message(), message({ id: 'm2' }), message({ id: 'm3', folder: 'inbox' })]);
    assert.equal(n, 2);
    assert.deepEqual(cancelled, ['m1', 'm2']);
    assert.deepEqual(r.calls, []);
  });

  it('stops at the first provider failure in live mode', async () => {
    const r = recorder('live');
    const cancelled: string[] = [];
    r.backend.cancelScheduled = async (id) => { cancelled.push(id); throw new Error('send:not-cancellable'); };
    await assert.rejects(cancelScheduledMessages(r.backend, [message(), message({ id: 'm2' })]), { message: 'send:not-cancellable' });
    assert.deepEqual(cancelled, ['m1']);
  });

  it('refuses live mode without a cancelScheduled method, without touching the backend', async () => {
    const r = recorder('live');
    await assert.rejects(cancelScheduledMessages(r.backend, [message()]), { message: 'invalid:mode' });
    assert.deepEqual(r.calls, []);
  });

  it('stops before removing the scheduled copy when saving a draft fails', async () => {
    const r = recorder();
    r.backend.saveDraft = async () => { throw new Error('network:offline'); };
    await assert.rejects(cancelScheduledMessages(r.backend, [message()]), { message: 'network:offline' });
    assert.deepEqual(r.calls, []);
  });

  it('moves a seeded scheduled thread back to Drafts in the demo backend', async () => {
    const backend = createDemoBackend(createMemoryStorage());
    assert.equal((await backend.signIn('demo@frankiflow.de', 'demo1234')).ok, true);
    const { threads: scheduled } = await backend.listThreads({ folder: 'scheduled', limit: 500 });
    assert.ok(scheduled.length > 0, 'seed has a scheduled thread');
    const thread = scheduled[0]!;
    const msgs = await backend.getThread(thread.id);
    // A plain move is what the list used to do; the demo backend rejects it.
    await assert.rejects(
      backend.updateMessages(msgs.filter((m) => m.folder === 'scheduled').map((m) => m.id), { folder: 'drafts' }),
      { message: 'invalid:folder' },
    );
    const n = await cancelScheduledMessages(backend, msgs);
    assert.ok(n > 0);
    const after = await backend.listThreads({ folder: 'scheduled', limit: 500 });
    assert.equal(after.threads.some((t) => t.id === thread.id), false, 'no longer scheduled');
    const drafts = await backend.listThreads({ folder: 'drafts', limit: 500 });
    assert.ok(drafts.threads.some((t) => t.subject === thread.subject), 'back in Drafts');
    const trash = await backend.listThreads({ folder: 'trash', limit: 500 });
    assert.equal(trash.threads.some((t) => t.id === thread.id), false, 'scheduled copy deleted, not in Trash');
  });
});
