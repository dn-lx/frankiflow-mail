"use client";

// The small "saving / saved / translating" text in the footer.
import { type ReactNode } from "react";
import { Icon } from "../ui/icon";
import { Spinner } from "../ui/spinner";
import styles from "./composer-footer.module.css";
import type { TranslateVars } from "../../lib/i18n";
import type { SaveStatus } from "./composer-form-types";
import type { RefObject } from "react";

export function useStatusNode({
  translating,
  t,
  status,
  runSaveRef,
}: {
  translating: boolean;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  status: SaveStatus;
  runSaveRef: RefObject<() => Promise<boolean>>;
}) {
  let statusNode: ReactNode = null;
  if (translating)
    statusNode = (
      <span className={styles.statusBusy}>
        <Spinner size="sm" />
        {t("composer.translate.running")}
      </span>
    );
  else if (status === "saving") statusNode = t("composer.status.saving");
  else if (status === "saved") statusNode = t("composer.status.saved");
  else if (status === "error")
    statusNode = (
      <button
        type="button"
        className={styles.statusRetry}
        onClick={() => void runSaveRef.current()}
      >
        <Icon name="alert" size={14} />
        {t("composer.status.error")}
      </button>
    );

  return {
    statusNode,
  };
}
