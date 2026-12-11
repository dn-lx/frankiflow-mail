"use client";

// Says a translation was skipped because the text changed.
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import { IconButton } from "../ui/icon-button";
import styles from "./composer.module.css";
import type { TranslateVars } from "../../lib/i18n";
import type { Dispatch, SetStateAction } from "react";

export function TranslateConflictNotice({
  t,
  translating,
  online,
  translateDraft,
  translateConflict,
  setTranslateConflict,
}: {
  t: (key: string, vars?: TranslateVars | undefined) => string;
  translating: boolean;
  online: boolean;
  translateDraft: (code: string, confirmed?: boolean) => Promise<void>;
  translateConflict: string;
  setTranslateConflict: Dispatch<SetStateAction<string | null>>;
}) {
  return (
    <div className={styles.notice} role="status">
      <Icon name="alert" size={16} />
      <span className={styles.alertText}>
        {t("composer.translate.changed")}
      </span>
      <Button
        size="sm"
        icon="refresh"
        disabled={translating || !online}
        onClick={() => void translateDraft(translateConflict)}
      >
        {t("common.retry")}
      </Button>
      <IconButton
        icon="x"
        size="sm"
        label={t("common.close")}
        onClick={() => setTranslateConflict(null)}
      />
    </div>
  );
}
