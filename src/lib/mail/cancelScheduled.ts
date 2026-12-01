// Cancel a scheduled send (demo mode). Shared by the reader and the thread list.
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

export type CancelScheduledBackend = Pick<MailBackend, 'mode' | 'saveDraft' | 'updateMessages' | 'deleteForever'>;

/**
 * Demo only: live sends are already with the provider and cannot be cancelled yet (throws
 * `invalid:mode`). `MessagePatch` has no scheduled-time field and the demo backend refuses to
 * move outbound messages into Drafts (`invalid:folder`), so each scheduled message is re-saved
 * as a new draft (without a scheduled time, attachments kept) and the scheduled copy is
 * removed (moved to trash, then deleted forever). Messages outside Scheduled are ignored.
 * Resolves with the number of cancelled messages.
 */
export async function cancelScheduledMessages(
  backend: CancelScheduledBackend,
  messages: readonly Message[],
): Promise<number> {
  if (backend.mode === 'live') throw new Error('invalid:mode');
  const scheduled = messages.filter((m) => m.folder === 'scheduled');
  if (scheduled.length === 0) return 0;
  for (const m of scheduled) {
    await backend.saveDraft(scheduledToDraft(m));
  }
  const ids = scheduled.map((m) => m.id);
  await backend.updateMessages(ids, { folder: 'trash' });
  await backend.deleteForever(ids);
  return scheduled.length;
}
