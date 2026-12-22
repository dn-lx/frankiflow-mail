// What the send request carries: small base64 files, or staged files without content.
// Uses a fake stager; nothing is uploaded and upload-parts.ts is not needed.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_FILE,
  MAX_FILES,
  MAX_REQUEST_BYTES,
  MAX_TOTAL,
  STAGE_ABOVE,
  base64Size,
  encodeBytes,
  isStaged,
  mustStage,
  payloadFromBlob,
  requestFits,
  stageInline,
  validateFiles,
  type FilePayload,
  type OutgoingFile,
  type StagedPayload,
  type Stager,
} from '../src/lib/backend/live/outgoing-files.ts';

const MIB = 1024 * 1024;
const meta = { filename: 'a.bin', contentType: 'application/octet-stream' };

/** A blob-like object of a given size, so a 50 MiB file needs no memory. */
const sized = (size: number) => ({ size }) as Blob;
const base64 = (size: number): FilePayload => ({ ...meta, content: encodeBytes(new Uint8Array(size)) });
const staged = (size: number, extra: Partial<StagedPayload> = {}): StagedPayload => ({
  ...meta,
  uploadId: 'up-1',
  size,
  ...extra,
});
const fails = (files: OutgoingFile[]) => assert.throws(() => validateFiles(files), /send:failed/);

function fakeStager() {
  const calls: Blob[] = [];
  const stage: Stager = async (blob) => {
    calls.push(blob);
    return { uploadId: `up-${calls.length}`, size: blob.size };
  };
  return { stage, calls };
}

describe('limit values', () => {
  it('matches the composer: 50 MiB per file, 60 MiB together, 14 files, stage above 2 MiB', () => {
    assert.equal(MAX_FILE, 50 * MIB);
    assert.equal(MAX_TOTAL, 60 * MIB);
    assert.equal(MAX_FILES, 14);
    assert.equal(STAGE_ABOVE, 2 * MIB);
    assert.ok(MAX_REQUEST_BYTES < 6 * MIB);
  });
});

describe('mustStage', () => {
  it('keeps base64 for exactly 2 MiB and stages above', () => {
    assert.equal(mustStage([]), false);
    assert.equal(mustStage([STAGE_ABOVE]), false);
    assert.equal(mustStage([STAGE_ABOVE + 1]), true);
  });

  it('adds the files together, so several small files can tip it', () => {
    assert.equal(mustStage([MIB, MIB]), false);
    assert.equal(mustStage([MIB, MIB, 1]), true);
  });
});

describe('payloadFromBlob', () => {
  it('sends a small file as base64 with its content id', async () => {
    const out = await payloadFromBlob(new Blob([new Uint8Array([65, 66, 67])]), { ...meta, contentId: 'cid-1' });
    assert.deepEqual(out, { ...meta, contentId: 'cid-1', content: 'QUJD' });
    assert.equal(isStaged(out), false);
  });

  it('stages a file: the payload has an id and size but no content', async () => {
    const { stage, calls } = fakeStager();
    const blob = sized(3 * MIB);
    const out = await payloadFromBlob(blob, { ...meta, contentId: 'cid-2' }, stage);
    assert.deepEqual(out, { ...meta, contentId: 'cid-2', uploadId: 'up-1', size: 3 * MIB });
    assert.equal('content' in out, false);
    assert.deepEqual(calls, [blob]);
  });

  it('omits the content id when there is none', async () => {
    const { stage } = fakeStager();
    assert.equal('contentId' in (await payloadFromBlob(sized(10), meta, stage)), false);
  });

  it('never turns a large blob into base64', async () => {
    await assert.rejects(payloadFromBlob(sized(STAGE_ABOVE + 1), meta), /send:failed/);
    assert.equal(isStaged(await payloadFromBlob(new Blob([new Uint8Array(STAGE_ABOVE)]), meta)), false);
  });

  it('accepts 50 MiB when staged and refuses one byte more without staging it', async () => {
    const { stage, calls } = fakeStager();
    assert.equal(isStaged(await payloadFromBlob(sized(MAX_FILE), meta, stage)), true);
    await assert.rejects(payloadFromBlob(sized(MAX_FILE + 1), meta, stage), /send:failed/);
    assert.equal(calls.length, 1);
  });

  it('lets a failed upload through, so nothing is sent', async () => {
    const stage: Stager = async () => {
      throw new Error('upload:failed');
    };
    await assert.rejects(payloadFromBlob(sized(3 * MIB), meta, stage), /upload:failed/);
  });
});

describe('stageInline', () => {
  const inline: FilePayload[] = [
    { filename: 'inline-1.png', contentType: 'image/png', contentId: 'c1@x', content: 'QUJD' },
    { filename: 'inline-2.png', contentType: 'image/png', contentId: 'c2@x', content: 'QUI=' },
  ];

  it('returns the images unchanged when nothing is staged', async () => {
    assert.deepEqual(await stageInline(inline), inline);
  });

  it('stages every image and keeps its content id', async () => {
    const { stage, calls } = fakeStager();
    const out = await stageInline(inline, stage);
    assert.deepEqual(out, [
      { filename: 'inline-1.png', contentType: 'image/png', contentId: 'c1@x', uploadId: 'up-1', size: 3 },
      { filename: 'inline-2.png', contentType: 'image/png', contentId: 'c2@x', uploadId: 'up-2', size: 2 },
    ]);
    assert.deepEqual(calls.map((blob) => [blob.size, blob.type]), [[3, 'image/png'], [2, 'image/png']]);
  });

  it('rejects invalid base64 before uploading', async () => {
    const { stage, calls } = fakeStager();
    await assert.rejects(stageInline([{ ...inline[0], content: '***' }], stage), /send:failed/);
    assert.equal(calls.length, 0);
  });
});

describe('validateFiles', () => {
  it('accepts small base64 files and staged files together', () => {
    validateFiles([base64(10), staged(10 * MIB)]);
  });

  it('accepts 14 files and rejects 15', () => {
    validateFiles(Array.from({ length: MAX_FILES }, () => staged(1)));
    fails(Array.from({ length: MAX_FILES + 1 }, () => staged(1)));
  });

  it('accepts a staged file of exactly 50 MiB and rejects one byte more', () => {
    validateFiles([staged(MAX_FILE)]);
    fails([staged(MAX_FILE + 1)]);
  });

  it('accepts exactly 60 MiB together and rejects one byte more', () => {
    validateFiles([staged(MAX_FILE), staged(MAX_TOTAL - MAX_FILE)]);
    fails([staged(MAX_FILE), staged(MAX_TOTAL - MAX_FILE + 1)]);
  });

  it('allows 2 MiB of base64 and rejects one byte more', () => {
    validateFiles([base64(STAGE_ABOVE)]);
    fails([base64(STAGE_ABOVE + 1)]);
    fails([base64(STAGE_ABOVE), base64(1)]);
  });

  it('rejects a staged file that carries content, has no id or has a bad size', () => {
    fails([{ ...staged(10), content: 'QUJD' } as unknown as OutgoingFile]);
    fails([staged(10, { uploadId: '' })]);
    fails([staged(0)]);
    fails([staged(1.5)]);
  });

  it('rejects empty names and invalid base64', () => {
    fails([staged(10, { filename: '  ' })]);
    fails([{ ...meta, content: '' }]);
    fails([{ ...meta, content: 'abc' }]);
  });
});

describe('base64Size and requestFits', () => {
  it('decodes the size, ignoring whitespace', () => {
    assert.equal(base64Size('QUJD'), 3);
    assert.equal(base64Size('QU I='), 2);
    assert.equal(base64Size('QQ=='), 1);
  });

  it('accepts a request of exactly the limit and rejects one byte more', () => {
    assert.equal(requestFits('x'.repeat(MAX_REQUEST_BYTES)), true);
    assert.equal(requestFits('x'.repeat(MAX_REQUEST_BYTES + 1)), false);
    // Counted in bytes, not characters.
    assert.equal(requestFits('ä'.repeat(MAX_REQUEST_BYTES / 2)), true);
    assert.equal(requestFits('ä'.repeat(MAX_REQUEST_BYTES / 2 + 1)), false);
  });
});
