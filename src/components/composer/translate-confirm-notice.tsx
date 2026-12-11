"use client";

// Asks before a translation that would drop formatting.
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import styles from "./composer.module.css";
import type { TranslateVars } from "../../lib/i18n";
import type { Dispatch, SetStateAction } from "react";

export function TranslateConfirmNotice({
  t,
  languageName,
  translateConfirm,
  setTranslateConfirm,
  translating,
  online,
  translateDraft,
}: {
  t: (key: string, vars?: TranslateVars | undefined) => string;
  languageName: (code: string) => string;
  translateConfirm: string;
  setTranslateConfirm: Dispatch<SetStateAction<string | null>>;
  translating: boolean;
  online: boolean;
  translateDraft: (code: string, confirmed?: boolean) => Promise<void>;
}) {
  return (
    <div className={styles.notice} role="alert">
      <Icon name="alert" size={16} />
      <span className={styles.alertText}>
        {t("composer.translate.lossy", {
          language: languageName(translateConfirm),
        })}
      </span>
      <Button size="sm" onClick={() => setTranslateConfirm(null)}>
        {t("common.cancel")}
      </Button>
      <Button
        size="sm"
        variant="primary"
        disabled={translating || !online}
        onClick={() => void translateDraft(translateConfirm, true)}
      >
        {t("composer.translate.confirm")}
      </Button>
    </div>
  );
}
