import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoBackend } from '../src/lib/backend/demo/index.ts';
import type { ThreadQuery, ThreadSummary } from '../src/lib/backend/types.ts';
import { createMemoryStorage } from './helpers/memory-storage.ts';
import { ADMIN_EMAIL, ADMIN_PASSWORD, INFO, signedInBackend, listAll, makeDraft } from "./demo-backend-helpers.ts";

describe('session', () => {
  it('getSession is null before sign-in and returns the session after', async () => {
    const backend = createDemoBackend(createMemoryStorage());
    assert.equal(await backend.getSession(), null);

    const result = await backend.signIn(ADMIN_EMAIL, ADMIN_PASSWORD);
    assert.equal(result.ok, true);

    const session = await backend.getSession();
    assert.ok(session);
    assert.equal(session.email, ADMIN_EMAIL);
    assert.equal(session.role, 'admin');
    assert.equal(session.mode, 'demo');
  });

  it('wrong password returns auth:invalid and creates no session', async () => {
    const backend = createDemoBackend(createMemoryStorage());
    assert.deepEqual(await backend.signIn(ADMIN_EMAIL, 'falsch-123'), { ok: false, error: 'auth:invalid' });
    assert.equal(await backend.getSession(), null);
  });

  it('signOut clears the session', async () => {
    const backend = await signedInBackend();
    await backend.signOut();
    assert.equal(await backend.getSession(), null);
  });

  it('session survives creating a new backend on the same storage', async () => {
    const storage = createMemoryStorage();
    const first = createDemoBackend(storage);
    await first.signIn(ADMIN_EMAIL, ADMIN_PASSWORD);

    const second = createDemoBackend(storage);
    const session = await second.getSession();
    assert.ok(session);
    assert.equal(session.email, ADMIN_EMAIL);
  });
});

describe('folders', () => {
  it('inbox lists threads with pinned first, then newest first', async () => {
    const backend = await signedInBackend();
    const threads = await listAll(backend, 'inbox');
    assert.ok(threads.length > 0);
    assert.equal(threads[0].id, 'th-01');
    assert.equal(threads[0].isPinned, true);

    let seenUnpinned = false;
    for (let i = 0; i < threads.length; i += 1) {
      if (!threads[i].isPinned) {
        seenUnpinned = true;
      } else {
        assert.equal(seenUnpinned, false, 'pinned thread listed after an unpinned one');
      }
      if (i > 0 && threads[i - 1].isPinned === threads[i].isPinned) {
        assert.ok(
          threads[i - 1].lastMessageAt >= threads[i].lastMessageAt,
          'threads are not sorted newest first'
        );
      }
    }
  });

  it('all excludes spam and trash threads', async () => {
    const backend = await signedInBackend();
    // Sanity check against the seed: these threads exist in spam/trash.
    const spam = (await listAll(backend, 'spam')).map((t) => t.id);
    const trash = (await listAll(backend, 'trash')).map((t) => t.id);
    assert.ok(spam.includes('th-43'));
    assert.ok(trash.includes('th-44'));
    assert.ok(trash.includes('th-45'));

    const ids = (await listAll(backend, 'all')).map((t) => t.id);
    assert.ok(ids.includes('th-01'));
    for (const id of [...spam, ...trash]) {
      assert.equal(ids.includes(id), false, `${id} must not appear in all`);
    }
  });

  it('all excludes drafts and scheduled; starred excludes trash and spam', async () => {
    const backend = await signedInBackend();
    const { id } = await backend.saveDraft(makeDraft({ subject: 'Entwurf Ordner' }));
    const all = await listAll(backend, 'all');
    assert.equal(all.some((t) => t.id === 'th-37'), false, 'scheduled thread in all');
    assert.equal(all.some((t) => t.latestMessageId === id), false, 'draft in all');

    await backend.updateMessages(['msg-44', 'msg-43'], { isStarred: true });
    const starred = (await listAll(backend, 'starred')).map((t) => t.id);
    assert.equal(starred.includes('th-44'), false);
    assert.equal(starred.includes('th-43'), false);
  });

  it('counts use the list predicate: unread only, spam not in all', async () => {
    const backend = await signedInBackend();
    await backend.saveDraft(makeDraft({ subject: 'Gelesener Entwurf' }));
    const counts = await backend.counts();
    assert.equal(counts.drafts, 0);
    assert.equal(counts.scheduled, 0);
    assert.ok((counts.spam ?? 0) >= 1);
    const allBefore = counts.all ?? 0;
    await backend.updateMessages(['msg-43'], { isRead: true });
    assert.equal((await backend.counts()).all, allBefore);
  });

  it('pinned threads beyond the first page are still returned, before unpinned ones', async () => {
    const backend = await signedInBackend();
    const inbox = await listAll(backend, 'inbox', INFO);
    const toPin = inbox.slice(0, 6).map((t) => t.latestMessageId);
    await backend.updateMessages(toPin, { isPinned: true });
    const expected = (await listAll(backend, 'inbox', INFO)).map((t) => t.id);

    const walked: ThreadSummary[] = [];
    let before: string | undefined;
    for (let page = 0; page < 50; page += 1) {
      const q: ThreadQuery = { folder: 'inbox', mailboxId: INFO, limit: 2 };
      if (before) q.before = before;
      const result = await backend.listThreads(q);
      walked.push(...result.threads);
      before = result.nextBefore;
      if (!before) break;
    }
    assert.deepEqual(walked.map((t) => t.id), expected);
    const firstUnpinned = walked.findIndex((t) => !t.isPinned);
    assert.ok(firstUnpinned >= 6);
    assert.equal(walked.slice(firstUnpinned).some((t) => t.isPinned), false);
  });

  it('starred shows only starred threads', async () => {
    const backend = await signedInBackend();
    const threads = await listAll(backend, 'starred');
    assert.ok(threads.length > 0);
    for (const t of threads) {
      assert.equal(t.isStarred, true, `${t.id} is not starred`);
    }
    const ids = threads.map((t) => t.id);
    assert.ok(ids.includes('th-01'));
    assert.equal(ids.includes('th-02'), false);
  });

  it('pagination with limit and before returns disjoint pages', async () => {
    const backend = await signedInBackend();
    const first = await backend.listThreads({ folder: 'inbox', limit: 10 });
    assert.equal(first.threads.length, 10);
    const cursor = first.nextBefore;
    assert.ok(cursor, 'expected a nextBefore cursor when more threads exist');

    const second = await backend.listThreads({ folder: 'inbox', limit: 10, before: cursor });
    assert.equal(second.threads.length, 10);

    const firstIds = new Set(first.threads.map((t) => t.id));
    for (const t of second.threads) {
      assert.equal(firstIds.has(t.id), false, `${t.id} appears on both pages`);
    }
  });

  it('walking all pages yields the full inbox exactly once and in order', async () => {
    const backend = await signedInBackend();
    const everything = (await listAll(backend, 'inbox')).map((t) => t.id);

    const walked: string[] = [];
    let before: string | undefined;
    for (let page = 0; page < 50; page += 1) {
      const q: ThreadQuery = { folder: 'inbox', limit: 7 };
      if (before) q.before = before;
      const result = await backend.listThreads(q);
      walked.push(...result.threads.map((t) => t.id));
      before = result.nextBefore;
      if (!before) break;
    }

    assert.deepEqual(walked, everything);
    assert.equal(new Set(walked).size, walked.length);
  });
});

describe('threads and counts', () => {
  it('getThread returns the messages oldest first', async () => {
    const backend = await signedInBackend();
    const messages = await backend.getThread('th-05');
    assert.deepEqual(
      messages.map((m) => m.id),
      [
        'msg-05a',
        'msg-05b',
        'msg-05c',
        'msg-05d',
        'msg-05e',
        'msg-05f',
        'msg-05g',
        'msg-05h',
      ]
    );
  });

  it('getThread rejects an unknown thread with not-found', async () => {
    const backend = await signedInBackend();
    await assert.rejects(backend.getThread('th-does-not-exist'), {
      message: 'not-found',
    });
  });

  it('counts drop after marking a message read', async () => {
    const backend = await signedInBackend();
    const before = await backend.counts();
    assert.ok((before.inbox ?? 0) > 0);

    // msg-01 is unread, starred and in the inbox.
    await backend.updateMessages(['msg-01'], { isRead: true });

    const after = await backend.counts();
    assert.equal(after.inbox, (before.inbox ?? 0) - 1);
    assert.equal(after.starred, (before.starred ?? 0) - 1);
  });

  it('a thread with an inbound message in inbox and our reply in sent shows messageCount 2 in both', async () => {
    const backend = await signedInBackend();
    const info = (await backend.listMailboxes()).find((mb) => mb.id === INFO);
    assert.ok(info);

    // Sending to our own address yields an inbound copy in the info inbox
    // and the outbound message in sent, both in one thread.
    const result = await backend.send(
      makeDraft({ to: [info.address], subject: 'Konversation Zählung' })
    );
    assert.equal(result.ok, true);

    const inboxThread = (await listAll(backend, 'inbox', INFO)).find(
      (t) => t.subject === 'Konversation Zählung'
    );
    const sentThread = (await listAll(backend, 'sent', INFO)).find(
      (t) => t.subject === 'Konversation Zählung'
    );
    assert.ok(inboxThread, 'thread missing from inbox');
    assert.ok(sentThread, 'thread missing from sent');
    assert.equal(inboxThread.id, sentThread.id);
    assert.equal(inboxThread.messageCount, 2);
    assert.equal(sentThread.messageCount, 2);
  });
});
