// Live backend: sending a draft and keeping the contact list up to date.
import type { Session } from "./session.ts";
import type { Draft, SendResult, UserSession } from "../types.ts";
import { db } from "./client.ts";
import { CONFIG } from "./config.ts";
import { row, string, type Row } from "./map.ts";
import { offline, checked, readRow, TABLE, errorFor } from "./db-requests.ts";
import {
  type OutgoingFile,
  type Stager,
  MAX_FILES,
  base64Size,
  extractInlineImages,
  mustStage,
  requestFits,
  stageInline,
  validateFiles,
} from "./outgoing-files.ts";
import { stageFile } from "./upload-parts.ts";
import { like } from "./message-query.ts";
import type { Mailbox, AttachmentMeta, OutgoingAttachment } from "../types.ts";

export function createMailSender({
  requireSession,
  mailboxesFor,
  draftContext,
  filePayload,
  serialized,
  removeDraft,
  notify,
  database = db,
}: {
  /** The contact table client; tests inject a fake. */
  database?: Pick<typeof db, "from">;
  requireSession: () => Promise<{ session: Session; user: UserSession }>;
  mailboxesFor: (userId: string) => Promise<Mailbox[]>;
  draftContext: (
    draft: Draft,
  ) => Promise<{ existing: Row | null; reply: Row | null }>;
  filePayload: (
    attachment: AttachmentMeta | OutgoingAttachment,
    stage?: Stager,
  ) => Promise<OutgoingFile>;
  serialized: <T>(task: () => Promise<T>) => Promise<T>;
  removeDraft: (id: string) => Promise<boolean>;
  notify: () => void;
}) {
  async function rememberContacts(emails: string[]): Promise<void> {
    for (const email of emails) {
      const existing = await readRow(
        database
          .from(TABLE.contacts)
          .select("id,use_count")
          .ilike("email", like(email))
          .limit(1)
          .maybeSingle(),
      );
      const now = new Date().toISOString();
      if (existing)
        await checked(
          database
            .from(TABLE.contacts)
            .update({
              use_count: (Number(existing.use_count) || 0) + 1,
              last_used_at: now,
              updated_at: now,
            })
            .eq("id", string(existing.id)),
        );
      else
        await checked(
          database
            .from(TABLE.contacts)
            .insert({ email, use_count: 1, last_used_at: now }),
        );
    }
  }

  // Sends through /api/send-mail. If anything fails after the request left, the result is
  // "unconfirmed", never "failed": the mail may be out, and a retry could send it twice.
  async function send(draft: Draft): Promise<SendResult> {
    let requested = false;
    let acceptedMessageId: string | undefined;
    try {
      if (offline()) return { ok: false, error: "network:offline" };
      const auth = await requireSession();
      const mailboxes = await mailboxesFor(auth.user.userId);
      const mailbox = mailboxes.find(
        (account) => account.id === draft.mailboxId,
      );
      if (!mailbox || !mailbox.canSend)
        return { ok: false, error: "permission:denied" };
      // At least one recipient in To, Cc or Bcc (the send-mail Edge Function accepts Cc/Bcc-only mail).
      if (!draft.to.length && !draft.cc.length && !draft.bcc.length)
        return { ok: false, error: "compose:invalid-recipient" };
      if (draft.attachments.length > MAX_FILES)
        return { ok: false, error: "send:failed" };
      if (
        draft.scheduledAt &&
        (!Number.isFinite(Date.parse(draft.scheduledAt)) ||
          Date.parse(draft.scheduledAt) < Date.now() + 60_000)
      )
        return { ok: false, error: "invalid:schedule" };
      const context = await draftContext(draft);
      // Composer sanitizes HTML before calling the backend. Parsing here only extracts CID files.
      const inline = extractInlineImages(draft.html);
      // Over 2 MiB raw in total (inline images included): stage every file, so the request stays
      // small. Staging happens before `requested = true`: a failed upload sends nothing.
      const token = auth.session.access_token;
      const stage: Stager | undefined = mustStage([
        ...draft.attachments.map((a) => ("data" in a ? a.data.size : a.size)),
        ...inline.attachments.map((a) => base64Size(a.content)),
      ])
        ? (blob) => stageFile(blob, token)
        : undefined;
      const attachments: OutgoingFile[] = [];
      for (const attachment of draft.attachments)
        attachments.push(await filePayload(attachment, stage));
      attachments.push(...(await stageInline(inline.attachments, stage)));
      validateFiles(attachments);
      const body = {
        fromAddress: mailbox.address,
        to: draft.to,
        cc: draft.cc,
        bcc: draft.bcc,
        subject: draft.subject,
        text: draft.text,
        html: inline.html,
        thread_id:
          string(context.reply?.thread_id) ||
          string(context.existing?.thread_id) ||
          null,
        in_reply_to: string(context.reply?.provider_message_id) || null,
        scheduledAt: draft.scheduledAt
          ? new Date(draft.scheduledAt).toISOString()
          : null,
        attachments,
        ...(draft.id ? { draft_id: draft.id } : {}),
      };
      const json = JSON.stringify(body);
      if (!requestFits(json)) return { ok: false, error: "send:failed" };
      requested = true;
      // Exactly one request. A transport failure after dispatch can mean delivery succeeded.
      const response = await fetch(CONFIG.sendFunctionUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: json,
      });
      const responseBody = await response.text();
      let payload: Row;
      try {
        payload = row(JSON.parse(responseBody));
      } catch {
        return {
          ok: false,
          error:
            response.ok || response.status >= 500
              ? "send:unconfirmed"
              : "send:failed",
        };
      }
      acceptedMessageId = string(payload.mail_message_id) || undefined;
      const result = {
        messageId: acceptedMessageId,
        queued: Boolean(payload.scheduled_at),
      };
      if (payload.delivery_unconfirmed)
        return { ...result, ok: false, error: "send:unconfirmed" };
      if (!response.ok || payload.error || payload.ok !== true) {
        return {
          ...result,
          ok: false,
          error:
            response.status === 401
              ? "auth:required"
              : response.status === 403
                ? "permission:denied"
                : "send:failed",
        };
      }
      // The provider accepted the mail. From here on, delivery is reported as ok and
      // housekeeping failures only as a warning (never as a reason to resend).
      // `warning`: accepted, but the Edge Function could not move it to Sent.
      let warning: string | undefined = payload.warning
        ? "send:sent-status"
        : undefined;
      const housekeeping: Promise<unknown>[] = [];
      if (draft.id) {
        const draftId = draft.id;
        housekeeping.push(serialized(() => removeDraft(draftId)));
      }
      housekeeping.push(rememberContacts(draft.to));
      const threadId = string(payload.thread_id);
      if (context.reply && !string(context.reply.thread_id) && threadId) {
        // A threadless parent joins the reply's new thread, so both are shown together.
        housekeeping.push(
          checked(
            db
              .from(TABLE.messages)
              .update({ thread_id: threadId })
              .eq("id", string(context.reply.id))
              .is("thread_id", null),
          ),
        );
      }
      const outcomes = await Promise.allSettled(housekeeping);
      if (!warning && outcomes.some((outcome) => outcome.status === "rejected"))
        warning = "send:cleanup";
      notify();
      return {
        ...result,
        ok: true,
        queued: Boolean(payload.scheduled_at || draft.scheduledAt),
        ...(warning ? { warning } : {}),
      };
    } catch (error) {
      return {
        ok: false,
        messageId: acceptedMessageId,
        error: requested
          ? "send:unconfirmed"
          : errorFor(error, "send:failed").message,
      };
    }
  }

  return {
    send,
  };
}
