// Demo backend: drafts, sending, attachments and the pretend AI.
import type {
  AiDraft,
  AiGenerateRequest,
  AiTranslateRequest,
  AiTranslation,
  AttachmentMeta,
  Draft,
  MailBackend,
  Message,
  SendResult,
  UserSession,
} from "../types.ts";
import { createAttachmentUrl } from "./attachments.ts";
import { throwIfAborted } from "../../ai.ts";
import { validateGenerate, validateTranslate } from "../ai-validate.ts";
import {
  generateId,
  saveState,
  type DemoState,
  type DemoUserRecord,
} from "./store.ts";
import { deliverToLocalMailboxes } from "./delivery.ts";
import { buildPreview } from "./message-helpers.ts";
import {
  pruneUnusedCustomAttachments,
  prepareAttachments,
  applyPreparedAttachments,
} from "./outgoing-attachments.ts";
import { demoDraft } from "./ai-drafts.ts";
import { EMAIL_RE, MIN_SCHEDULE_LEAD_MS } from "./constants.ts";

export function composeMethods({
  aiDelay,
  ensureState,
  requireUser,
  maybeDelay,
  mutate,
  ensureStateUnlocked,
  getVisibleMailboxIds,
  store,
  notify,
}: {
  aiDelay: (ms: number, signal?: AbortSignal | undefined) => Promise<void>;
  ensureState: () => Promise<DemoState>;
  requireUser: (state: DemoState) => {
    session: UserSession;
    user: DemoUserRecord;
  };
  maybeDelay: () => Promise<void>;
  mutate: <T>(fn: () => Promise<T>) => Promise<T>;
  ensureStateUnlocked: () => Promise<DemoState>;
  getVisibleMailboxIds: (state: DemoState, user: DemoUserRecord) => Set<string>;
  store: Storage;
  notify: () => void;
}): Pick<
  MailBackend,
  | "aiGenerate"
  | "aiTranslate"
  | "saveDraft"
  | "deleteDraft"
  | "send"
  | "attachmentUrl"
> {
  return {
    async aiGenerate(
      req: AiGenerateRequest,
      signal?: AbortSignal,
    ): Promise<AiDraft> {
      const valid = validateGenerate(req);
      await aiDelay(400, signal);
      const state = await ensureState();
      requireUser(state);
      throwIfAborted(signal);
      return demoDraft(valid);
    },
    async aiTranslate(
      req: AiTranslateRequest,
      signal?: AbortSignal,
    ): Promise<AiTranslation> {
      const valid = validateTranslate(req);
      await aiDelay(300, signal);
      const state = await ensureState();
      requireUser(state);
      throwIfAborted(signal);
      return {
        text: `[${valid.targetLanguage}] ${valid.text}`,
        detectedLanguage: /[äöüß]/i.test(valid.text) ? "de" : "en",
      };
    },
    async saveDraft(d: Draft): Promise<{ id: string }> {
      await maybeDelay();
      return mutate(async () => {
        const prepared = await prepareAttachments(d.attachments);
        const state = await ensureStateUnlocked();
        const { user } = requireUser(state);
        const visibleIds = getVisibleMailboxIds(state, user);

        if (!visibleIds.has(d.mailboxId)) {
          throw new Error("permission:denied");
        }
        const mailbox = state.mailboxes.find((mb) => mb.id === d.mailboxId);
        if (!mailbox) throw new Error("not-found");

        const nowIso = new Date().toISOString();

        if (d.id) {
          const existing = state.messages.find((m) => m.id === d.id);
          if (!existing) throw new Error("not-found");
          if (
            !visibleIds.has(existing.mailboxId) ||
            existing.direction !== "draft"
          ) {
            throw new Error("permission:denied");
          }
          const oldAttIds = existing.attachments.map((a) => a.id);
          const attachments = applyPreparedAttachments(
            state,
            existing.id,
            prepared,
          );
          existing.mailboxId = d.mailboxId;
          existing.from = {
            address: mailbox.address,
            name: mailbox.displayName,
          };
          existing.to = [...d.to];
          existing.cc = [...d.cc];
          existing.bcc = [...d.bcc];
          existing.subject = d.subject;
          existing.textBody = d.text;
          existing.htmlBody = d.html;
          existing.preview = buildPreview(d.text, d.html);
          existing.attachments = attachments;
          existing.hasAttachments = attachments.length > 0;
          existing.scheduledAt = d.scheduledAt;
          existing.inReplyTo = d.inReplyToMessageId;
          existing.updatedAt = nowIso;

          pruneUnusedCustomAttachments(state, oldAttIds);
          saveState(store, state);
          notify();
          return { id: existing.id };
        }

        const id = generateId();
        let threadId = generateId();
        if (d.inReplyToMessageId) {
          const parent = state.messages.find(
            (m) => m.id === d.inReplyToMessageId && visibleIds.has(m.mailboxId),
          );
          if (parent) threadId = parent.threadId;
        }

        const attachments = applyPreparedAttachments(state, id, prepared);
        const draftMsg: Message = {
          id,
          threadId,
          mailboxId: mailbox.id,
          direction: "draft",
          folder: "drafts",
          from: { address: mailbox.address, name: mailbox.displayName },
          to: [...d.to],
          cc: [...d.cc],
          bcc: [...d.bcc],
          subject: d.subject,
          textBody: d.text,
          htmlBody: d.html,
          preview: buildPreview(d.text, d.html),
          isRead: true,
          isStarred: false,
          isPinned: false,
          priority: "normal",
          hasAttachments: attachments.length > 0,
          attachments,
          labelIds: [],
          scheduledAt: d.scheduledAt,
          inReplyTo: d.inReplyToMessageId,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        state.messages.push(draftMsg);
        saveState(store, state);
        notify();
        return { id };
      });
    },
    async deleteDraft(id: string): Promise<void> {
      await maybeDelay();
      return mutate(async () => {
        const state = await ensureStateUnlocked();
        const { user } = requireUser(state);
        const visibleIds = getVisibleMailboxIds(state, user);

        const idx = state.messages.findIndex((m) => m.id === id);
        if (idx === -1) throw new Error("not-found");
        const msg = state.messages[idx];
        if (!visibleIds.has(msg.mailboxId) || msg.direction !== "draft") {
          throw new Error("permission:denied");
        }

        const removedAttIds = msg.attachments.map((a) => a.id);
        state.messages.splice(idx, 1);
        pruneUnusedCustomAttachments(state, removedAttIds);
        saveState(store, state);
        notify();
      });
    },
    async send(d: Draft): Promise<SendResult> {
      await maybeDelay();
      return mutate(async () => {
        const prepared = await prepareAttachments(d.attachments);
        const state = await ensureStateUnlocked();
        const { user } = requireUser(state);
        const visibleIds = getVisibleMailboxIds(state, user);

        if (!visibleIds.has(d.mailboxId)) {
          throw new Error("permission:denied");
        }
        const mailbox = state.mailboxes.find((mb) => mb.id === d.mailboxId);
        if (!mailbox || !mailbox.canSend) {
          throw new Error("permission:denied");
        }

        const allRecipients = [...d.to, ...d.cc, ...d.bcc]
          .map((a) => a.trim())
          .filter((a) => a.length > 0);
        if (
          allRecipients.length === 0 ||
          allRecipients.some((addr) => !EMAIL_RE.test(addr))
        ) {
          throw new Error("compose:invalid-recipient");
        }

        const nowMs = Date.now();
        const nowIso = new Date(nowMs).toISOString();
        // An invalid or past send time must never silently send now. Same minimum lead time as live.
        if (
          d.scheduledAt !== undefined &&
          d.scheduledAt !== "" &&
          !(Date.parse(d.scheduledAt) >= nowMs + MIN_SCHEDULE_LEAD_MS)
        ) {
          throw new Error("invalid:schedule");
        }
        const isScheduled = Boolean(d.scheduledAt);

        let threadId = generateId();
        if (d.inReplyToMessageId) {
          const parent = state.messages.find(
            (m) => m.id === d.inReplyToMessageId && visibleIds.has(m.mailboxId),
          );
          if (parent) threadId = parent.threadId;
        }

        const messageId = generateId();
        const attachments = applyPreparedAttachments(
          state,
          messageId,
          prepared,
        );

        const sentMsg: Message = {
          id: messageId,
          threadId,
          mailboxId: mailbox.id,
          direction: "outbound",
          folder: isScheduled ? "scheduled" : "sent",
          from: { address: mailbox.address, name: mailbox.displayName },
          to: d.to.map((a) => a.trim()).filter(Boolean),
          cc: d.cc.map((a) => a.trim()).filter(Boolean),
          bcc: d.bcc.map((a) => a.trim()).filter(Boolean),
          subject: d.subject,
          textBody: d.text,
          htmlBody: d.html,
          preview: buildPreview(d.text, d.html),
          isRead: true,
          isStarred: false,
          isPinned: false,
          priority: "normal",
          hasAttachments: attachments.length > 0,
          attachments,
          labelIds: [],
          sentAt: isScheduled ? undefined : nowIso,
          scheduledAt: isScheduled ? d.scheduledAt : undefined,
          inReplyTo: d.inReplyToMessageId,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        state.messages.push(sentMsg);

        const removedDraftAttIds: string[] = [];
        if (d.id) {
          const draftIdx = state.messages.findIndex(
            (m) =>
              m.id === d.id &&
              m.direction === "draft" &&
              visibleIds.has(m.mailboxId),
          );
          if (draftIdx !== -1) {
            for (const att of state.messages[draftIdx].attachments) {
              removedDraftAttIds.push(att.id);
            }
            state.messages.splice(draftIdx, 1);
          }
        }

        if (!isScheduled) {
          deliverToLocalMailboxes(state, sentMsg, nowIso);
        }

        if (removedDraftAttIds.length > 0) {
          pruneUnusedCustomAttachments(state, removedDraftAttIds);
        }

        saveState(store, state);
        notify();
        return { ok: true, messageId };
      });
    },
    async attachmentUrl(a: AttachmentMeta): Promise<string> {
      await maybeDelay();
      const state = await ensureState();
      const { user } = requireUser(state);
      const visibleIds = getVisibleMailboxIds(state, user);
      const belongsToVisible = state.messages.some(
        (m) =>
          visibleIds.has(m.mailboxId) &&
          m.id === a.messageId &&
          m.attachments.some((att) => att.id === a.id),
      );
      if (!belongsToVisible) {
        throw new Error("not-found");
      }
      const custom = state.customAttachments[a.id];
      return createAttachmentUrl(a, custom);
    },
  };
}
