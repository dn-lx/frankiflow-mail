// Shared setup for these tests.
import assert from 'node:assert/strict';
import { createDemoBackend } from '../src/lib/backend/demo/index.ts';
import type {
  Draft,
  Folder,
  MailBackend,
  ThreadQuery,
  ThreadSummary,
} from '../src/lib/backend/types.ts';
import { createMemoryStorage } from './helpers/memory-storage.ts';

export const ADMIN_EMAIL = 'demo@frankiflow.de';
export const ADMIN_PASSWORD = 'demo1234';
export const INFO = 'mb-info';
export const TEAM = 'mb-team';
export const DAY_MS = 86_400_000;
export async function signedInBackend(): Promise<MailBackend> {
  const backend = createDemoBackend(createMemoryStorage());
  const result = await backend.signIn(ADMIN_EMAIL, ADMIN_PASSWORD);
  assert.equal(result.ok, true);
  return backend;
}
export async function listAll(
  backend: MailBackend,
  folder: Folder,
  mailboxId?: string
): Promise<ThreadSummary[]> {
  const q: ThreadQuery = { folder, limit: 500 };
  if (mailboxId) q.mailboxId = mailboxId;
  const { threads } = await backend.listThreads(q);
  return threads;
}
export function makeDraft(overrides: Partial<Draft> = {}): Draft {
  return {
    mailboxId: INFO,
    to: ['kunde@example.de'],
    cc: [],
    bcc: [],
    subject: 'Testnachricht',
    html: '<p>Hallo</p>',
    text: 'Hallo',
    attachments: [],
    ...overrides,
  };
}
