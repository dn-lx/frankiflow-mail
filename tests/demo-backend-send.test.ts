import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoBackend } from '../src/lib/backend/demo/index.ts';
import { createMemoryStorage } from './helpers/memory-storage.ts';
import { ADMIN_EMAIL, ADMIN_PASSWORD, INFO, TEAM, signedInBackend, listAll, makeDraft } from "./demo-backend-helpers.ts";

describe('ai', () => {
  it('aiGenerate builds greeting, 1–3 paragraphs and sign-off', async () => {
    const backend = await signedInBackend();
    const short = await backend.aiGenerate({
      prompt: '  ask the customer for a key handover date ',
      tone: 'neutral',
      length: 'short',
      language: 'en',
    });
    assert.equal(short.subject, 'Ask the customer for a key handover date');
    const shortParts = short.text.split('\n\n');
    assert.equal(shortParts.length, 3);
    assert.equal(shortParts[0], 'Hello,');
    assert.ok(shortParts[1].includes('ask the customer for a key handover date'));
    assert.equal(shortParts[2], 'Kind regards');

    const long = await backend.aiGenerate({
      prompt: 'x'.repeat(100),
      tone: 'formal',
      length: 'long',
      language: 'de',
    });
    assert.equal(long.subject.length, 60);
    const longParts = long.text.split('\n\n');
    assert.equal(longParts.length, 5);
    assert.equal(longParts[0], 'Sehr geehrte Damen und Herren,');
    assert.equal(longParts[4], 'Mit freundlichen Grüßen');

    const medium = await backend.aiGenerate({
      prompt: 'confirm',
      tone: 'friendly',
      length: 'medium',
      language: 'fr',
    });
    assert.equal(medium.text.split('\n\n').length, 4);
  });

  it('aiGenerate replies with a single Re: prefix', async () => {
    const backend = await signedInBackend();
    for (const subject of ['Angebot', 'Re: Angebot', 'RE: AW: Angebot']) {
      const draft = await backend.aiGenerate({
        prompt: 'accept the offer',
        tone: 'concise',
        length: 'short',
        language: 'en',
        reply: { subject, text: 'Hallo' },
      });
      assert.equal(draft.subject, 'Re: Angebot');
    }
  });

  it('aiTranslate prefixes the target and detects German', async () => {
    const backend = await signedInBackend();
    assert.deepEqual(await backend.aiTranslate({ text: 'Schöne Grüße', targetLanguage: 'en' }), {
      text: '[en] Schöne Grüße',
      detectedLanguage: 'de',
    });
    assert.deepEqual(await backend.aiTranslate({ text: 'Hello', targetLanguage: 'fr' }), {
      text: '[fr] Hello',
      detectedLanguage: 'en',
    });
  });

  it('empty or too long input rejects with ai:invalid', async () => {
    const backend = await signedInBackend();
    const base = { tone: 'neutral', length: 'short', language: 'en' } as const;
    await assert.rejects(backend.aiGenerate({ ...base, prompt: '   ' }), { message: 'ai:invalid' });
    await assert.rejects(backend.aiGenerate({ ...base, prompt: 'x'.repeat(2001) }), {
      message: 'ai:invalid',
    });
    await assert.rejects(backend.aiTranslate({ text: '', targetLanguage: 'en' }), {
      message: 'ai:invalid',
    });
    await assert.rejects(backend.aiTranslate({ text: 'x'.repeat(20001), targetLanguage: 'en' }), {
      message: 'ai:invalid',
    });
  });

  it('an aborted signal rejects with an AbortError', async () => {
    const backend = await signedInBackend();
    const c = new AbortController();
    c.abort();
    const isAbort = (e: unknown) => (e as { name?: string }).name === 'AbortError';
    await assert.rejects(
      backend.aiGenerate({ prompt: 'Hallo', tone: 'neutral', length: 'short', language: 'en' }, c.signal),
      isAbort,
    );
    await assert.rejects(backend.aiTranslate({ text: 'Hallo', targetLanguage: 'en' }, c.signal), isAbort);
    // An unaborted signal changes nothing.
    const ok = await backend.aiTranslate({ text: 'Hello', targetLanguage: 'fr' }, new AbortController().signal);
    assert.equal(ok.text, '[fr] Hello');
  });
});

describe('demo users', () => {
  const TEAM_USER = {
    email: 'team-only@example.com',
    name: 'Team Only',
    role: 'member' as const,
    mailboxAddresses: ['team@frankiflow.de'],
    password: 'teampass123',
  };

  it('a team-only user sees only the team mailbox and cannot see info threads', async () => {
    const backend = await signedInBackend();
    await backend.createDemoUser(TEAM_USER);

    const result = await backend.signIn(TEAM_USER.email, TEAM_USER.password);
    assert.equal(result.ok, true);
    const session = await backend.getSession();
    assert.equal(session?.email, TEAM_USER.email);

    const mailboxes = await backend.listMailboxes();
    assert.deepEqual(mailboxes.map((m) => m.id), [TEAM]);

    const inbox = await listAll(backend, 'inbox');
    assert.ok(inbox.some((t) => t.id === 'th-06'));
    for (const t of inbox) {
      assert.deepEqual(t.mailboxIds, [TEAM], `${t.id} leaks a non-team mailbox`);
    }

    const infoOnly = await listAll(backend, 'all', INFO);
    assert.equal(infoOnly.length, 0);
    await assert.rejects(backend.getThread('th-01'), { message: 'not-found' });
  });

  it('a team-only user cannot update a message of the info mailbox', async () => {
    const backend = await signedInBackend();
    await backend.createDemoUser(TEAM_USER);
    await backend.signIn(TEAM_USER.email, TEAM_USER.password);

    await assert.rejects(backend.updateMessages(['msg-01'], { isRead: true }), {
      message: 'not-found',
    });
    // The team mailbox is still updatable.
    await backend.updateMessages(['msg-06'], { isRead: true });
  });

  it('a duplicate email rejects with demo:user-exists', async () => {
    const backend = await signedInBackend();
    await assert.rejects(
      backend.createDemoUser({
        ...TEAM_USER,
        email: ADMIN_EMAIL,
      }),
      { message: 'demo:user-exists' }
    );
  });

  it('listDemoUsers returns no password fields', async () => {
    const backend = await signedInBackend();
    await backend.createDemoUser(TEAM_USER);
    const users = await backend.listDemoUsers();
    assert.equal(users.length, 2);
    for (const u of users) {
      assert.deepEqual(Object.keys(u).sort(), ['email', 'mailboxAddresses', 'name', 'role']);
    }
    assert.equal(JSON.stringify(users).includes('assword'), false);
  });

  it('resetDemo restores the seed and removes created users and sent mail', async () => {
    const storage = createMemoryStorage();
    const backend = createDemoBackend(storage);
    await backend.signIn(ADMIN_EMAIL, ADMIN_PASSWORD);
    const inboxBefore = (await backend.counts()).inbox;
    const threadsBefore = (await listAll(backend, 'all')).length;

    await backend.createDemoUser(TEAM_USER);
    await backend.updateMessages(['msg-01'], { isRead: true });
    await backend.send(makeDraft({ subject: 'Wird zurückgesetzt' }));

    await backend.resetDemo();
    await backend.signIn(ADMIN_EMAIL, ADMIN_PASSWORD);

    const users = await backend.listDemoUsers();
    assert.deepEqual(users.map((u) => u.email), [ADMIN_EMAIL]);
    assert.equal((await backend.counts()).inbox, inboxBefore);
    assert.equal((await listAll(backend, 'all')).length, threadsBefore);
    assert.equal(
      (await listAll(backend, 'sent', INFO)).some((t) => t.subject === 'Wird zurückgesetzt'),
      false
    );
  });
});
