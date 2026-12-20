// Live backend: loading mailboxes and turning database rows into messages.
import type {
  AttachmentMeta,
  Draft,
  Mailbox,
  Message,
  OutgoingAttachment,
} from "../types.ts";
import { db } from "./client.ts";
import { ATTACHMENT_BUCKET } from "./config.ts";
import {
  attachmentFromRow,
  mailboxFromRow,
  messageFromRow,
  row,
  string,
  type Row,
} from "./map.ts";
import {
  checked,
  readRow,
  TABLE,
  readRows,
  errorFor,
  readAll,
  required,
  PAGE_SIZE,
} from "./db-requests.ts";
import {
  type OutgoingFile,
  type Stager,
  payloadFromBlob,
} from "./outgoing-files.ts";

export function createMailReaders() {
  async function mailboxesFor(userId: string): Promise<Mailbox[]> {
    const [accounts, grants] = await Promise.all([
      readRows(
        db
          .from(TABLE.accounts)
          .select("*")
          .order("is_primary", { ascending: false }),
      ),
      readRows(
        db
          .from(TABLE.userAccounts)
          .select(
            "account_id,can_send,is_default,account:frankiflow_mail_accounts(*)",
          )
          .eq("user_id", userId),
      ).catch((error) => {
        // This select was never exercised by legacy; accounts RLS remains authoritative.
        if (errorFor(error).message === "permission:denied") return [];
        throw error;
      }),
    ]);
    const accountMap = new Map(
      accounts.map((account) => [string(account.id), account]),
    );
    for (const grant of grants) {
      const account = row(grant.account);
      if (account.id && !accountMap.has(string(account.id)))
        accountMap.set(string(account.id), account);
    }
    return [...accountMap.values()]
      .map((account) =>
        mailboxFromRow(
          account,
          grants.find((grant) => grant.account_id === account.id),
        ),
      )
      .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
  }

  // Adds attachments and labels to raw message rows. Asks in chunks of 100 to keep requests small.
  async function hydrate(
    messageRows: Row[],
    mailboxes: Mailbox[],
  ): Promise<Message[]> {
    const attachments = new Map<string, AttachmentMeta[]>();
    const labels = new Map<string, string[]>();
    const ids = messageRows.map((message) => string(message.id));
    for (let offset = 0; offset < ids.length; offset += 100) {
      const chunk = ids.slice(offset, offset + 100);
      const [fileRows, linkRows] = await Promise.all([
        readAll((first, last) =>
          db
            .from(TABLE.attachments)
            .select(
              "id,message_id,filename,content_type,size_bytes,storage_path,created_at",
            )
            .in("message_id", chunk)
            .order("created_at")
            .order("id")
            .range(first, last),
        ),
        readAll((first, last) =>
          db
            .from(TABLE.messageLabels)
            .select("message_id,label_id")
            .in("message_id", chunk)
            .order("message_id")
            .order("label_id")
            .range(first, last),
        ),
      ]);
      for (const file of fileRows) {
        const attachment = attachmentFromRow(file);
        attachments.set(attachment.messageId, [
          ...(attachments.get(attachment.messageId) ?? []),
          attachment,
        ]);
      }
      for (const link of linkRows) {
        const id = string(link.message_id);
        labels.set(id, [...(labels.get(id) ?? []), string(link.label_id)]);
      }
    }
    const now = Date.now();
    return messageRows.map((message) =>
      messageFromRow(
        message,
        attachments.get(string(message.id)),
        labels.get(string(message.id)),
        mailboxes,
        now,
      ),
    );
  }

  async function draftContext(
    draft: Draft,
  ): Promise<{ existing: Row | null; reply: Row | null }> {
    const [existing, reply] = await Promise.all([
      draft.id
        ? readRow(
            db
              .from(TABLE.messages)
              .select("id,thread_id,direction,folder")
              .eq("id", draft.id)
              .eq("folder", "drafts")
              .maybeSingle(),
          )
        : Promise.resolve(null),
      draft.inReplyToMessageId
        ? readRow(
            db
              .from(TABLE.messages)
              .select("id,thread_id,provider_message_id")
              .eq("id", draft.inReplyToMessageId)
              .maybeSingle(),
          )
        : Promise.resolve(null),
    ]);
    if ((draft.id && !existing) || (draft.inReplyToMessageId && !reply))
      throw new Error("not-found");
    return { existing, reply };
  }

  async function storedAttachment(attachment: AttachmentMeta): Promise<Row> {
    return required(
      await readRow(
        db
          .from(TABLE.attachments)
          .select("id,message_id,filename,content_type,size_bytes,storage_path")
          .eq("id", attachment.id)
          .eq("message_id", attachment.messageId)
          .maybeSingle(),
      ),
    );
  }

  // A new file or a stored one (forward, reopened draft). With `stage` the blob is uploaded and
  // only its id is returned; without it the file must be small enough for base64.
  async function filePayload(
    attachment: OutgoingAttachment | AttachmentMeta,
    stage?: Stager,
  ): Promise<OutgoingFile> {
    let blob: Blob;
    let filename = attachment.filename;
    let contentType = attachment.contentType || "application/octet-stream";
    if ("data" in attachment) blob = attachment.data;
    else {
      const record = await storedAttachment(attachment);
      const storagePath = string(record.storage_path);
      if (!storagePath) throw new Error("not-found");
      const downloaded = await checked(
        db.storage.from(ATTACHMENT_BUCKET).download(storagePath),
      );
      if (!downloaded) throw new Error("not-found");
      blob = downloaded;
      filename = string(record.filename) || filename;
      contentType = string(record.content_type) || contentType;
    }
    return payloadFromBlob(blob, { filename, contentType }, stage);
  }

  // Files already stored for a draft, so autosave does not upload or copy them again.
  // Per draft id: the attachment ids a file was stored under (a file listed twice is stored twice).
  const storedBlobs = new WeakMap<Blob, Map<string, string[]>>();
  const storedCopies = new Map<string, string[]>(); // `${draftId}|${messageId}/${attachmentId}`
  // Draft saves, deletes and the send clean-up run one at a time: an autosave uploading a
  // file must not overlap with the same draft being deleted, nor upload a new file twice.
  let draftQueue: Promise<unknown> = Promise.resolve();
  function serialized<T>(task: () => Promise<T>): Promise<T> {
    const run = draftQueue.then(task);
    draftQueue = run.catch(() => undefined);
    return run;
  }

  /**
   * Removes a draft's stored files: storage objects first (their delete policy finds them through
   * the row), then the rows. A failed storage delete keeps the rows, so a later save can retry.
   */
  async function removeDraftFiles(files: Row[]): Promise<void> {
    if (!files.length) return;
    const paths = files
      .map((file) => string(file.storage_path))
      .filter(Boolean);
    for (let first = 0; first < paths.length; first += PAGE_SIZE) {
      await checked(
        db.storage
          .from(ATTACHMENT_BUCKET)
          .remove(paths.slice(first, first + PAGE_SIZE)),
      );
    }
    await checked(
      db
        .from(TABLE.attachments)
        .delete()
        .in(
          "id",
          files.map((file) => string(file.id)),
        ),
    );
  }

  /**
   * Like the send path (send-mail inserts a thread row when there is none): a reply draft whose
   * parent has no thread gets a new thread row, and the parent joins it, so both share one thread.
   */
  async function threadForParent(
    parent: Row,
    subject: string,
  ): Promise<string> {
    const threadId = crypto.randomUUID();
    await checked(
      db
        .from(TABLE.threads)
        .insert({
          id: threadId,
          subject: subject || "",
          last_message_at: new Date().toISOString(),
          message_count: 1,
        }),
    );
    const attached = await readRows(
      db
        .from(TABLE.messages)
        .update({ thread_id: threadId })
        .eq("id", string(parent.id))
        .is("thread_id", null)
        .select("id"),
    );
    if (attached.length) return threadId;
    // The parent got a thread in the meantime (e.g. a concurrent send): use that one.
    const current = await readRow(
      db
        .from(TABLE.messages)
        .select("thread_id")
        .eq("id", string(parent.id))
        .maybeSingle(),
    );
    const existing = string(current?.thread_id);
    if (!existing) throw new Error("not-found");
    return existing;
  }

  return {
    storedBlobs,
    storedCopies,
    storedAttachment,
    removeDraftFiles,
    mailboxesFor,
    draftContext,
    threadForParent,
    filePayload,
    serialized,
    hydrate,
  };
}
