"use client";

// The full From / To / Cc / Bcc list of an open message.
// Used by MessageView when the recipient line is opened.

import { useApp } from "@/components/providers/app-provider";
import type { Message } from "@/lib/backend/types";
import styles from "./message-notices.module.css";

export function MessageRecipientDetails({ message }: { message: Message }) {
  const { t } = useApp();

  return (
    <div className={styles.recipientDetails}>
      {message.from.address && (
        <div className={styles.detailRow}>
          <span className={styles.detailLabel}>{t("reader.print.from")}</span>
          <span className={styles.detailValue}>
            {message.from.name
              ? `${message.from.name} <${message.from.address}>`
              : message.from.address}
          </span>
        </div>
      )}
      {message.to.length > 0 && (
        <div className={styles.detailRow}>
          <span className={styles.detailLabel}>{t("reader.toFull")}</span>
          <span className={styles.detailValue}>{message.to.join(", ")}</span>
        </div>
      )}
      {message.cc.length > 0 && (
        <div className={styles.detailRow}>
          <span className={styles.detailLabel}>{t("reader.ccPrefix")}</span>
          <span className={styles.detailValue}>{message.cc.join(", ")}</span>
        </div>
      )}
      {message.bcc.length > 0 && (
        <div className={styles.detailRow}>
          <span className={styles.detailLabel}>{t("reader.bccPrefix")}</span>
          <span className={styles.detailValue}>{message.bcc.join(", ")}</span>
        </div>
      )}
    </div>
  );
}
