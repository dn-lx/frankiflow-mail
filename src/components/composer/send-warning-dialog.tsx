"use client";

// Asks before sending a message with no subject or a missing attachment.
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import styles from "./composer-dialogs.module.css";
import { ConfirmState } from "./composer-form-types";
import type { Dispatch, SetStateAction } from "react";
import type { TranslateVars } from "../../lib/i18n";

export function SendWarningDialog({
  confirm,
  setConfirm,
  t,
  startSend,
}: {
  confirm: ConfirmState;
  setConfirm: Dispatch<SetStateAction<ConfirmState>>;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  startSend: (
    scheduledAt?: string | undefined,
    skipWarnings?: boolean,
  ) => Promise<void>;
}) {
  return (
    <Dialog
      open={confirm?.kind === "warn"}
      onClose={() => setConfirm(null)}
      title={t("composer.warnTitle")}
      closeLabel={t("common.close")}
      footer={
        // Desktop: side by side, right aligned (primary on the right).
        // Phones: full width, stacked, primary first (see .dialogActions).
        <div className={styles.dialogActions}>
          <Button onClick={() => setConfirm(null)}>
            {t("composer.warnBack")}
          </Button>
          <Button
            variant="primary"
            icon="send"
            onClick={() => {
              const scheduledAt =
                confirm?.kind === "warn" ? confirm.scheduledAt : undefined;
              setConfirm(null);
              void startSend(scheduledAt, true);
            }}
          >
            {t("composer.warnSend")}
          </Button>
        </div>
      }
    >
      {confirm?.kind === "warn" && (
        <ul className={styles.warnList}>
          {confirm.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
