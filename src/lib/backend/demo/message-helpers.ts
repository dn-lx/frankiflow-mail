// Small helpers about messages and threads for the demo mailbox.

import type { Message, Priority, ThreadSummary } from '../types.ts';

const PRIORITY_RANK: Record<Priority, number> = {
  low: 0,
  normal: 1,
  high: 2,
};

export function messageTimestamp(m: Message): string {
  return m.sentAt ?? m.receivedAt ?? m.createdAt;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function buildPreview(text: string, html: string): string {
  const src = (text || stripHtml(html)).replace(/\s+/g, ' ').trim();
  return src.length > 130 ? `${src.slice(0, 127)}...` : src;
}

export function highestPriority(messages: Message[]): Priority {
  let best: Priority = 'low';
  for (const m of messages) {
    if (PRIORITY_RANK[m.priority] > PRIORITY_RANK[best]) {
      best = m.priority;
    }
  }
  return best;
}

export function compareThreadsDesc(a: ThreadSummary, b: ThreadSummary): number {
  if (a.lastMessageAt !== b.lastMessageAt) {
    return a.lastMessageAt > b.lastMessageAt ? -1 : 1;
  }
  if (a.id !== b.id) {
    return a.id > b.id ? -1 : 1;
  }
  return 0;
}
