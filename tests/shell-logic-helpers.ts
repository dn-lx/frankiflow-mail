// Shared setup for these tests.
import type { Message, ThreadSummary } from '../src/lib/backend/types.ts';

export function makeThread(id: string, lastMessageAt: string, overrides: Partial<ThreadSummary> = {}): ThreadSummary {
  return {
    id,
    subject: `Subject ${id}`,
    lastMessageAt,
    messageCount: 1,
    unreadCount: 0,
    participants: ['Anna Schmidt'],
    preview: 'Preview text',
    isStarred: false,
    isPinned: false,
    priority: 'normal',
    hasAttachments: false,
    labelIds: [],
    mailboxIds: ['mb-info'],
    latestMessageId: `msg-${id}`,
    ...overrides,
  };
}
export function makeMessage(id: string, folder: Message['folder'], overrides: Partial<Message> = {}): Message {
  return {
    id,
    threadId: 'th-1',
    mailboxId: 'mb-info',
    direction: folder === 'sent' ? 'outbound' : folder === 'drafts' ? 'draft' : 'inbound',
    folder,
    from: { address: 'anna@example.de', name: 'Anna' },
    to: ['info@frankiflow.de'],
    cc: [],
    bcc: [],
    subject: 'Subj',
    textBody: 'Body',
    htmlBody: '<p>Body</p>',
    preview: 'Body',
    isRead: true,
    isStarred: false,
    isPinned: false,
    priority: 'normal',
    hasAttachments: false,
    attachments: [],
    labelIds: [],
    createdAt: '2026-03-01T10:00:00.000Z',
    updatedAt: '2026-03-01T10:00:00.000Z',
    ...overrides,
  };
}
