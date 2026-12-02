import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { pickSignature } from '../src/components/composer/snapshot.ts';

const sig = (id: string, mailboxId: string, isDefault: boolean) => ({ id, mailboxId, html: `<p>${id}</p>`, isDefault });

describe('pickSignature', () => {
  it('uses the default signature of the mailbox', () => {
    assert.equal(pickSignature([sig('a', 'm1', false), sig('b', 'm1', true), sig('c', 'm2', true)], 'm1')?.id, 'b');
  });

  it('inserts nothing when the mailbox signature is not the default (switch off)', () => {
    assert.equal(pickSignature([sig('a', 'm1', false)], 'm1'), undefined);
  });

  it('inserts nothing when the mailbox has no signature', () => {
    assert.equal(pickSignature([sig('c', 'm2', true)], 'm1'), undefined);
  });
});
