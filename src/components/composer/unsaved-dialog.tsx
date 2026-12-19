"use client";

// Asks before closing a draft that could not be saved.
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import styles from "./composer-dialogs.module.css";
import { ConfirmState } from "./composer-form-types";
import type { Dispatch, SetStateAction } from "react";
import type { TranslateVars } from "../../lib/i18n";

export function UnsavedDialog({
  confirm,
  setConfirm,
  t,
  closeWithoutSaving,
}: {
  confirm: ConfirmState;
  setConfirm: Dispatch<SetStateAction<ConfirmState>>;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  closeWithoutSaving: () => void;
}) {
  return (
    <Dialog
      open={confirm?.kind === "closeUnsaved"}
      onClose={() => setConfirm(null)}
      title={t("composer.unsavedTitle")}
      description={t("composer.unsavedText")}
      closeLabel={t("common.close")}
      size="sm"
      footer={
        <div className={styles.dialogActions}>
          <Button onClick={() => setConfirm(null)}>{t("common.cancel")}</Button>
          <Button variant="danger" onClick={closeWithoutSaving}>
            {t("composer.closeWithoutSaving")}
          </Button>
        </div>
      }
    />
  );
}
