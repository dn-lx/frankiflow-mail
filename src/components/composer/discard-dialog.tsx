"use client";

// Asks before deleting the draft.
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import styles from "./composer-dialogs.module.css";
import { ConfirmState } from "./composer-form-types";
import type { Dispatch, SetStateAction } from "react";
import type { TranslateVars } from "../../lib/i18n";

export function DiscardDialog({
  confirm,
  setConfirm,
  t,
  discarding,
  discard,
}: {
  confirm: ConfirmState;
  setConfirm: Dispatch<SetStateAction<ConfirmState>>;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  discarding: boolean;
  discard: () => Promise<void>;
}) {
  return (
    <Dialog
      open={confirm?.kind === "discard"}
      onClose={() => setConfirm(null)}
      title={t("composer.discardTitle")}
      description={t("composer.discardText")}
      closeLabel={t("common.close")}
      size="sm"
      footer={
        <div className={styles.dialogActions}>
          <Button onClick={() => setConfirm(null)}>{t("common.cancel")}</Button>
          <Button
            variant="danger"
            loading={discarding}
            onClick={() => void discard()}
          >
            {t("composer.discardConfirm")}
          </Button>
        </div>
      }
    />
  );
}
