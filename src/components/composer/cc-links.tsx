"use client";

// The small buttons that reveal the Cc and Bcc fields.
import { type RecipientInputHandle } from "./recipient-input";
import type { ComposeAttachment, Recipient } from "./types";
import styles from "./recipient-input.module.css";
import type { TranslateVars } from "../../lib/i18n";
import type { Dispatch, SetStateAction, RefObject } from "react";

export function CcLinks({
  showCc,
  t,
  patchState,
  setShowCc,
  ccHandle,
  showBcc,
  setShowBcc,
  bccHandle,
}: {
  showCc: boolean;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  patchState: (
    patch: Partial<{
      mailboxId: string;
      to: Recipient[];
      cc: Recipient[];
      bcc: Recipient[];
      showCc: boolean;
      showBcc: boolean;
      subject: string;
      attachments: ComposeAttachment[];
    }>,
  ) => void;
  setShowCc: Dispatch<SetStateAction<boolean>>;
  ccHandle: RefObject<RecipientInputHandle | null>;
  showBcc: boolean;
  setShowBcc: Dispatch<SetStateAction<boolean>>;
  bccHandle: RefObject<RecipientInputHandle | null>;
}) {
  return (
    <span className={styles.ccLinks}>
      {!showCc && (
        <button
          type="button"
          className={styles.linkButton}
          aria-label={t("composer.addCc")}
          onClick={() => {
            patchState({ showCc: true });
            setShowCc(true);
            window.requestAnimationFrame(() => ccHandle.current?.focus());
          }}
        >
          Cc
        </button>
      )}
      {!showBcc && (
        <button
          type="button"
          className={styles.linkButton}
          aria-label={t("composer.addBcc")}
          onClick={() => {
            patchState({ showBcc: true });
            setShowBcc(true);
            window.requestAnimationFrame(() => bccHandle.current?.focus());
          }}
        >
          Bcc
        </button>
      )}
    </span>
  );
}
