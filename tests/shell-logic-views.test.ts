import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { displayNameOf, otherParticipants, outboundRecipients, showsRecipients } from '../src/lib/mail/threads.ts';
import { buildSearchQuery, isFolder, parseView, viewHref } from '../src/components/shell/view.ts';
import { matchesListFilter } from '../src/components/shell/view.ts';
import { makeMessage } from "./shell-logic-helpers.ts";

describe('recipients for Sent / Drafts rows', () => {
  const own = [
    { address: 'team@frankiflow.de', displayName: 'FrankiFlow Team' },
    { address: 'info@frankiflow.de', displayName: 'FrankiFlow' },
  ];

  it('showsRecipients only for sent, drafts and scheduled', () => {
    assert.equal(showsRecipients('sent'), true);
    assert.equal(showsRecipients('drafts'), true);
    assert.equal(showsRecipients('scheduled'), true);
    assert.equal(showsRecipients('inbox'), false);
  });

  it('displayNameOf reads "Name <addr>" and bare addresses', () => {
    assert.equal(displayNameOf('Katrin Weber <k.weber@example.de>'), 'Katrin Weber');
    assert.equal(displayNameOf('"Weber, Katrin" <k.weber@example.de>'), 'Weber, Katrin');
    assert.equal(displayNameOf('<k.weber@example.de>'), 'k.weber@example.de');
    assert.equal(displayNameOf('lukas@example.de'), 'lukas@example.de');
  });

  it('otherParticipants drops own mailboxes by address or display name (case-insensitive)', () => {
    assert.deepEqual(otherParticipants(['FrankiFlow Team', 'Katrin Weber'], own), ['Katrin Weber']);
    assert.deepEqual(otherParticipants(['TEAM@frankiflow.de', 'lukas@example.de'], own), ['lukas@example.de']);
    assert.deepEqual(otherParticipants(['FrankiFlow <info@frankiflow.de>'], own), []);
    assert.deepEqual(otherParticipants(['Anna', 'anna'], []), ['Anna']);
  });

  it('outboundRecipients takes To and Cc of the latest outbound or draft message', () => {
    const msgs = [
      makeMessage('m1', 'sent', { to: ['Old Person <old@example.de>'] }),
      makeMessage('m2', 'inbox', { to: ['team@frankiflow.de'] }),
      makeMessage('m3', 'sent', { to: ['Katrin Weber <k@example.de>'], cc: ['Lukas Schmidt <l@example.de>', 'k@example.de'] }),
    ];
    assert.deepEqual(outboundRecipients(msgs), ['Katrin Weber', 'Lukas Schmidt', 'k@example.de']);
    assert.deepEqual(outboundRecipients([makeMessage('d', 'drafts', { to: [] })]), []);
    assert.deepEqual(outboundRecipients([makeMessage('i', 'inbox')]), []);
  });
});

describe('parseView and viewHref URL round-trip', () => {
  it('round-trips folder, mailbox, label, thread, and search query with spaces and umlauts', () => {
    const base = new URLSearchParams('demo=1');
    const initial = parseView(base);
    assert.deepEqual(initial, {
      mailbox: 'all',
      folder: 'inbox',
      labelId: undefined,
      search: undefined,
      filter: undefined,
      threadId: undefined,
    });

    const query = 'from:"Müller & Söhne" Betreff:Büroreinigung Größenübersicht äöüß';
    const href = viewHref(base, initial, {
      mailbox: 'mb-info',
      folder: 'sent',
      search: query,
      filter: 'unread',
      threadId: 'th-07',
    });
    assert.ok(href.startsWith('/mail/?'));

    const sp = new URLSearchParams(href.slice('/mail/?'.length));
    assert.equal(sp.get('demo'), '1');
    assert.equal(sp.get('r'), 'unread');
    const parsed = parseView(sp);
    assert.deepEqual(parsed, {
      mailbox: 'mb-info',
      folder: 'sent',
      labelId: undefined,
      search: query,
      filter: 'unread',
      threadId: 'th-07',
    });

    // Changing folder/mailbox/label keeps the filter.
    const nextFolderHref = viewHref(sp, parsed, { folder: 'archive', labelId: null, search: null, threadId: null });
    assert.equal(parseView(new URLSearchParams(nextFolderHref.slice('/mail/?'.length))).filter, 'unread');

    // Resetting back to default inbox + clearing filter clears mail params while preserving demo=1
    const backHref = viewHref(sp, parsed, {
      mailbox: 'all',
      folder: 'inbox',
      search: null,
      filter: null,
      threadId: null,
    });
    assert.equal(backHref, '/mail/?demo=1');
  });

  it('ignores invalid r values and buildSearchQuery appends filter operators', () => {
    assert.equal(parseView(new URLSearchParams('r=bogus')).filter, undefined);
    assert.equal(parseView(new URLSearchParams('r=unstarred')).filter, 'unstarred');

    assert.equal(buildSearchQuery(undefined, undefined), undefined);
    assert.equal(buildSearchQuery('Rechnung', undefined), 'Rechnung');
    assert.equal(buildSearchQuery(undefined, 'unread'), 'is:unread');
    assert.equal(buildSearchQuery(undefined, 'read'), 'is:read');
    assert.equal(buildSearchQuery(undefined, 'starred'), 'is:starred');
    assert.equal(buildSearchQuery(undefined, 'unstarred'), 'is:unstarred');
    assert.equal(buildSearchQuery('from:anna', 'unstarred'), 'from:anna is:unstarred');
  });

  it('defaults folder to all when a label is set without an explicit folder', () => {
    const sp = new URLSearchParams('l=lbl-angebote');
    const view = parseView(sp);
    assert.equal(view.folder, 'all');
    assert.equal(view.labelId, 'lbl-angebote');
    assert.equal(isFolder('snoozed'), true);
    assert.equal(isFolder('unknown'), false);
  });
});

describe('matchesListFilter (conversation level)', () => {
  const t = (unreadCount: number, isStarred: boolean) => ({ unreadCount, isStarred });
  it('unread / read follow the conversation unread count', () => {
    assert.equal(matchesListFilter(t(1, false), 'unread'), true);
    assert.equal(matchesListFilter(t(0, false), 'unread'), false);
    assert.equal(matchesListFilter(t(0, false), 'read'), true);
    assert.equal(matchesListFilter(t(2, false), 'read'), false);
  });
  it('a conversation with any starred message is not "unstarred"', () => {
    assert.equal(matchesListFilter(t(0, true), 'unstarred'), false);
    assert.equal(matchesListFilter(t(0, true), 'starred'), true);
    assert.equal(matchesListFilter(t(0, false), 'unstarred'), true);
  });
  it('no filter keeps everything', () => {
    assert.equal(matchesListFilter(t(3, true), undefined), true);
  });
});
