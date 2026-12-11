// Live backend: reading and changing messages.
import type { Session } from "@supabase/supabase-js";
import type { MailBackend, ThreadQuery, UserSession } from "../types.ts";
import { supabase } from "./client.ts";
import { ATTACHMENT_BUCKET } from "./config.ts";
import {
  messagePatchToRow,
  string,
  threadsFromMessages,
  type Row,
} from "./map.ts";
import {
  checked,
  TABLE,
  readRows,
  errorFor,
  readAll,
  PAGE_SIZE,
} from "./db-requests.ts";
import {
  searchTokens,
  selectMessages,
  searchProjection,
  inFolder,
  beforeCursor,
  applySearch,
  cursorOf,
  RECIPIENT_SCAN_MAX,
  RECIPIENT_SCAN_LIMIT,
  RECIPIENT_SCAN_BATCH,
  matchesRecipients,
  FOLDERS,
} from "./message-query.ts";
import type { Mailbox, Message } from "../types.ts";

export function messageMethods({
  requireSession,
  mailboxesFor,
  hydrate,
  notify,
}: {
  requireSession: () => Promise<{ session: Session; user: UserSession }>;
  mailboxesFor: (userId: string) => Promise<Mailbox[]>;
  hydrate: (messageRows: Row[], mailboxes: Mailbox[]) => Promise<Message[]>;
  notify: () => void;
}): Pick<
  MailBackend,
  "listThreads" | "getThread" | "updateMessages" | "deleteForever" | "counts"
> {
  return {
    async listThreads(q: ThreadQuery) {
      // Legacy's browser filter automations are intentionally not run by v2: this
      // interface loads individual views, rather than scanning/mutating every inbox.
      const auth = await requireSession();
      const mailboxes = await mailboxesFor(auth.user.userId);
      const accountIds = mailboxes
        .filter((m) => !q.mailboxId || m.id === q.mailboxId)
        .map((m) => m.id);
      if (!accountIds.length) return { threads: [] };
      const now = new Date().toISOString();
      const tokens = searchTokens(q.search);
      const limit =
        q.limit !== undefined && Number.isFinite(q.limit)
          ? Math.max(1, Math.min(PAGE_SIZE, Math.floor(q.limit)))
          : 50;
      const page = (cursor: string | undefined, size: number) => {
        let query = selectMessages(searchProjection(tokens, q.labelId)).in(
          "account_id",
          accountIds,
        );
        query = inFolder(query, q.folder, now);
        if (q.labelId) query = query.eq("view_label.label_id", q.labelId);
        query = beforeCursor(applySearch(query, tokens, now), cursor);
        return readRows(
          query
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .limit(size),
        );
      };
      const recipientTerms = tokens
        .filter((token) => token.key === "to")
        .map((token) => token.value.toLowerCase());
      let messageRows: Row[];
      let nextBefore: string | undefined;
      if (!recipientTerms.length) {
        messageRows = await page(q.before, limit);
        const last = messageRows.at(-1);
        nextBefore =
          last && messageRows.length === limit ? cursorOf(last) : undefined;
      } else {
        // Scan newest first and filter recipients here; the cursor follows the last scanned row.
        messageRows = [];
        let cursor = q.before;
        nextBefore = undefined;
        scan: for (let scanned = 0; ;) {
          if (
            scanned >= RECIPIENT_SCAN_MAX ||
            (scanned >= RECIPIENT_SCAN_LIMIT && messageRows.length)
          ) {
            nextBefore = cursor;
            break;
          }
          const batch = await page(cursor, RECIPIENT_SCAN_BATCH);
          scanned += batch.length;
          for (let index = 0; index < batch.length; index++) {
            if (!matchesRecipients(batch[index], recipientTerms)) continue;
            messageRows.push(batch[index]);
            if (messageRows.length === limit) {
              const more =
                index < batch.length - 1 ||
                batch.length === RECIPIENT_SCAN_BATCH;
              nextBefore = more ? cursorOf(batch[index]) : undefined;
              break scan;
            }
          }
          if (batch.length < RECIPIENT_SCAN_BATCH) break;
          cursor = cursorOf(batch[batch.length - 1]);
        }
      }
      const messages = await hydrate(messageRows, mailboxes);
      return { threads: threadsFromMessages(messages), nextBefore };
    },
    async getThread(threadId) {
      const auth = await requireSession();
      const mailboxes = await mailboxesFor(auth.user.userId);
      const accountIds = mailboxes.map((m) => m.id);
      if (!accountIds.length) throw new Error("not-found");
      let messageRows = await readAll((first, last) =>
        selectMessages()
          .eq("thread_id", threadId)
          .in("account_id", accountIds)
          .order("created_at")
          .order("id")
          .range(first, last),
      );
      // Threadless legacy messages use their message id as the public thread id.
      if (!messageRows.length)
        messageRows = await readRows(
          selectMessages().eq("id", threadId).in("account_id", accountIds),
        );
      if (!messageRows.length) throw new Error("not-found");
      // The v2 contract asks for all messages, including drafts, unlike legacy's reader dialog.
      return hydrate(messageRows, mailboxes);
    },
    async updateMessages(messageIds, patch) {
      await requireSession();
      const ids = [...new Set(messageIds)];
      for (let offset = 0; offset < ids.length; offset += 100) {
        const chunk = ids.slice(offset, offset + 100);
        const updated = await readRows(
          supabase
            .from(TABLE.messages)
            .update(messagePatchToRow(patch))
            .in("id", chunk)
            .select("id"),
        );
        if (updated.length !== chunk.length) throw new Error("not-found");
        for (const messageId of chunk) {
          for (const labelId of new Set(patch.labelIdsAdd ?? [])) {
            await checked(
              supabase
                .from(TABLE.messageLabels)
                .upsert(
                  { message_id: messageId, label_id: labelId },
                  { onConflict: "message_id,label_id" },
                ),
            );
          }
          for (const labelId of new Set(patch.labelIdsRemove ?? [])) {
            await checked(
              supabase
                .from(TABLE.messageLabels)
                .delete()
                .eq("message_id", messageId)
                .eq("label_id", labelId),
            );
          }
        }
      }
      notify();
    },
    async deleteForever(messageIds) {
      await requireSession();
      const ids = [...new Set(messageIds)];
      // Validate the whole selection before removing any files or messages.
      for (let offset = 0; offset < ids.length; offset += 100) {
        const chunk = ids.slice(offset, offset + 100);
        const messages = await readRows(
          selectMessages("id,folder").in("id", chunk),
        );
        if (messages.length !== chunk.length) throw new Error("not-found");
        if (messages.some((m) => m.folder !== "trash" && m.folder !== "spam"))
          throw new Error("permission:denied");
      }
      for (let offset = 0; offset < ids.length; offset += 100) {
        const chunk = ids.slice(offset, offset + 100);
        const files = await readAll((first, last) =>
          supabase
            .from(TABLE.attachments)
            .select("id,message_id,storage_path")
            .in("message_id", chunk)
            .order("id")
            .range(first, last),
        );
        // Rows first: a failed DB delete must not leave messages whose files are gone.
        const deleted = await readRows(
          supabase
            .from(TABLE.messages)
            .delete()
            .in("id", chunk)
            .in("folder", ["trash", "spam"])
            .select("id"),
        );
        // Remove files only for the messages that were actually deleted, even when some were not.
        const deletedIds = new Set(
          deleted.map((message) => string(message.id)),
        );
        const paths = files
          .filter((file) => deletedIds.has(string(file.message_id)))
          .map((file) => string(file.storage_path))
          .filter(Boolean);
        for (let first = 0; first < paths.length; first += PAGE_SIZE) {
          try {
            await checked(
              supabase.storage
                .from(ATTACHMENT_BUCKET)
                .remove(paths.slice(first, first + PAGE_SIZE)),
            );
          } catch (error) {
            // Orphaned files are harmless; log the code only (no paths or content).
            console.warn(
              "Attachment files could not be removed:",
              errorFor(error).message,
            );
          }
        }
        if (deleted.length !== chunk.length) {
          if (offset > 0 || deleted.length) notify();
          throw new Error("not-found");
        }
      }
      notify();
    },
    async counts(mailboxId) {
      const auth = await requireSession();
      const accountIds = (await mailboxesFor(auth.user.userId))
        .filter((m) => !mailboxId || m.id === mailboxId)
        .map((m) => m.id);
      if (!accountIds.length)
        return Object.fromEntries(FOLDERS.map((folder) => [folder, 0]));
      const now = new Date().toISOString();
      const counts = await Promise.all(
        FOLDERS.map(async (folder) => {
          try {
            const result = await inFolder(
              selectMessages("id", true).in("account_id", accountIds),
              folder,
              now,
            ).or("is_read.eq.false,is_read.is.null");
            if (result.error) throw result.error;
            return [folder, result.count ?? 0] as const;
          } catch (error) {
            throw errorFor(error);
          }
        }),
      );
      return Object.fromEntries(counts);
    },
  };
}
