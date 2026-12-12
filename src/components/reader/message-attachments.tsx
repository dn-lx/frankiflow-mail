"use client";

// The attachment section under an open message, with "download all".
// Used by MessageView.

import { useApp } from "@/components/providers/app-provider";
import { Button, Icon } from "@/components/ui";
import type { AttachmentMeta } from "@/lib/backend/types";
import { AttachmentItem } from "./attachment-item";
import styles from "./message-attachments.module.css";

interface MessageAttachmentsProps {
  attachments: AttachmentMeta[];
  downloadingAll: boolean;
  onDownloadAll: () => Promise<void>;
}

export function MessageAttachments({
  attachments,
  downloadingAll,
  onDownloadAll,
}: MessageAttachmentsProps) {
  const { t } = useApp();

  return (
    <section
      className={styles.attachments}
      aria-label={t("reader.attachments", { count: attachments.length })}
    >
      <h3 className={styles.attachmentsHeading}>
        <Icon name="paperclip" size={16} />
        <span>
          {attachments.length === 1
            ? t("reader.attachmentOne")
            : t("reader.attachments", { count: attachments.length })}
        </span>
      </h3>
      {attachments.length >= 2 && (
        <Button
          size="sm"
          variant="ghost"
          icon="download"
          loading={downloadingAll}
          disabled={downloadingAll}
          aria-busy={downloadingAll || undefined}
          onClick={() => void onDownloadAll()}
        >
          {t("reader.downloadAll")}
        </Button>
      )}
      <ul className={styles.attachmentList} role="list">
        {attachments.map((att) => (
          <AttachmentItem key={att.id} attachment={att} />
        ))}
      </ul>
    </section>
  );
}
