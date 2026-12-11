"use client";

// Reply buttons fixed to the bottom of the screen on phones.
import { Icon } from "@/components/ui";
import "./strings";
import styles from "./thread-reader.module.css";
import { Message } from "@/lib/backend/types";
import { TranslateVars } from "@/lib/i18n";

export function PhoneReplyBar({
  t,
  handleReply,
  latestMessage,
  handleReplyAll,
  handleForward,
}: {
  t: (key: string, vars?: TranslateVars | undefined) => string;
  handleReply: (msg: Message) => void;
  latestMessage: Message;
  handleReplyAll: (msg: Message) => void;
  handleForward: (msg: Message) => void;
}) {
  return (
    <div
      className={styles.phoneBottomBar}
      role="toolbar"
      aria-label={t("reader.replyToolbar")}
    >
      <button
        type="button"
        className={styles.phoneAction}
        aria-label={t("reader.reply")}
        onClick={() => handleReply(latestMessage)}
      >
        <Icon name="reply" size={20} />
        <span className={styles.phoneActionLabel}>{t("reader.reply")}</span>
      </button>
      <button
        type="button"
        className={styles.phoneAction}
        aria-label={t("reader.replyAll")}
        onClick={() => handleReplyAll(latestMessage)}
      >
        <Icon name="reply-all" size={20} />
        <span className={styles.phoneActionLabel}>
          {t("reader.replyAllShort")}
        </span>
      </button>
      <button
        type="button"
        className={styles.phoneAction}
        aria-label={t("reader.forward")}
        onClick={() => handleForward(latestMessage)}
      >
        <Icon name="forward" size={20} />
        <span className={styles.phoneActionLabel}>{t("reader.forward")}</span>
      </button>
    </div>
  );
}
