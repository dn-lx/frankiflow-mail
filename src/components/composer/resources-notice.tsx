"use client";

// Says that signatures or templates could not be loaded.
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";
import styles from "./composer.module.css";
import type { TranslateVars } from "../../lib/i18n";
import type { Resources } from "./composer-window";

export function ResourcesNotice({
  t,
  resources,
  onReloadResources,
}: {
  t: (key: string, vars?: TranslateVars | undefined) => string;
  resources: Resources;
  onReloadResources: () => void;
}) {
  return (
    <div className={styles.notice} role="status">
      <Icon name="alert" size={16} />
      <span className={styles.alertText}>
        {t(
          resources.failed!.length > 1
            ? "composer.resources.failedBoth"
            : resources.failed![0] === "signatures"
              ? "composer.resources.failedSignatures"
              : "composer.resources.failedTemplates",
        )}
      </span>
      <Button
        size="sm"
        icon="refresh"
        loading={resources.status === "loading"}
        onClick={onReloadResources}
      >
        {t("common.retry")}
      </Button>
    </div>
  );
}
