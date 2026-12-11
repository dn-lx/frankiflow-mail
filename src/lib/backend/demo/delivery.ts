// Delivers a sent demo message into the other demo mailboxes.

import type { Message } from '../types.ts';
import { generateId, type DemoState } from './store.ts';
import { cloneAttachmentsForCopy } from './outgoing-attachments.ts';

// Fake delivery: if a recipient is a demo mailbox, a copy appears in its inbox.
export function deliverToLocalMailboxes(
  state: DemoState,
  outbound: Message,
  nowIso: string
): void {
  const recipients = new Set(
    [...outbound.to, ...outbound.cc, ...outbound.bcc].map((a) =>
      a.trim().toLowerCase()
    )
  );
  for (const mb of state.mailboxes) {
    if (!recipients.has(mb.address.toLowerCase())) continue;
    const copyId = generateId();
    const copy: Message = {
      id: copyId,
      threadId: outbound.threadId,
      mailboxId: mb.id,
      direction: 'inbound',
      folder: 'inbox',
      from: { ...outbound.from },
      to: [...outbound.to],
      cc: [...outbound.cc],
      bcc: [],
      replyTo: outbound.replyTo,
      subject: outbound.subject,
      textBody: outbound.textBody,
      htmlBody: outbound.htmlBody,
      preview: outbound.preview,
      isRead: false,
      isStarred: false,
      isPinned: false,
      priority: outbound.priority,
      hasAttachments: outbound.attachments.length > 0,
      attachments: cloneAttachmentsForCopy(outbound.attachments, copyId),
      labelIds: [],
      receivedAt: nowIso,
      inReplyTo: outbound.inReplyTo,
      references: outbound.references,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    state.messages.push(copy);
  }
}
