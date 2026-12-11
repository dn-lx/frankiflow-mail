// Cancel a scheduled send. Shared by the reader and the thread list.
// No JSX, no path aliases: tested directly in Node.

import type { Draft, MailBackend, Message } from '../backend/types.ts';

/** The draft that replaces a scheduled message: same content and attachments, no scheduled time. */
export function scheduledToDraft(m: Message): Draft {
  return {
    mailboxId: m.mailboxId,
    to: [...m.to],
    cc: [...m.cc],
    bcc: [...m.bcc],
    subject: m.subject,
    html: m.htmlBody,
    text: m.textBody,
    ...(m.inReplyTo ? { inReplyToMessageId: m.inReplyTo } : {}),
    attachments: [...m.attachments],
  };
}

export type CancelScheduledBackend = Pick<MailBackend, 'mode' | 'saveDraft' | 'updateMessages' | 'deleteForever' | 'cancelScheduled'>;

/**
 * Cancels every message in Scheduled; others are ignored. Resolves with the number cancelled.
 *
 * Live: each message is cancelled at the provider by `backend.cancelScheduled`, which moves it
 * back to Drafts with its files. One at a time, so a failure stops before the next message and
 * the error says why (for example `send:not-cancellable` when the provider has started sending).
 *
 * Demo: `MessagePatch` has no scheduled-time field and the demo backend refuses to move outbound
 * messages into Drafts (`invalid:folder`), so each scheduled message is re-saved as a new draft
 * (without a scheduled time, attachments kept) and the scheduled copy is removed (moved to trash,
 * then deleted forever).
 */
export async function cancelScheduledMessages(
  backend: CancelScheduledBackend,
  messages: readonly Message[],
): Promise<number> {
  const scheduled = messages.filter((m) => m.folder === 'scheduled');
  if (backend.mode === 'live') {
    if (!backend.cancelScheduled) throw new Error('invalid:mode');
    for (const m of scheduled) await backend.cancelScheduled(m.id);
    return scheduled.length;
  }
  if (scheduled.length === 0) return 0;
  for (const m of scheduled) {
    await backend.saveDraft(scheduledToDraft(m));
  }
  const ids = scheduled.map((m) => m.id);
  await backend.updateMessages(ids, { folder: 'trash' });
  await backend.deleteForever(ids);
  return scheduled.length;
}
