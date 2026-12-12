// Composer logic: address parsing and reply rules, HTML cleaning (jsdom + DOMPurify),
// and the initial window content built by buildSnapshot. Runs in Node without a browser.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ReplyMode } from '../src/lib/mail/addresses.ts';
import { emailProblem, formatAddress, parseAddressList, replyAllRecipients, replyRecipients, replySubject, stripSubjectPrefixes } from '../src/lib/mail/addresses.ts';
import { makeMessage, addresses } from "./composer-helpers.ts";

/* ------------------------------------------------------------------ */
/* Address parsing                                                     */
/* ------------------------------------------------------------------ */

describe('parseAddressList', () => {
  it('reads Name <address> into name and address', () => {
    const [p] = parseAddressList('Anna Muster <anna@x.de>');
    assert.equal(p.name, 'Anna Muster');
    assert.equal(p.address, 'anna@x.de');
    assert.equal(p.raw, 'Anna Muster <anna@x.de>');
  });

  it('keeps commas inside quoted names', () => {
    const list = parseAddressList('"Doe, John" <j@d.de>, bob@y.com');
    assert.equal(list.length, 2);
    assert.equal(list[0].name, 'Doe, John');
    assert.equal(list[0].address, 'j@d.de');
    assert.equal(list[1].name, '');
    assert.equal(list[1].address, 'bob@y.com');
  });

  it('splits on semicolons, commas and newlines (LF and CRLF)', () => {
    const list = parseAddressList('a@x.de; b@y.de\nc@z.de\r\nd@w.de,e@v.de');
    assert.deepEqual(addresses(list), ['a@x.de', 'b@y.de', 'c@z.de', 'd@w.de', 'e@v.de']);
  });

  it('does not split on separators inside angle brackets', () => {
    const list = parseAddressList('"Team; Info" <info@x.de>');
    assert.equal(list.length, 1);
    assert.equal(list[0].name, 'Team; Info');
    assert.equal(list[0].address, 'info@x.de');
  });

  it('keeps invalid entries so the UI can flag them', () => {
    const list = parseAddressList('kein-at, ok@x.de');
    assert.deepEqual(addresses(list), ['kein-at', 'ok@x.de']);
    assert.equal(emailProblem(list[0].address), 'missing-at');
    assert.equal(emailProblem(list[1].address), null);
  });

  it('splits whitespace-separated bare addresses', () => {
    assert.deepEqual(addresses(parseAddressList('a@x.de b@y.de')), ['a@x.de', 'b@y.de']);
  });

  it('strips mailto: and drops empty tokens', () => {
    assert.deepEqual(addresses(parseAddressList(' ,, mailto:a@x.de ;')), ['a@x.de']);
    assert.deepEqual(parseAddressList(' , ;'), []);
    assert.deepEqual(parseAddressList(''), []);
  });
});

describe('emailProblem', () => {
  it('accepts ordinary addresses', () => {
    assert.equal(emailProblem('anna.muster+tag@frankiflow.de'), null);
  });

  it('explains each kind of problem', () => {
    assert.equal(emailProblem(''), 'empty');
    assert.equal(emailProblem('a b@x.de'), 'spaces');
    assert.equal(emailProblem('ab.de'), 'missing-at');
    assert.equal(emailProblem('@x.de'), 'missing-local');
    assert.equal(emailProblem('a@'), 'missing-domain');
    assert.equal(emailProblem('a@localhost'), 'missing-domain');
    assert.equal(emailProblem('a@x.d'), 'invalid');
    assert.equal(emailProblem('müller@x.de'), 'invalid');
    assert.equal(emailProblem('a..b@x.de'), 'invalid');
  });
});

describe('formatAddress', () => {
  it('quotes names that contain commas', () => {
    assert.equal(formatAddress({ name: 'Doe, John', address: 'j@d.de' }), '"Doe, John" <j@d.de>');
  });

  it('shows just the address when there is no distinct name', () => {
    assert.equal(formatAddress({ name: 'a@x.de', address: 'A@x.de' }), 'A@x.de');
    assert.equal(formatAddress({ address: 'a@x.de' }), 'a@x.de');
  });
});

/* ------------------------------------------------------------------ */
/* Reply recipients and subjects                                       */
/* ------------------------------------------------------------------ */

describe('replyAllRecipients', () => {
  const own = ['info@frankiflow.de', 'Team@FrankiFlow.de'];

  it('excludes own addresses case-insensitively', () => {
    const msg = makeMessage({
      from: { address: 'Kunde@Example.de', name: '' },
      to: ['INFO@frankiflow.de', 'b@x.de'],
      cc: ['team@frankiflow.de', 'anna@x.de'],
    });
    const { to, cc } = replyAllRecipients(msg, own);
    assert.deepEqual(to, ['Kunde@Example.de', 'b@x.de']);
    assert.deepEqual(cc, ['anna@x.de']);
  });

  it('deduplicates across To and Cc (an address appears only once overall)', () => {
    const msg = makeMessage({
      to: ['b@x.de', 'B@x.de'],
      cc: ['b@x.de', 'c@x.de', 'C@X.DE'],
    });
    const { to, cc } = replyAllRecipients(msg, own);
    assert.deepEqual(to, ['kunde@example.de', 'b@x.de']);
    assert.deepEqual(cc, ['c@x.de']);
  });

  it('does not reply to itself when the message is one of our own sent mails', () => {
    const msg = makeMessage({ from: { address: 'INFO@frankiflow.de', name: '' }, to: ['kunde@example.de'], cc: [] });
    assert.deepEqual(replyAllRecipients(msg, own).to, ['kunde@example.de']);
  });
});

describe('replyRecipients', () => {
  it('replies to Reply-To when it is set', () => {
    const msg = makeMessage({ replyTo: 'support@example.de' });
    assert.deepEqual(replyRecipients(msg, ['info@frankiflow.de']), ['support@example.de']);
  });

  it('replies to the original recipients for our own sent mail', () => {
    const msg = makeMessage({ from: { address: 'info@frankiflow.de', name: '' }, to: ['kunde@example.de'] });
    assert.deepEqual(replyRecipients(msg, ['info@frankiflow.de']), ['kunde@example.de']);
  });
});

describe('replySubject', () => {
  const cases: [string, ReplyMode, 'de' | 'en', string][] = [
    ['Angebot', 'reply', 'de', 'AW: Angebot'],
    ['Angebot', 'reply', 'en', 'Re: Angebot'],
    ['AW: AW: Angebot', 'replyAll', 'de', 'AW: Angebot'],
    ['Re: Re[2]: Hello', 'reply', 'en', 'Re: Hello'],
    ['Antw: Angebot', 'replyAll', 'de', 'AW: Angebot'],
    ['Fwd: Angebot', 'forward', 'de', 'WG: Angebot'],
    ['WG: Angebot', 'forward', 'en', 'Fwd: Angebot'],
    ['Fwd: Re: Angebot', 'forward', 'en', 'Fwd: Angebot'],
    ['', 'reply', 'de', 'AW:'],
  ];

  for (const [subject, mode, lang, expected] of cases) {
    it(`${JSON.stringify(subject)} (${mode}, ${lang}) -> ${JSON.stringify(expected)}`, () => {
      assert.equal(replySubject(subject, mode, lang), expected);
    });
  }

  it('does not treat "Re?" in a question as a prefix', () => {
    assert.equal(replySubject('Re? Are you coming?', 'reply', 'en'), 'Re: Re? Are you coming?');
    assert.equal(stripSubjectPrefixes('Re? Are you coming?'), 'Re? Are you coming?');
  });

  it('strips stacked prefixes', () => {
    assert.equal(stripSubjectPrefixes('WG: AW: Re: Thema'), 'Thema');
  });
});
