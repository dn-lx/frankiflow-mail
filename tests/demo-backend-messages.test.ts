import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INFO, TEAM, DAY_MS, signedInBackend, listAll, makeDraft } from "./demo-backend-helpers.ts";

describe('message updates', () => {
  it('archive moves a thread out of the inbox and back again', async () => {
    const backend = await signedInBackend();
    await backend.updateMessages(['msg-01'], { folder: 'archive' });
    assert.ok((await listAll(backend, 'archive', INFO)).some((t) => t.id === 'th-01'));
    assert.equal((await listAll(backend, 'inbox', INFO)).some((t) => t.id === 'th-01'), false);

    await backend.updateMessages(['msg-01'], { folder: 'inbox' });
    assert.ok((await listAll(backend, 'inbox', INFO)).some((t) => t.id === 'th-01'));
  });

  it('move to trash puts the thread in trash', async () => {
    const backend = await signedInBackend();
    await backend.updateMessages(['msg-02'], { folder: 'trash' });
    assert.ok((await listAll(backend, 'trash')).some((t) => t.id === 'th-02'));
    assert.equal((await listAll(backend, 'all')).some((t) => t.id === 'th-02'), false);
  });

  it('star and unstar', async () => {
    const backend = await signedInBackend();
    await backend.updateMessages(['msg-02'], { isStarred: true });
    assert.ok((await listAll(backend, 'starred')).some((t) => t.id === 'th-02'));

    await backend.updateMessages(['msg-02'], { isStarred: false });
    assert.equal((await listAll(backend, 'starred')).some((t) => t.id === 'th-02'), false);
  });

  it('pin and unpin reorder the inbox', async () => {
    const backend = await signedInBackend();
    await backend.updateMessages(['msg-02'], { isPinned: true });
    const pinned = await listAll(backend, 'inbox', INFO);
    assert.deepEqual(
      pinned.slice(0, 2).map((t) => t.id).sort(),
      ['th-01', 'th-02']
    );
    assert.equal(pinned[0].isPinned, true);
    assert.equal(pinned[1].isPinned, true);

    await backend.updateMessages(['msg-02'], { isPinned: false });
    const unpinned = await listAll(backend, 'inbox', INFO);
    assert.equal(unpinned[0].id, 'th-01');
    assert.equal(unpinned.find((t) => t.id === 'th-02')?.isPinned, false);
  });

  it('label add and remove', async () => {
    const backend = await signedInBackend();
    // msg-02 starts with lbl-angebote only.
    await backend.updateMessages(['msg-02'], { labelIdsAdd: ['lbl-privat'] });
    let [msg] = await backend.getThread('th-02');
    assert.deepEqual(msg.labelIds.slice().sort(), ['lbl-angebote', 'lbl-privat']);

    await backend.updateMessages(['msg-02'], { labelIdsRemove: ['lbl-angebote'] });
    [msg] = await backend.getThread('th-02');
    assert.deepEqual(msg.labelIds, ['lbl-privat']);
  });

  it('deleteForever rejects messages outside trash and spam', async () => {
    const backend = await signedInBackend();
    await assert.rejects(backend.deleteForever(['msg-01']), {
      message: 'permission:denied',
    });
    const [msg] = await backend.getThread('th-01');
    assert.equal(msg.id, 'msg-01');
  });

  it('deleteForever removes messages from trash', async () => {
    const backend = await signedInBackend();
    await backend.deleteForever(['msg-44']);
    await assert.rejects(backend.getThread('th-44'), { message: 'not-found' });
    assert.equal((await listAll(backend, 'trash')).some((t) => t.id === 'th-44'), false);
  });
});

describe('drafts', () => {
  it('saveDraft makes the draft appear in drafts', async () => {
    const backend = await signedInBackend();
    const { id } = await backend.saveDraft(makeDraft({ subject: 'Entwurf Alpha' }));
    const drafts = await listAll(backend, 'drafts', INFO);
    assert.ok(
      drafts.some((t) => t.latestMessageId === id && t.subject === 'Entwurf Alpha')
    );
  });

  it('saveDraft with an existing id updates that draft', async () => {
    const backend = await signedInBackend();
    const { id } = await backend.saveDraft(makeDraft({ subject: 'Entwurf Beta' }));
    const second = await backend.saveDraft(
      makeDraft({ id, subject: 'Entwurf Beta überarbeitet' })
    );
    assert.equal(second.id, id);
    const drafts = await listAll(backend, 'drafts', INFO);
    const matching = drafts.filter((t) => t.latestMessageId === id);
    assert.equal(matching.length, 1);
    assert.equal(matching[0].subject, 'Entwurf Beta überarbeitet');
  });

  it('deleteDraft removes the draft', async () => {
    const backend = await signedInBackend();
    const { id } = await backend.saveDraft(makeDraft({ subject: 'Entwurf Gamma' }));
    await backend.deleteDraft(id);
    const drafts = await listAll(backend, 'drafts', INFO);
    assert.equal(drafts.some((t) => t.latestMessageId === id), false);
  });

  it('sending a saved draft removes the draft and sends it', async () => {
    const backend = await signedInBackend();
    const { id } = await backend.saveDraft(makeDraft({ subject: 'Entwurf Delta' }));
    const result = await backend.send(makeDraft({ id, subject: 'Entwurf Delta' }));
    assert.equal(result.ok, true);

    const drafts = await listAll(backend, 'drafts', INFO);
    assert.equal(drafts.some((t) => t.latestMessageId === id), false);
    const sent = await listAll(backend, 'sent', INFO);
    assert.ok(sent.some((t) => t.subject === 'Entwurf Delta'));
  });
});

describe('send', () => {
  it('rejects an invalid recipient with compose:invalid-recipient', async () => {
    const backend = await signedInBackend();
    await assert.rejects(
      backend.send(makeDraft({ to: ['kein-gueltiger-empfaenger'] })),
      { message: 'compose:invalid-recipient' }
    );
    await assert.rejects(backend.send(makeDraft({ to: [] })), {
      message: 'compose:invalid-recipient',
    });
  });

  it('a sent message appears in Sent', async () => {
    const backend = await signedInBackend();
    const result = await backend.send(makeDraft({ subject: 'Versand Test Sent' }));
    assert.equal(result.ok, true);
    assert.ok(result.messageId);

    const sent = await listAll(backend, 'sent', INFO);
    assert.ok(
      sent.some(
        (t) => t.latestMessageId === result.messageId && t.subject === 'Versand Test Sent'
      )
    );
  });

  it('sending to team@frankiflow.de delivers to that mailbox inbox', async () => {
    const backend = await signedInBackend();
    const result = await backend.send(
      makeDraft({ to: ['team@frankiflow.de'], subject: 'Interne Frage Einsatz' })
    );
    assert.equal(result.ok, true);

    const teamInbox = await listAll(backend, 'inbox', TEAM);
    const delivered = teamInbox.find((t) => t.subject === 'Interne Frage Einsatz');
    assert.ok(delivered, 'message was not delivered to the team inbox');
    // The thread also contains the outbound copy in the info mailbox's Sent.
    assert.ok(delivered.mailboxIds.includes(TEAM));
  });

  it('a reply stays in its existing thread', async () => {
    const backend = await signedInBackend();
    const before = await backend.getThread('th-03');
    assert.equal(before.length, 2);

    const result = await backend.send(
      makeDraft({
        subject: 'Re: Treppenhausreinigung Bornheim',
        inReplyToMessageId: 'msg-03a',
      })
    );
    assert.equal(result.ok, true);

    const after = await backend.getThread('th-03');
    assert.equal(after.length, 3);
    const reply = after[after.length - 1];
    assert.equal(reply.id, result.messageId);
    assert.equal(reply.threadId, 'th-03');
  });

  it('a past or invalid scheduledAt rejects with invalid:schedule and sends nothing', async () => {
    const backend = await signedInBackend();
    const past = new Date(Date.now() - DAY_MS).toISOString();
    await assert.rejects(backend.send(makeDraft({ subject: 'Zu spät', scheduledAt: past })), {
      message: 'invalid:schedule',
    });
    await assert.rejects(backend.send(makeDraft({ subject: 'Zu spät', scheduledAt: 'morgen' })), {
      message: 'invalid:schedule',
    });
    const sent = await listAll(backend, 'sent', INFO);
    assert.equal(sent.some((t) => t.subject === 'Zu spät'), false);
  });

  it('a scheduledAt less than one minute ahead rejects like live, and one minute ahead is accepted', async () => {
    const backend = await signedInBackend();
    const soon = new Date(Date.now() + 30_000).toISOString();
    await assert.rejects(backend.send(makeDraft({ subject: 'Zu knapp', scheduledAt: soon })), {
      message: 'invalid:schedule',
    });
    const scheduled = await listAll(backend, 'scheduled', INFO);
    assert.equal(scheduled.some((t) => t.subject === 'Zu knapp'), false);
    const later = new Date(Date.now() + 2 * 60_000).toISOString();
    const result = await backend.send(makeDraft({ subject: 'Knapp genug', scheduledAt: later }));
    assert.equal(result.ok, true);
  });

  it('a future scheduledAt lands in Scheduled, not Sent', async () => {
    const backend = await signedInBackend();
    const scheduledAt = new Date(Date.now() + 2 * DAY_MS).toISOString();
    const result = await backend.send(
      makeDraft({ subject: 'Geplant Test', scheduledAt })
    );
    assert.equal(result.ok, true);

    const scheduled = await listAll(backend, 'scheduled', INFO);
    assert.ok(scheduled.some((t) => t.latestMessageId === result.messageId));
    const sent = await listAll(backend, 'sent', INFO);
    assert.equal(sent.some((t) => t.latestMessageId === result.messageId), false);
  });
});

describe('labels, settings and listeners', () => {
  it('updateLabel renames and recolours a label', async () => {
    const backend = await signedInBackend();
    const label = await backend.updateLabel('lbl-privat', { name: '  Persönlich ', color: '#123456' });
    assert.deepEqual(label, { id: 'lbl-privat', name: 'Persönlich', color: '#123456' });
    const stored = (await backend.listLabels()).find((l) => l.id === 'lbl-privat');
    assert.deepEqual(stored, label);
    await assert.rejects(backend.updateLabel('lbl-missing', { name: 'X' }), { message: 'not-found' });
    await assert.rejects(backend.updateLabel('lbl-privat', { name: '  ' }), { message: 'invalid:label-name' });
  });

  it('new users default to English', async () => {
    const backend = await signedInBackend();
    assert.equal((await backend.getSettings()).language, 'en');
  });

  it('a throwing listener does not stop the others', async () => {
    const backend = await signedInBackend();
    let called = 0;
    const offBad = backend.onChange(() => {
      throw new Error('boom');
    });
    const offGood = backend.onChange(() => {
      called += 1;
    });
    await backend.updateMessages(['msg-02'], { isRead: true });
    offBad();
    offGood();
    assert.ok(called >= 1);
  });
});
