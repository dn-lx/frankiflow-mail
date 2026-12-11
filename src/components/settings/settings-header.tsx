"use client";

// Title of the settings screen, the way back to mail and the saved / unsaved marker.
import Link from "next/link";
import { Badge, Icon } from "@/components/ui";
import "./strings";
import styles from "./settings-view.module.css";
import type { MouseEvent } from "react";
import type { TranslateVars } from "../../lib/i18n";

export function SettingsHeader({
  handleNavigateClick,
  t,
  hasUnsavedChanges,
  savedFlash,
}: {
  handleNavigateClick: (e: MouseEvent<HTMLAnchorElement>, href: string) => void;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  hasUnsavedChanges: boolean;
  savedFlash: boolean;
}) {
  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <div className={styles.topRow}>
          <Link
            prefetch={false}
            href="/mail/"
            className={styles.backLink}
            onClick={(e) => handleNavigateClick(e, "/mail/")}
          >
            ← {t("settings.backToMail")}
          </Link>
          {hasUnsavedChanges ? (
            <Badge tone="warning">{t("settings.unsavedBadge")}</Badge>
          ) : (
            savedFlash && (
              // Visual only: the toast already announces the save to screen readers.
              <span className={styles.savedStatus} aria-hidden="true">
                <Icon name="check" size={14} />
                {t("settings.savedShort")}
              </span>
            )
          )}
        </div>
        <div className={styles.titleBlock}>
          <h1 className={styles.title}>{t("settings.title")}</h1>
          <p className={styles.subtitle}>{t("settings.subtitle")}</p>
        </div>
      </div>
    </header>
  );
}
