"use client";

// The scrolling part of the reader: subject, labels and the messages of the conversation.
import { Badge, Button, Icon } from "@/components/ui";
import { MessageView } from "./message-view";
import "./strings";
import styles from "./thread-reader.module.css";
import { Message, Priority, Label } from "@/lib/backend/types";
import { TranslateVars } from "@/lib/i18n";
import { Dispatch, SetStateAction, RefObject } from "react";

export function ReaderMessages({
  isSpam,
  t,
  moveThread,
  handleDelete,
  subject,
  messages,
  priority,
  threadLabels,
  isScheduled,
  cancellingScheduled,
  handleCancelScheduled,
  showEarlier,
  setShowEarlier,
  firstUnread,
  unreadRef,
  userAddresses,
  expansion,
  allowedImages,
  setAllowedImages,
  handleReply,
  handleReplyAll,
  handleForward,
  latestMessage,
}: {
  isSpam: boolean;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  moveThread: (
    targetFolder:
      | "snoozed"
      | "inbox"
      | "sent"
      | "drafts"
      | "scheduled"
      | "archive"
      | "spam"
      | "trash",
    toastKey: string,
    folderLabel?: string | undefined,
  ) => Promise<void>;
  handleDelete: () => void;
  subject: string;
  messages: Message[];
  priority: Priority;
  threadLabels: Label[];
  isScheduled: boolean;
  cancellingScheduled: boolean;
  handleCancelScheduled: () => Promise<void>;
  showEarlier: boolean;
  setShowEarlier: Dispatch<SetStateAction<boolean>>;
  firstUnread: string | null;
  unreadRef: RefObject<HTMLDivElement | null>;
  userAddresses: string[];
  expansion: { expanded: boolean; version: number } | undefined;
  allowedImages: Set<string>;
  setAllowedImages: Dispatch<SetStateAction<Set<string>>>;
  handleReply: (msg: Message) => void;
  handleReplyAll: (msg: Message) => void;
  handleForward: (msg: Message) => void;
  latestMessage: Message;
}) {
  return (
    <div className={styles.scrollBody} data-part="reader-body">
      {isSpam && (
        <div className={styles.spamBanner} role="alert">
          <div className={styles.spamBannerText}>
            <Icon name="alert" size={20} />
            <span>{t("reader.spamBanner")}</span>
          </div>
          <div className={styles.spamBannerActions}>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void moveThread("inbox", "reader.toast.notSpam")}
            >
              {t("reader.notSpam")}
            </Button>
            <Button variant="danger" size="sm" onClick={handleDelete}>
              {t("reader.delete")}
            </Button>
          </div>
        </div>
      )}

      <div className={styles.threadHeader}>
        <h1 className={styles.subject} data-part="reader-subject">{subject}</h1>
        <div className={styles.badges}>
          <Badge tone="neutral">
            {messages.length === 1
              ? t("reader.messageCountOne")
              : t("reader.messageCount", { count: messages.length })}
          </Badge>
          {priority === "high" && (
            <Badge tone="danger">{t("reader.priority.high")}</Badge>
          )}
          {threadLabels.map((lbl) => (
            <Badge key={lbl.id} color={lbl.color}>
              {lbl.name}
            </Badge>
          ))}
        </div>
      </div>

      {isScheduled && (
        <Button
          variant="secondary"
          icon="x"
          loading={cancellingScheduled}
          onClick={() => void handleCancelScheduled()}
        >
          {t("reader.cancelScheduled")}
        </Button>
      )}

      <div className={styles.messages}>
        {messages.map((msg, idx) => {
          const hidden =
            messages.length > 3 &&
            idx > 0 &&
            idx < messages.length - 2 &&
            !showEarlier;
          if (hidden)
            return idx === 1 ? (
              <button
                key="earlier"
                type="button"
                className={styles.earlier}
                onClick={() => setShowEarlier(true)}
              >
                {t("reader.earlierMessages", { count: messages.length - 3 })}
              </button>
            ) : null;
          return (
            <div
              key={msg.id}
              ref={msg.id === firstUnread ? unreadRef : undefined}
            >
              <MessageView
                message={msg}
                defaultExpanded={
                  idx === messages.length - 1 || msg.id === firstUnread
                }
                isLatest={idx === messages.length - 1}
                canCollapse={messages.length > 1}
                userAddresses={userAddresses}
                expansion={expansion}
                allowImagesLocal={allowedImages.has(msg.id)}
                onAllowImages={(id) =>
                  setAllowedImages((prev) => new Set(prev).add(id))
                }
                onReply={handleReply}
                onReplyAll={handleReplyAll}
                onForward={handleForward}
              />
            </div>
          );
        })}
      </div>

      {latestMessage && (
        <div className={styles.desktopReplyBar}>
          <Button
            variant="secondary"
            icon="reply"
            onClick={() => handleReply(latestMessage)}
          >
            {t("reader.reply")}
          </Button>
          <Button
            variant="secondary"
            icon="reply-all"
            onClick={() => handleReplyAll(latestMessage)}
          >
            {t("reader.replyAll")}
          </Button>
          <Button
            variant="secondary"
            icon="forward"
            onClick={() => handleForward(latestMessage)}
          >
            {t("reader.forward")}
          </Button>
        </div>
      )}
    </div>
  );
}
