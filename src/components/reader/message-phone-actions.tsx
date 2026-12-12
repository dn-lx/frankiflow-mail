"use client";

// Reply / reply all / forward under an older message; only visible on phones.
// Used by MessageView.

import { useApp } from "@/components/providers/app-provider";
import { Icon } from "@/components/ui";
import type { Message } from "@/lib/backend/types";
import styles from "./message-view.module.css";

interface MessagePhoneActionsProps {
  message: Message;
  onReply: (message: Message) => void;
  onReplyAll: (message: Message) => void;
  onForward: (message: Message) => void;
}

export function MessagePhoneActions({
  message,
  onReply,
  onReplyAll,
  onForward,
}: MessagePhoneActionsProps) {
  const { t } = useApp();

  return (
    <div className={styles.phoneMessageFooterActions}>
      <button
        type="button"
        className={styles.phoneMessageActionBtn}
        onClick={() => onReply(message)}
      >
        <Icon name="reply" size={16} />
        <span>{t("reader.reply")}</span>
      </button>
      <button
        type="button"
        className={styles.phoneMessageActionBtn}
        onClick={() => onReplyAll(message)}
      >
        <Icon name="reply-all" size={16} />
        <span>{t("reader.replyAllShort")}</span>
      </button>
      <button
        type="button"
        className={styles.phoneMessageActionBtn}
        onClick={() => onForward(message)}
      >
        <Icon name="forward" size={16} />
        <span>{t("reader.forward")}</span>
      </button>
    </div>
  );
}
