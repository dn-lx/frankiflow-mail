"use client";

// One mail inside a conversation: sender, recipients, body, attachments and the
// translate button. The body is cleaned first (lib/mail/sanitize.ts).
// Used by ThreadReader.

import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { useToast } from "@/components/ui";
import type { Message } from "@/lib/backend/types";
import { formatFullDate, formatListTime } from "@/lib/i18n";
import { sanitizeEmailHtml } from "@/lib/mail/sanitize";
import { CollapsedMessage } from "./collapsed-message";
import { MessageAttachments } from "./message-attachments";
import { formatRecipientSummary, isRichHtmlBody } from "./message-format";
import { MessageHeader } from "./message-header";
import { MessageImageNotices } from "./message-image-notices";
import { MessagePhoneActions } from "./message-phone-actions";
import { MessageRecipientDetails } from "./message-recipient-details";
import { TranslateBar, TranslationResult } from "./message-translation";
import { PlainTextBody } from "./plain-text-body";
import { SafeHtmlFrame } from "./safe-html-frame";
import { useDownloadAll } from "./use-download-all";
import { useMessageTranslation } from "./use-message-translation";
import styles from "./message-view.module.css";

export interface MessageViewProps {
  message: Message;
  defaultExpanded: boolean;
  isLatest: boolean;
  canCollapse: boolean;
  userAddresses: string[];
  onReply: (message: Message) => void;
  onReplyAll: (message: Message) => void;
  onForward: (message: Message) => void;
  expansion?: { expanded: boolean; version: number };
  allowImagesLocal: boolean;
  onAllowImages: (id: string) => void;
}

export function MessageView({
  message,
  defaultExpanded,
  isLatest,
  canCollapse,
  userAddresses,
  onReply,
  onReplyAll,
  onForward,
  expansion,
  allowImagesLocal,
  onAllowImages,
}: MessageViewProps) {
  const { backend, settings, setSettings, lang, t } = useApp();
  const toast = useToast();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [showRecipients, setShowRecipients] = useState(false);
  const translation = useMessageTranslation(message);
  const { downloadingAll, downloadAll } = useDownloadAll(message);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const articleRef = useRef<HTMLElement>(null);
  const restoreFocus = useRef(false);

  // If the thread gains a new latest message, expand it when defaultExpanded flips true.
  useEffect(() => {
    if (defaultExpanded) setExpanded(true);
  }, [defaultExpanded]);

  useEffect(() => {
    if (expansion) setExpanded(expansion.expanded);
  }, [expansion]);
  useEffect(() => {
    if (restoreFocus.current) {
      // No collapse toggle after expanding (single message): focus the article instead.
      if (toggleRef.current) toggleRef.current.focus();
      else articleRef.current?.focus();
      restoreFocus.current = false;
    }
  }, [expanded]);

  const dateIso = message.receivedAt ?? message.sentAt ?? message.createdAt;
  const senderLabel = message.from.name?.trim() || message.from.address;
  const allowRemoteImages =
    settings.loadRemoteImages === "always" || allowImagesLocal;

  const hasHtml = Boolean(message.htmlBody && message.htmlBody.trim());
  const hasText = Boolean(message.textBody && message.textBody.trim());
  const useHtmlFrame = useMemo(
    () =>
      hasHtml &&
      (isRichHtmlBody(message.htmlBody, message.textBody) ||
        message.folder === "spam"),
    [hasHtml, message.htmlBody, message.textBody, message.folder],
  );

  const sanitized = useMemo(() => {
    if (!expanded || !useHtmlFrame) {
      return { html: "", blockedImages: 0, hasTrackingPixel: false };
    }
    return sanitizeEmailHtml(message.htmlBody, { allowRemoteImages });
  }, [expanded, useHtmlFrame, message.htmlBody, allowRemoteImages]);

  const showBlockedBar = sanitized.blockedImages > 0 && !allowRemoteImages;
  const showMutedImagesNote =
    !showBlockedBar && (allowImagesLocal || sanitized.hasTrackingPixel);

  const recipientSummary = useMemo(
    () => formatRecipientSummary(message.to, message.cc, userAddresses, t),
    [message.to, message.cc, userAddresses, t],
  );

  const fullDate = useMemo(
    () => formatFullDate(dateIso, lang),
    [dateIso, lang],
  );
  const listTime = useMemo(
    () => formatListTime(dateIso, lang),
    [dateIso, lang],
  );

  const handleAlwaysShowImages = async () => {
    // Never rejects; on failure the provider rolled the value back and showed an error toast.
    const saved = await setSettings({ loadRemoteImages: "always" });
    if (saved)
      toast({ message: t("reader.toast.alwaysImages"), tone: "success" });
  };

  const setExpandedFromToggle = (next: boolean) => {
    restoreFocus.current = true;
    setExpanded(next);
  };

  if (!expanded) {
    return (
      <article className={styles.card}>
        <CollapsedMessage
          message={message}
          senderLabel={senderLabel}
          dateIso={dateIso}
          fullDate={fullDate}
          listTime={listTime}
          toggleRef={toggleRef}
          onExpand={() => setExpandedFromToggle(true)}
        />
      </article>
    );
  }

  return (
    <article
      className={styles.card}
      ref={articleRef}
      tabIndex={-1}
      aria-label={senderLabel}
    >
      <MessageHeader
        message={message}
        senderLabel={senderLabel}
        dateIso={dateIso}
        fullDate={fullDate}
        listTime={listTime}
        recipientSummary={recipientSummary}
        showRecipients={showRecipients}
        canCollapse={canCollapse}
        toggleRef={toggleRef}
        onCollapse={() => setExpandedFromToggle(false)}
        onToggleRecipients={() => setShowRecipients((v) => !v)}
        onReply={onReply}
        onReplyAll={onReplyAll}
        onForward={onForward}
      >
        <TranslateBar state={translation} />
      </MessageHeader>

      {showRecipients && <MessageRecipientDetails message={message} />}

      <MessageImageNotices
        showBlockedBar={showBlockedBar}
        showMutedImagesNote={showMutedImagesNote}
        allowImagesLocal={allowImagesLocal}
        hasTrackingPixel={sanitized.hasTrackingPixel}
        onShowImages={() => onAllowImages(message.id)}
        onAlwaysShowImages={handleAlwaysShowImages}
      />

      <TranslationResult state={translation} />

      <div className={useHtmlFrame ? styles.bodyFrame : styles.body}>
        {useHtmlFrame && sanitized.html.trim() ? (
          <SafeHtmlFrame
            html={sanitized.html}
            allowRemoteImages={allowRemoteImages}
          />
        ) : hasText ? (
          <PlainTextBody text={message.textBody} />
        ) : (
          <p className={styles.emptyBody}>{t("reader.emptyBody")}</p>
        )}
      </div>

      {message.attachments.length > 0 && (
        <MessageAttachments
          attachments={message.attachments}
          downloadingAll={downloadingAll}
          onDownloadAll={downloadAll}
        />
      )}

      {canCollapse && !isLatest && (
        <MessagePhoneActions
          message={message}
          onReply={onReply}
          onReplyAll={onReplyAll}
          onForward={onForward}
        />
      )}
    </article>
  );
}
