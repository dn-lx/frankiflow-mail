"use client";

// The one-line button of a folded message; clicking it opens the message.
// Used by MessageView.

import type { Ref } from "react";
import { useApp } from "@/components/providers/app-provider";
import { Avatar, Icon } from "@/components/ui";
import type { Message } from "@/lib/backend/types";
import styles from "./collapsed-message.module.css";

interface CollapsedMessageProps {
  message: Message;
  senderLabel: string;
  dateIso: string;
  fullDate: string;
  listTime: string;
  toggleRef: Ref<HTMLButtonElement>;
  onExpand: () => void;
}

export function CollapsedMessage({
  message,
  senderLabel,
  dateIso,
  fullDate,
  listTime,
  toggleRef,
  onExpand,
}: CollapsedMessageProps) {
  const { t } = useApp();
  const previewText = message.preview || t("reader.emptyBody");

  return (
    <button
      type="button"
      ref={toggleRef}
      className={styles.collapsedRow}
      aria-expanded={false}
      aria-label={`${senderLabel} ${previewText} ${listTime} — ${t("reader.expandMessage")}`}
      onClick={onExpand}
    >
      <Avatar
        name={message.from.name}
        address={message.from.address}
        size="sm"
      />
      <span className={styles.collapsedSender}>{senderLabel}</span>
      <span className={styles.collapsedPreview}>{previewText}</span>
      {message.hasAttachments && (
        <span className={styles.collapsedAttach} aria-hidden="true">
          <Icon name="paperclip" size={14} />
        </span>
      )}
      <time
        className={styles.collapsedDate}
        dateTime={dateIso}
        title={fullDate}
      >
        {listTime}
      </time>
      <span className={styles.collapsedChevron} aria-hidden="true">
        <Icon name="chevron-down" size={16} />
      </span>
    </button>
  );
}
