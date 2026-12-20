// Composer logic: address parsing and reply rules, HTML cleaning (jsdom + DOMPurify),
// and the initial window content built by buildSnapshot. Runs in Node without a browser.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildSnapshot } from '../src/components/composer/snapshot.ts';
import type { ComposeInit, ComposerSnapshot } from '../src/components/composer/types.ts';
import {
  INLINE_IMAGE_LIMIT,
  MAX_EMAIL_BASE64_CHARS,
  MAX_FILE_BYTES,
  MAX_FILES,
  MAX_INLINE_TOTAL_BYTES,
  MAX_TOTAL_BYTES,
  base64Chars,
  checkAttachmentLimits,
  checkBatchLimits,
  inlineImageStats,
  linkedFileIndexes,
} from '../src/components/composer/limits.ts';
import { t, deps, readOnly, mailboxes, signatures, makeMessage, must, addresses } from "./composer-helpers.ts";

const MIB = 1024 * 1024;

describe('limit values', () => {
  it('uses 50 MiB per file, 60 MiB together, 14 files and the old inline image size', () => {
    assert.equal(MAX_FILE_BYTES, 50 * MIB);
    assert.equal(MAX_TOTAL_BYTES, 60 * MIB);
    assert.equal(MAX_FILES, 14);
    assert.equal(INLINE_IMAGE_LIMIT, 1.5 * MIB);
    assert.ok(MAX_INLINE_TOTAL_BYTES <= MAX_TOTAL_BYTES);
  });
});

describe('boundaries of the attachment limits', () => {
  const file = (filename: string, size: number) => ({ filename, size });

  it('accepts a file of exactly 50 MiB and rejects one byte more', () => {
    assert.equal(checkAttachmentLimits([file('a', MAX_FILE_BYTES)]), null);
    assert.deepEqual(checkAttachmentLimits([file('a', MAX_FILE_BYTES + 1)]), { kind: 'file', name: 'a' });
  });

  it('accepts exactly 60 MiB together and rejects one byte more', () => {
    const files = [file('a', MAX_FILE_BYTES), file('b', MAX_TOTAL_BYTES - MAX_FILE_BYTES)];
    assert.equal(checkAttachmentLimits(files), null);
    assert.deepEqual(checkAttachmentLimits([files[0], file('b', MAX_TOTAL_BYTES - MAX_FILE_BYTES + 1)]), {
      kind: 'total',
      bytes: MAX_TOTAL_BYTES + 1,
    });
  });

  it('accepts exactly 14 files including images in the text and rejects 15', () => {
    const files = Array.from({ length: MAX_FILES - 2 }, (_, i) => file(`f${i}`, 1));
    assert.equal(checkAttachmentLimits(files, { count: 2, bytes: 2 }), null);
    assert.deepEqual(checkAttachmentLimits(files, { count: 3, bytes: 3 }), { kind: 'count', count: MAX_FILES + 1 });
  });

  it('accepts images in the text up to the inline total and rejects one byte more', () => {
    assert.equal(checkAttachmentLimits([], { count: 6, bytes: MAX_INLINE_TOTAL_BYTES, largest: INLINE_IMAGE_LIMIT }), null);
    assert.deepEqual(checkAttachmentLimits([], { count: 6, bytes: MAX_INLINE_TOTAL_BYTES + 1, largest: INLINE_IMAGE_LIMIT }), {
      kind: 'inlineTotal',
      bytes: MAX_INLINE_TOTAL_BYTES + 1,
    });
  });

  it('checks the inline total of a paste batch including images still being read', () => {
    const none = { count: 0, bytes: 0, largest: 0 };
    const img = (size: number) => ({ filename: 'img.png', size });
    assert.equal(checkBatchLimits([], { count: 1, bytes: MAX_INLINE_TOTAL_BYTES - 1, largest: 1 }, [], [img(1)]), null);
    assert.deepEqual(checkBatchLimits([], { count: 1, bytes: MAX_INLINE_TOTAL_BYTES - 1, largest: 1 }, [], [img(2)]), {
      kind: 'inlineTotal',
      bytes: MAX_INLINE_TOTAL_BYTES + 1,
    });
    // A regular file does not count as an inline image.
    assert.equal(checkBatchLimits([], none, [img(MAX_INLINE_TOTAL_BYTES + 1)], []), null);
  });

  it('checks the 60 MiB total of a batch at the boundary', () => {
    const inline = { count: 1, bytes: MAX_INLINE_TOTAL_BYTES - 1, largest: 1 };
    const existing = [file('a', MAX_FILE_BYTES)];
    const room = MAX_TOTAL_BYTES - MAX_FILE_BYTES - MAX_INLINE_TOTAL_BYTES; // 2 MiB, after the image below
    assert.equal(checkBatchLimits(existing, inline, [file('big', room)], [file('img', 1)]), null);
    assert.deepEqual(checkBatchLimits(existing, inline, [file('big', room + 1)], [file('img', 1)]), {
      kind: 'total',
      bytes: MAX_TOTAL_BYTES + 1,
    });
  });
});

describe('files sent as download links', () => {
  const sizes = (...mib: number[]) => mib.map((m) => ({ size: m * MIB }));

  it('sends nothing as a link while the attachments fit', () => {
    assert.deepEqual(linkedFileIndexes(sizes(20)), []);
    assert.deepEqual(linkedFileIndexes([]), []);
  });

  it('stays at exactly 39,000,000 base64 characters and links one byte more', () => {
    assert.equal(base64Chars(29_250_000), MAX_EMAIL_BASE64_CHARS);
    assert.deepEqual(linkedFileIndexes([{ size: 29_250_000 }]), []);
    assert.deepEqual(linkedFileIndexes([{ size: 29_250_001 }]), [0]);
  });

  it('links the largest first and stops as soon as the rest fits', () => {
    assert.deepEqual(linkedFileIndexes(sizes(10, 40, 25)), [1, 2]);
    assert.deepEqual(linkedFileIndexes(sizes(10, 25, 5)), [1]);
  });

  it('links equal files in their order and keeps the other files normal', () => {
    assert.deepEqual(linkedFileIndexes(sizes(20, 20, 20)), [0, 1]);
  });

  it('counts the images in the text, which are never links themselves', () => {
    assert.deepEqual(linkedFileIndexes([{ size: 29_250_000 }], { bytes: 3 }), [0]);
    assert.deepEqual(linkedFileIndexes([{ size: 29_250_000 - 3 }], { bytes: 3 }), []);
  });

  it('links only the 50 MiB file of a 60 MiB set', () => {
    assert.deepEqual(linkedFileIndexes(sizes(50, 10), { bytes: 0 }), [0]);
  });
});

describe('per-file limit for images in the text', () => {
  it('rejects an inline image larger than the per-file limit', () => {
    assert.deepEqual(checkAttachmentLimits([], { count: 1, bytes: MAX_FILE_BYTES + 1, largest: MAX_FILE_BYTES + 1 }), {
      kind: 'inlineFile',
      bytes: MAX_FILE_BYTES + 1,
    });
    assert.equal(checkAttachmentLimits([], { count: 2, bytes: MAX_INLINE_TOTAL_BYTES, largest: MAX_INLINE_TOTAL_BYTES / 2 + 1 }), null);
  });

  it('measures the decoded size of each data: URL', () => {
    const b64 = 'A'.repeat(Math.ceil(((MAX_FILE_BYTES + 3) * 4) / 3));
    const stats = inlineImageStats(`<img src="data:image/png;base64,${b64}"><img src="data:image/png;base64,QUJD">`);
    assert.ok((stats.largest ?? 0) > MAX_FILE_BYTES);
    assert.equal(checkAttachmentLimits([], stats)?.kind, 'inlineFile');
  });
});

describe('paste batch limits', () => {
  const file = (filename: string, size: number) => ({ filename, size });
  const none = { count: 0, bytes: 0, largest: 0 };

  it('accepts a mixed batch that fits', () => {
    assert.equal(checkBatchLimits([file('a', 10)], none, [file('doc.pdf', 10)], [file('img.png', 10)]), null);
  });

  it('rejects the whole batch when files plus images exceed the count', () => {
    const existing = Array.from({ length: MAX_FILES - 2 }, (_, i) => file(`f${i}`, 1));
    // Two regular files would fit alone, the image makes it one too many.
    assert.deepEqual(checkBatchLimits(existing, none, [file('a', 1), file('b', 1)], [file('img.png', 1)]), {
      kind: 'count',
      count: MAX_FILES + 1,
    });
  });

  it('counts images still being read from an earlier paste', () => {
    const existing = Array.from({ length: MAX_FILES - 1 }, (_, i) => file(`f${i}`, 1));
    assert.equal(checkBatchLimits(existing, none, [], [file('img.png', 1)]), null);
    assert.deepEqual(checkBatchLimits(existing, { count: 1, bytes: 1, largest: 1 }, [], [file('img.png', 1)]), {
      kind: 'count',
      count: MAX_FILES + 1,
    });
  });

  it('checks the total of files, images in the text and the batch', () => {
    const inline = { count: 1, bytes: MAX_INLINE_TOTAL_BYTES - 1, largest: 1 };
    const existing = [file('old', MAX_FILE_BYTES)];
    assert.deepEqual(checkBatchLimits(existing, inline, [file('big', MAX_TOTAL_BYTES - MAX_FILE_BYTES - MAX_INLINE_TOTAL_BYTES + 1)], [file('img', 1)]), {
      kind: 'total',
      bytes: MAX_TOTAL_BYTES + 1,
    });
  });

  it('names a new item over the per-file limit, but not one already attached', () => {
    assert.deepEqual(checkBatchLimits([], none, [file('huge.zip', MAX_FILE_BYTES + 1)], []), { kind: 'file', name: 'huge.zip' });
    assert.equal(checkBatchLimits([file('old.zip', MAX_FILE_BYTES + 1)], none, [], [file('img', 1)]), null);
  });
});

/* ------------------------------------------------------------------ */
/* Window content (buildSnapshot)                                      */
/* ------------------------------------------------------------------ */

describe('buildSnapshot', () => {
  it('returns null when no mailbox can send', () => {
    assert.equal(buildSnapshot({ mode: 'new' }, undefined, [readOnly], [], 'de', t, deps), null);
  });

  it('starts a new message from the primary sendable mailbox with its signature', () => {
    const snap = must(buildSnapshot({ mode: 'new' }, undefined, mailboxes, signatures, 'de', t, deps));
    assert.equal(snap.mailboxId, 'mb-info');
    assert.equal(snap.subject, '');
    assert.equal(snap.dirty, false);
    assert.ok(snap.html.includes('data-ff-signature'));
    assert.ok(snap.html.includes('Gruss Info'));
  });

  it('falls back to the primary mailbox when the requested one cannot send', () => {
    const init: ComposeInit = { mode: 'new', mailboxId: 'mb-x' };
    assert.equal(must(buildSnapshot(init, undefined, mailboxes, [], 'de', t, deps)).mailboxId, 'mb-info');
  });

  it('parses prefilled recipients', () => {
    const init: ComposeInit = { mode: 'new', to: ['Anna <anna@x.de>', 'bob@y.de; anna@x.de'] };
    const snap = must(buildSnapshot(init, undefined, mailboxes, [], 'de', t, deps));
    assert.deepEqual(addresses(snap.to), ['anna@x.de', 'bob@y.de']);
    assert.equal(snap.to[0].name, 'Anna');
  });

  it('replies with German subject, the sender as recipient and the quoted original', () => {
    const msg = makeMessage();
    const snap = must(buildSnapshot({ mode: 'reply', message: msg }, msg, mailboxes, signatures, 'de', t, deps));
    assert.deepEqual(addresses(snap.to), ['kunde@example.de']);
    assert.equal(snap.subject, 'AW: Angebot');
    assert.equal(snap.inReplyToMessageId, 'm-1');
    assert.ok(snap.html.includes('data-ff-quote'));
    assert.ok(snap.html.includes('Hallo'));
    assert.ok(snap.html.includes('D(2026-01-01T10:00:00Z)'), 'quote header uses the injected date formatter');
  });

  it('shows the sender name on reply chips', () => {
    const msg = makeMessage();
    const snap = must(buildSnapshot({ mode: 'reply', message: msg }, msg, mailboxes, signatures, 'de', t, deps));
    assert.equal(snap.to[0].name, 'Kunde GmbH');
  });

  it('starts new mails, replies and forwards with an empty paragraph above the signature', () => {
    const msg = makeMessage();
    for (const mode of ['new', 'reply', 'forward'] as const) {
      const init: ComposeInit = mode === 'new' ? { mode } : { mode, message: msg };
      const snap = must(buildSnapshot(init, mode === 'new' ? undefined : msg, mailboxes, signatures, 'de', t, deps));
      assert.ok(snap.html.startsWith('<p><br></p><div data-ff-signature'), `${mode}: ${snap.html.slice(0, 60)}`);
      const sig = snap.html.indexOf('data-ff-signature');
      const quote = snap.html.indexOf('data-ff-quote');
      if (mode !== 'new') assert.ok(quote > sig, `${mode}: quote below the signature`);
    }
  });

  it('replies to the original recipients when replying to our own sent mail', () => {
    const msg = makeMessage({ from: { address: 'info@frankiflow.de', name: '' }, to: ['kunde@example.de'] });
    const snap = must(buildSnapshot({ mode: 'reply', message: msg }, msg, mailboxes, [], 'de', t, deps));
    assert.deepEqual(addresses(snap.to), ['kunde@example.de']);
  });

  it('reply all excludes our mailboxes and deduplicates', () => {
    const msg = makeMessage({
      to: ['info@frankiflow.de', 'team@frankiflow.de', 'b@x.de'],
      cc: ['B@x.de', 'c@x.de'],
    });
    const snap = must(buildSnapshot({ mode: 'replyAll', message: msg }, msg, mailboxes, [], 'en', t, deps));
    assert.deepEqual(addresses(snap.to), ['kunde@example.de', 'b@x.de']);
    assert.deepEqual(addresses(snap.cc), ['c@x.de']);
    assert.equal(snap.showCc, true);
    assert.equal(snap.subject, 'Re: Angebot');
  });

  it('forwards with WG: subject, no recipients and the original attachments', () => {
    const msg = makeMessage({
      hasAttachments: true,
      attachments: [{ id: 'a1', messageId: 'm-1', filename: 'preis.pdf', contentType: 'application/pdf', size: 1000 }],
    });
    const snap = must(buildSnapshot({ mode: 'forward', message: msg }, msg, mailboxes, [], 'de', t, deps));
    assert.equal(snap.subject, 'WG: Angebot');
    assert.deepEqual(snap.to, []);
    assert.equal(snap.inReplyToMessageId, undefined);
    assert.equal(snap.attachments.length, 1);
    assert.equal(snap.attachments[0].id, 'meta-a1');
    assert.equal(snap.attachments[0].meta?.filename, 'preis.pdf');
  });

  it('restores a saved draft and strips scripts from its body', () => {
    const draft = makeMessage({
      id: 'd-1',
      direction: 'draft',
      folder: 'drafts',
      from: { address: 'info@frankiflow.de', name: '' },
      subject: 'Entwurf',
      to: ['a@x.de'],
      cc: ['c@x.de'],
      htmlBody: '<p>Entwurf <script>x()</script>Text</p>',
    });
    const snap: ComposerSnapshot = must(
      buildSnapshot({ mode: 'draft', draftId: 'd-1', message: draft }, draft, mailboxes, [], 'de', t, deps),
    );
    assert.equal(snap.draftId, 'd-1');
    assert.equal(snap.subject, 'Entwurf');
    assert.deepEqual(addresses(snap.to), ['a@x.de']);
    assert.equal(snap.showCc, true);
    assert.equal(snap.mailboxId, 'mb-info');
    assert.equal(snap.dirty, false);
    assert.ok(snap.html.includes('Entwurf'));
    assert.ok(!snap.html.includes('script'));
  });
});
