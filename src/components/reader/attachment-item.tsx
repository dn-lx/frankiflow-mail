"use client";

// One attachment card: thumbnail, name, size, open-PDF and download buttons.
// Used by MessageAttachments.

import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { Icon, IconButton, useToast } from "@/components/ui";
import type { AttachmentMeta } from "@/lib/backend/types";
import { describeError } from "@/lib/i18n";
import {
  canOpenAsPdf,
  formatBytes,
  isImageAttachment,
  isPdfAttachment,
  triggerDownload,
} from "./attachment-files";
import styles from "./message-attachments.module.css";

export function AttachmentItem({ attachment }: { attachment: AttachmentMeta }) {
  const { backend, lang, t } = useApp();
  const toast = useToast();
  const [url, setUrl] = useState<string | null>(null);
  const [thumbError, setThumbError] = useState(false);
  const [busy, setBusy] = useState(false);

  const isImg = isImageAttachment(attachment);
  const isPdf = isPdfAttachment(attachment);

  useEffect(() => {
    if (!isImg) return;
    let cancelled = false;
    backend
      .attachmentUrl(attachment)
      .then((u) => {
        if (!cancelled) setUrl(u);
      })
      .catch(() => {
        if (!cancelled) setThumbError(true);
      });
    return () => {
      cancelled = true;
    };
    // Keyed on the id: realtime reloads hand us new but equal attachment objects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend, attachment.id, isImg]);

  const resolveUrl = useCallback(async (): Promise<string | null> => {
    if (url) return url;
    setBusy(true);
    try {
      const next = await backend.attachmentUrl(attachment);
      setUrl(next);
      return next;
    } catch (err) {
      toast({
        message: describeError(lang, err) || t("reader.attachmentError"),
        tone: "error",
      });
      return null;
    } finally {
      setBusy(false);
    }
  }, [url, backend, attachment, toast, lang, t]);

  const handleDownload = async () => {
    const resolved = await resolveUrl();
    if (!resolved) return;
    triggerDownload(resolved, attachment.filename);
  };

  const handleOpenPdf = async () => {
    const resolved = await resolveUrl();
    if (!resolved) return;
    // Anything not positively a PDF is downloaded, never opened in a top-level tab.
    if (!isPdf || !canOpenAsPdf(resolved)) {
      triggerDownload(resolved, attachment.filename);
      return;
    }
    window.open(resolved, "_blank", "noopener,noreferrer");
  };

  return (
    <li className={styles.attachmentCard}>
      <div className={styles.attachmentPreview}>
        {isImg && url && !thumbError ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt={attachment.filename}
            className={styles.thumb}
            onError={() => setThumbError(true)}
          />
        ) : (
          <span className={styles.attachmentIcon}>
            <Icon name={isImg ? "image" : "file"} size={20} />
          </span>
        )}
      </div>
      <div className={styles.attachmentMeta}>
        <span className={styles.attachmentName} title={attachment.filename}>
          {attachment.filename}
        </span>
        <span className={styles.attachmentSize}>
          {formatBytes(attachment.size)}
        </span>
      </div>
      <div className={styles.attachmentActions}>
        {isPdf && (
          <IconButton
            icon="file"
            label={t("reader.openPdf")}
            title={`${t("reader.openPdf")}: ${attachment.filename}`}
            size="sm"
            loading={busy}
            onClick={handleOpenPdf}
          />
        )}
        <IconButton
          icon="download"
          label={`${t("reader.download")}: ${attachment.filename}`}
          title={`${t("reader.download")}: ${attachment.filename}`}
          size="sm"
          loading={busy}
          onClick={handleDownload}
        />
      </div>
    </li>
  );
}
