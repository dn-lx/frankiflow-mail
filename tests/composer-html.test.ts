// Composer logic: address parsing and reply rules, HTML cleaning (jsdom + DOMPurify),
// and the initial window content built by buildSnapshot. Runs in Node without a browser.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { namesFromMessage, parseAddressList, preferTypedAddress } from '../src/lib/mail/addresses.ts';
import { createHtmlKit, escapeHtml, normalizeLink, textToHtml } from '../src/components/composer/html-core.ts';
import { toRecipients } from '../src/components/composer/recipients.ts';
import { MAX_FILE_BYTES, MAX_FILES, MAX_INLINE_TOTAL_BYTES, MAX_TOTAL_BYTES, base64Bytes, checkAttachmentLimits, inlineImageStats } from '../src/components/composer/limits.ts';
import { kit, addresses } from "./composer-helpers.ts";

/* ------------------------------------------------------------------ */
/* HTML cleaning (jsdom + DOMPurify)                                   */
/* ------------------------------------------------------------------ */

describe('cleanHtml and friends', () => {
  it('removes <script> elements and their content', () => {
    const out = kit.cleanComposeHtml('<p>Hi</p><script>alert(1)</script>');
    assert.ok(!/<script/i.test(out));
    assert.ok(!out.includes('alert'));
    assert.ok(out.includes('<p style="margin: 0">Hi</p>'));
  });

  it('sends paragraphs without margin so blank lines keep the composer spacing', () => {
    const out = kit.cleanComposeHtml('<p>a</p><p><br></p><p style="color: red">b</p><blockquote data-ff-quote=""><p>q</p></blockquote>');
    assert.ok(out.includes('<p style="margin: 0">a</p><p style="margin: 0"><br></p>'));
    assert.ok(out.includes('<p style="color: red; margin: 0">b</p>'));
  });

  it('puts a logo above the text beside it, not inline with it', () => {
    const out = kit.cleanComposeHtml('<p><img width="96" height="96" src="https://x.example/l.png"><strong>Name</strong></p><p><img width="16" src="https://x.example/i.png"> Tel</p>');
    assert.ok(/<img[^>]*width="96"[^>]*style="display: block"/.test(out) || /<img[^>]*style="display: block"[^>]*width="96"/.test(out));
    assert.ok(!/width="16"[^>]*display: block|display: block[^>]*width="16"/.test(out));
  });

  it('removes onerror handlers from images', () => {
    const out = kit.cleanHtml('<img src="data:image/png;base64,iVBORw0KGgo=" onerror="alert(1)">');
    assert.ok(!/onerror/i.test(out));
    assert.ok(out.includes('<img'));
  });

  it('removes javascript: links but keeps the text', () => {
    const out = kit.cleanComposeHtml('<a href="javascript:alert(1)">klick</a>');
    assert.ok(!/javascript/i.test(out));
    assert.ok(out.includes('klick'));
  });

  it('keeps safe http(s) and mailto links, and drops event handlers', () => {
    const out = kit.cleanComposeHtml('<a href="https://frankiflow.de" onclick="x()">Web</a> <a href="mailto:a@b.de">Mail</a>');
    assert.ok(out.includes('href="https://frankiflow.de"'));
    assert.ok(out.includes('href="mailto:a@b.de"'));
    assert.ok(!/onclick/i.test(out));
  });

  it('keeps basic formatting', () => {
    const out = kit.cleanComposeHtml('<p><b>Fett</b> <i>kursiv</i> <u>unter</u></p><ul><li>eins</li></ul>');
    assert.ok(out.includes('<b>Fett</b>'));
    assert.ok(out.includes('<i>kursiv</i>'));
    assert.ok(out.includes('<u>unter</u>'));
    assert.ok(out.includes('<ul><li>eins</li></ul>'));
  });

  it('strips styles and classes', () => {
    assert.equal(kit.cleanPastedHtml('<p class="x" style="color:red">t</p>'), '<p>t</p>');
  });

  it('drops remote images unless they are allowed', () => {
    assert.ok(!kit.cleanHtml('<img src="https://e.com/a.png">').includes('<img'));
    assert.ok(kit.cleanHtml('<img src="https://e.com/a.png">', { allowRemoteImages: true }).includes('https://e.com/a.png'));
  });

  it('keeps the composer markers only for composed content', () => {
    const html = '<div data-ff-signature="">S</div>';
    assert.ok(kit.cleanComposeHtml(html).includes('data-ff-signature'));
    assert.ok(!kit.cleanPastedHtml(html).includes('data-ff-signature'));
  });

  it('returns empty results without a DOM (server render)', () => {
    const none = createHtmlKit(null);
    assert.equal(none.cleanHtml('<p>x</p>'), '');
    assert.equal(none.htmlToText('<p>x</p>'), '');
  });
});

describe('htmlToText', () => {
  it('turns paragraphs and bullet lists into lines', () => {
    assert.equal(kit.htmlToText('<p>Hallo</p><ul><li>eins</li><li>zwei</li></ul>'), 'Hallo\n- eins\n- zwei');
  });

  it('numbers ordered lists', () => {
    assert.equal(kit.htmlToText('<ol><li>a</li><li>b</li></ol>'), '1. a\n2. b');
  });

  it('turns line breaks into newlines', () => {
    assert.equal(kit.htmlToText('a<br>b'), 'a\nb');
  });

  it('appends link targets that differ from the link text', () => {
    assert.equal(
      kit.htmlToText('<p>Siehe <a href="https://frankiflow.de/angebot">Angebot</a></p>'),
      'Siehe Angebot (https://frankiflow.de/angebot)',
    );
  });

  it('quotes blockquotes', () => {
    assert.equal(kit.htmlToText('<blockquote><p>x</p></blockquote>'), '> x');
  });
});

describe('ownText', () => {
  it('leaves out the quoted original and the signature', () => {
    const html = '<p>Mein Text</p><blockquote data-ff-quote="">Alt</blockquote><div data-ff-signature="">Sig</div>';
    assert.equal(kit.ownText(html), 'Mein Text');
  });
});

describe('normalizeLink', () => {
  it('adds https to bare domains', () => {
    assert.equal(normalizeLink('frankiflow.de'), 'https://frankiflow.de');
    assert.equal(normalizeLink('  https://x.de/a  '), 'https://x.de/a');
  });

  it('turns an email address into a mailto link', () => {
    assert.equal(normalizeLink('a@b.de'), 'mailto:a@b.de');
    assert.equal(normalizeLink('mailto:a@b.de'), 'mailto:a@b.de');
  });

  it('rejects empty input, spaces and dangerous schemes', () => {
    assert.equal(normalizeLink(''), null);
    assert.equal(normalizeLink('   '), null);
    assert.equal(normalizeLink('hallo welt'), null);
    assert.equal(normalizeLink('javascript:alert(1)'), null);
  });
});

describe('escapeHtml and textToHtml', () => {
  it('escapes markup characters', () => {
    assert.equal(escapeHtml('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
  });

  it('makes paragraphs and line breaks from plain text', () => {
    assert.equal(textToHtml('a\nb\n\nc'), '<p>a<br>b</p><p>c</p>');
    assert.equal(textToHtml('  '), '');
  });
});

/* ------------------------------------------------------------------ */
/* Recipients                                                          */
/* ------------------------------------------------------------------ */

describe('toRecipients', () => {
  it('drops empty and case-insensitive duplicate addresses', () => {
    const list = toRecipients(parseAddressList('A@x.de, a@x.de, , b@x.de'));
    assert.deepEqual(addresses(list), ['A@x.de', 'b@x.de']);
    assert.notEqual(list[0].id, list[1].id);
  });
});

describe('recipient entry helpers', () => {
  it('prefers the typed text over a suggestion when it contains "@"', () => {
    assert.equal(preferTypedAddress('foo@'), true);
    assert.equal(preferTypedAddress('katrin.weber@example.de'), true);
    assert.equal(preferTypedAddress('  kat  '), false);
    assert.equal(preferTypedAddress(''), false);
  });

  it('uses the suggestion after the user moved through the list with the arrow keys', () => {
    assert.equal(preferTypedAddress('foo@', true), false);
  });

  it('collects display names from From, To and Cc', () => {
    const names = namesFromMessage({
      from: { address: 'Katrin.Weber@example.de', name: 'Katrin Weber' },
      to: ['"Doe, John" <john@x.de>', 'plain@x.de'],
      cc: ['Anna <anna@x.de>'],
    });
    assert.equal(names.get('katrin.weber@example.de'), 'Katrin Weber');
    assert.equal(names.get('john@x.de'), 'Doe, John');
    assert.equal(names.get('anna@x.de'), 'Anna');
    assert.equal(names.has('plain@x.de'), false);
  });
});

/* ------------------------------------------------------------------ */
/* Attachment limits (files plus inline images)                        */
/* ------------------------------------------------------------------ */

describe('attachment limits', () => {
  const file = (filename: string, size: number) => ({ filename, size });

  it('decodes base64 sizes', () => {
    assert.equal(base64Bytes('QUJD'), 3);
    assert.equal(base64Bytes('QUI='), 2);
    assert.equal(base64Bytes('QQ=='), 1);
    assert.equal(base64Bytes(''), 0);
  });

  it('counts inline data images and their decoded bytes', () => {
    const html = '<p>a</p><img src="data:image/png;base64,QUJD" alt=""><img alt="" src="data:image/jpeg;base64,QUI="><img src="https://x.de/a.png">';
    assert.deepEqual(inlineImageStats(html), { count: 2, bytes: 5, largest: 3 });
    assert.deepEqual(inlineImageStats('<p>none</p>'), { count: 0, bytes: 0, largest: 0 });
  });

  it('accepts a set within the limits', () => {
    assert.equal(checkAttachmentLimits([file('a.pdf', 1000)], { count: 1, bytes: 500 }), null);
  });

  it('names the file that is too big (also files carried over from a draft or forward)', () => {
    assert.deepEqual(checkAttachmentLimits([file('ok.pdf', 10), file('big.zip', MAX_FILE_BYTES + 1)]), {
      kind: 'file',
      name: 'big.zip',
    });
  });

  it('counts inline images toward the file count', () => {
    const files = Array.from({ length: MAX_FILES }, (_, i) => file(`f${i}`, 10));
    assert.equal(checkAttachmentLimits(files), null);
    assert.deepEqual(checkAttachmentLimits(files, { count: 1, bytes: 10 }), { kind: 'count', count: MAX_FILES + 1 });
  });

  it('counts inline image bytes toward the total', () => {
    const files = [file('a', MAX_FILE_BYTES), file('b', 2 * 1024 * 1024)];
    const inline = { count: 1, bytes: MAX_INLINE_TOTAL_BYTES };
    assert.equal(checkAttachmentLimits(files, inline), null);
    assert.deepEqual(checkAttachmentLimits([files[0], file('b', 2 * 1024 * 1024 + 1)], inline), {
      kind: 'total',
      bytes: MAX_TOTAL_BYTES + 1,
    });
  });
});
