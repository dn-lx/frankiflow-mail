"use client";

// Top of an open message: sender, date, reply buttons and the recipient toggle.
// Used by MessageView; the translate row is passed in as children.

import type { ReactNode, Ref } from "react";
import { useApp } from "@/components/providers/app-provider";
import { Avatar, Icon, IconButton } from "@/components/ui";
import type { Message } from "@/lib/backend/types";
import styles from "./message-header.module.css";

interface MessageHeaderProps {
  message: Message;
  senderLabel: string;
  dateIso: string;
  fullDate: string;
  listTime: string;
  recipientSummary: string;
  showRecipients: boolean;
  canCollapse: boolean;
  toggleRef: Ref<HTMLButtonElement>;
  onCollapse: () => void;
  onToggleRecipients: () => void;
  onReply: (message: Message) => void;
  onReplyAll: (message: Message) => void;
  onForward: (message: Message) => void;
  children: ReactNode;
}

export function MessageHeader({
  message,
  senderLabel,
  dateIso,
  fullDate,
  listTime,
  recipientSummary,
  showRecipients,
  canCollapse,
  toggleRef,
  onCollapse,
  onToggleRecipients,
  onReply,
  onReplyAll,
  onForward,
  children,
}: MessageHeaderProps) {
  const { t } = useApp();

  return (
    <header className={styles.header}>
      <div className={styles.headerTop}>
        <div className={styles.avatarWrap}>
          <Avatar
            name={message.from.name}
            address={message.from.address}
            size="md"
          />
        </div>
        <div className={styles.headerContent}>
          <div className={styles.headerFirstRow}>
            {canCollapse ? (
              <button
                type="button"
                ref={toggleRef}
                className={styles.senderCollapseButton}
                aria-expanded={true}
                aria-label={`${senderLabel} ${message.from.name ? `<${message.from.address}> ` : ""}— ${t("reader.collapseMessage")}`}
                onClick={onCollapse}
              >
                <span className={styles.senderName}>{senderLabel}</span>
                {message.from.name && (
                  <span className={styles.senderAddress}>
                    &lt;{message.from.address}&gt;
                  </span>
                )}
              </button>
            ) : (
              <div className={styles.senderLine}>
                <span className={styles.senderName}>{senderLabel}</span>
                {message.from.name && (
                  <span className={styles.senderAddress}>
                    &lt;{message.from.address}&gt;
                  </span>
                )}
              </div>
            )}

            <div className={styles.headerRight}>
              <div className={styles.dateBlock}>
                <time dateTime={dateIso} title={fullDate}>
                  {listTime}
                </time>
              </div>
              <div className={styles.headerActions}>
                <IconButton
                  icon="reply"
                  label={`${t("reader.reply")} (r)`}
                  size="sm"
                  onClick={() => onReply(message)}
                />
                <IconButton
                  icon="reply-all"
                  label={`${t("reader.replyAll")} (a)`}
                  size="sm"
                  onClick={() => onReplyAll(message)}
                />
                <IconButton
                  icon="forward"
                  label={`${t("reader.forward")} (f)`}
                  size="sm"
                  onClick={() => onForward(message)}
                />
              </div>
            </div>
          </div>

          {(recipientSummary || message.bcc.length > 0) && (
            <div className={styles.recipientLine}>
              <button
                type="button"
                className={styles.recipientToggle}
                aria-expanded={showRecipients}
                aria-label={`${recipientSummary} — ${t(showRecipients ? "reader.hideDetails" : "reader.showDetails")}`}
                onClick={onToggleRecipients}
              >
                <span>{recipientSummary || t("reader.showDetails")}</span>
                <Icon
                  name="chevron-down"
                  size={14}
                  className={showRecipients ? styles.chevronOpen : undefined}
                />
              </button>
            </div>
          )}

          <div className={styles.phoneDateLine}>
            <time dateTime={dateIso} title={fullDate}>
              {listTime}
            </time>
          </div>
        </div>
      </div>
      {children}
    </header>
  );
}
