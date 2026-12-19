// Shared setup for these tests.
import assert from 'node:assert/strict';
import jsdom from 'jsdom';
import DOMPurify from 'dompurify';
import type { Mailbox, Message, Signature } from '../src/lib/backend/types.ts';
import { createHtmlKit } from '../src/components/composer/html-core.ts';
import type { HtmlEnv } from '../src/components/composer/html-core.ts';
import type { SnapshotDeps } from '../src/components/composer/snapshot.ts';

export const { JSDOM } = jsdom;
/* ------------------------------------------------------------------ */
/* Fixtures                                                            */
/* ------------------------------------------------------------------ */

export const dom = new JSDOM('');
export const win = dom.window as unknown as Window & typeof globalThis;
export const env: HtmlEnv = { win, purify: DOMPurify(win) };
export const kit = createHtmlKit(env);
/** Echoes the key and the variables, so tests can see what was passed. */
export const t = (key: string, vars?: Record<string, string | number>): string =>
  [key, ...Object.values(vars ?? {})].join('|');
export const deps: SnapshotDeps = { html: kit, formatDate: (iso) => `D(${iso})` };
export function mailbox(id: string, address: string, extra: Partial<Mailbox> = {}): Mailbox {
  return { id, address, displayName: '', isPrimary: false, canSend: true, ...extra };
}
export const info = mailbox('mb-info', 'info@frankiflow.de', { isPrimary: true });
export const team = mailbox('mb-team', 'team@frankiflow.de');
export const readOnly = mailbox('mb-x', 'x@frankiflow.de', { canSend: false });
export const mailboxes = [info, team, readOnly];
export const signatures: Signature[] = [{ id: 's1', mailboxId: 'mb-info', html: '<p>Gruss Info</p>', isDefault: true }];
export function makeMessage(over: Partial<Message> = {}): Message {
  return {
    id: 'm-1',
    threadId: 'th-1',
    mailboxId: 'mb-info',
    direction: 'inbound',
    folder: 'inbox',
    from: { address: 'kunde@example.de', name: 'Kunde GmbH' },
    to: ['info@frankiflow.de'],
    cc: [],
    bcc: [],
    subject: 'Angebot',
    textBody: 'Hallo',
    htmlBody: '',
    preview: '',
    isRead: true,
    isStarred: false,
    isPinned: false,
    priority: 'normal',
    hasAttachments: false,
    attachments: [],
    labelIds: [],
    receivedAt: '2026-01-01T10:00:00Z',
    createdAt: '2026-01-01T10:00:00Z',
    updatedAt: '2026-01-01T10:00:00Z',
    ...over,
  };
}
export function must<T>(value: T | null): T {
  assert.notEqual(value, null, 'expected a value, got null');
  return value as T;
}
export function addresses(list: { address: string }[]): string[] {
  return list.map((r) => r.address);
}
