// Live backend: saving and deleting drafts together with their files.
import type { Session } from "@supabase/supabase-js";
import type { Draft, UserSession } from "../types.ts";
import { supabase } from "./client.ts";
import { ATTACHMENT_BUCKET } from "./config.ts";
import { draftToRow, string, type Row } from "./map.ts";
import {
  checked,
  readRow,
  TABLE,
  readRows,
  errorFor,
  required,
} from "./db-requests.ts";
import { MAX_FILE } from "./outgoing-files.ts";
import type { AttachmentMeta, Mailbox } from "../types.ts";

export function createDraftStore({
  storedBlobs,
  storedCopies,
  storedAttachment,
  removeDraftFiles,
  requireSession,
  mailboxesFor,
  draftContext,
  threadForParent,
  notify,
}: {
  storedBlobs: WeakMap<Blob, Map<string, string[]>>;
  storedCopies: Map<string, string[]>;
  storedAttachment: (attachment: AttachmentMeta) => Promise<Row>;
  removeDraftFiles: (files: Row[]) => Promise<void>;
  requireSession: () => Promise<{ session: Session; user: UserSession }>;
  mailboxesFor: (userId: string) => Promise<Mailbox[]>;
  draftContext: (
    draft: Draft,
  ) => Promise<{ existing: Row | null; reply: Row | null }>;
  threadForParent: (parent: Row, subject: string) => Promise<string>;
  notify: () => void;
}) {
  /**
   * Makes the draft's stored files match `files`: keeps its own files that are still listed,
   * uploads new files, copies files of other messages (forwarding) and removes the rest.
   */
  async function syncDraftFiles(
    draftId: string,
    accountId: string,
    files: Draft["attachments"],
  ): Promise<void> {
    const existing = await readRows(
      supabase
        .from(TABLE.attachments)
        .select("id,storage_path")
        .eq("message_id", draftId),
    );
    const existingIds = new Set(existing.map((file) => string(file.id)));
    const keep = new Set<string>();
    for (const file of files) {
      if (!("data" in file) && file.messageId === draftId) {
        if (existingIds.has(file.id)) keep.add(file.id);
        continue;
      }
      const copyKey =
        "data" in file ? "" : `${draftId}|${file.messageId}/${file.id}`;
      const cachedIds =
        ("data" in file
          ? storedBlobs.get(file.data)?.get(draftId)
          : storedCopies.get(copyKey)) ?? [];
      const cached = cachedIds.find(
        (id) => existingIds.has(id) && !keep.has(id),
      );
      if (cached) {
        keep.add(cached);
        continue;
      }
      const attachmentId = crypto.randomUUID();
      const storagePath = `${accountId}/${draftId}/${attachmentId}`;
      let filename = file.filename;
      let contentType = file.contentType || "application/octet-stream";
      let size = file.size;
      let sourcePath = "";
      if ("data" in file) {
        if (file.data.size > MAX_FILE) throw new Error("send:failed");
        size = file.data.size;
      } else {
        const source = await storedAttachment(file);
        sourcePath = string(source.storage_path);
        if (!sourcePath) throw new Error("not-found");
        filename = string(source.filename) || filename;
        contentType = string(source.content_type) || contentType;
        size = Number(source.size_bytes) || size;
      }
      // Row first: the storage policies look up the file through it.
      await checked(
        supabase.from(TABLE.attachments).insert({
          id: attachmentId,
          message_id: draftId,
          filename,
          content_type: contentType,
          size_bytes: size,
          storage_path: storagePath,
        }),
      );
      // On failure the row stays: the upload may have gone through, and the storage delete policy
      // needs the row. The next save does not list it and removes file and row together.
      if ("data" in file) {
        await checked(
          supabase.storage
            .from(ATTACHMENT_BUCKET)
            .upload(storagePath, file.data, { contentType, upsert: false }),
        );
      } else {
        await checked(
          supabase.storage
            .from(ATTACHMENT_BUCKET)
            .copy(sourcePath, storagePath),
        );
      }
      if ("data" in file) {
        const byDraft =
          storedBlobs.get(file.data) ?? new Map<string, string[]>();
        byDraft.set(draftId, [...(byDraft.get(draftId) ?? []), attachmentId]);
        storedBlobs.set(file.data, byDraft);
      } else
        storedCopies.set(copyKey, [
          ...(storedCopies.get(copyKey) ?? []),
          attachmentId,
        ]);
      keep.add(attachmentId);
    }
    await removeDraftFiles(
      existing.filter((file) => !keep.has(string(file.id))),
    );
  }

  /**
   * Deletes a draft with its files. Resolves with false when there was no such draft. When the
   * files cannot be removed the draft is still deleted (the user asked for it); the files stay
   * as harmless orphans.
   */
  async function removeDraft(id: string): Promise<boolean> {
    const files = await readRows(
      supabase
        .from(TABLE.attachments)
        .select("id,storage_path")
        .eq("message_id", id),
    );
    if (files.length) {
      const draft = await readRow(
        supabase
          .from(TABLE.messages)
          .select("id")
          .eq("id", id)
          .eq("folder", "drafts")
          .maybeSingle(),
      );
      if (draft) {
        try {
          await removeDraftFiles(files);
        } catch (error) {
          console.warn(
            "Draft files could not be removed:",
            errorFor(error).message,
          );
        }
      }
    }
    const deleted = await readRows(
      supabase
        .from(TABLE.messages)
        .delete()
        .eq("id", id)
        .eq("folder", "drafts")
        .select("id"),
    );
    return deleted.length > 0;
  }

  // Creates or updates one draft row, then makes its stored files match.
  async function saveDraftNow(draft: Draft): Promise<{ id: string }> {
    const auth = await requireSession();
    const mailboxes = await mailboxesFor(auth.user.userId);
    // Never save into a different mailbox than the one chosen.
    const mailbox = mailboxes.find((m) => m.id === draft.mailboxId);
    if (!mailbox) throw new Error("permission:denied");
    const context = await draftContext(draft);
    let threadId =
      string(context.reply?.thread_id) ||
      string(context.existing?.thread_id) ||
      null;
    if (context.reply && !threadId)
      threadId = await threadForParent(context.reply, draft.subject);
    // Check new files before anything is written, so a too large file changes nothing.
    if (
      draft.attachments.length > 14 ||
      draft.attachments.some(
        (file) => "data" in file && file.data.size > MAX_FILE,
      )
    ) {
      throw new Error("send:failed");
    }
    const value = draftToRow(draft, mailbox, threadId);
    const saved = required(
      await readRow(
        draft.id
          ? supabase
              .from(TABLE.messages)
              .update(value)
              .eq("id", draft.id)
              .eq("folder", "drafts")
              .select("id")
              .single()
          : supabase.from(TABLE.messages).insert(value).select("id").single(),
      ),
    );
    const id = string(saved.id);
    try {
      await syncDraftFiles(id, mailbox.id, draft.attachments);
    } catch (error) {
      // The caller never learns a new draft's id when this throws: remove it so the retry does not duplicate it.
      if (!draft.id) await removeDraft(id).catch(() => false);
      throw error;
    } finally {
      notify();
    }
    return { id };
  }

  return {
    removeDraft,
    saveDraftNow,
  };
}
