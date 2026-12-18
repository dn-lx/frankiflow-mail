"use client";

// Taunus green on desktop: a dark rail with compose, the folders and settings.
// "More" opens the full sidebar (labels, mailboxes, account) as a drawer.

import Link from "next/link";
import type { Ref } from "react";
import { useApp } from "@/components/providers/app-provider";
import { Icon } from "@/components/ui";
import type { Counts } from "./hooks";
import { FOLDER_ICONS, NAV_FOLDERS, type MailView, type ViewPatch } from "./view";
import styles from "./rail.module.css";
import "./strings";

export interface RailProps {
  view: MailView;
  counts: Counts;
  hrefFor: (patch: ViewPatch) => string;
  onCompose: () => void;
  onOpenMenu: () => void;
  menuOpen: boolean;
  menuButtonRef: Ref<HTMLButtonElement>;
  inert: boolean;
}

export function Rail({
  view,
  counts,
  hrefFor,
  onCompose,
  onOpenMenu,
  menuOpen,
  menuButtonRef,
  inert,
}: RailProps) {
  const { t } = useApp();
  const activeFolder = view.labelId ? null : view.folder;
  return (
    <div className={styles.rail} inert={inert}>
      <img src="/icon.svg" alt="" width={40} height={40} className={styles.logo} />
      <button
        type="button"
        className={styles.compose}
        onClick={onCompose}
        aria-keyshortcuts="c"
      >
        <Icon name="edit" size={22} />
        <span className={styles.text}>{t("shell.compose")}</span>
      </button>
      <nav aria-label={t("shell.quickBar")} className={styles.nav}>
        <ul role="list" className={styles.list}>
          {NAV_FOLDERS.map((f) => {
            const n = counts[f] ?? 0;
            const showCount = n > 0 && f !== "drafts" && f !== "scheduled";
            const current = activeFolder === f;
            return (
              <li key={f}>
                <Link
                  prefetch={false}
                  href={hrefFor({ folder: f, labelId: null, search: null, threadId: null })}
                  className={styles.item}
                  aria-current={current ? "page" : undefined}
                >
                  <span className={styles.icon}>
                    <Icon name={FOLDER_ICONS[f]} size={22} />
                    {showCount && (
                      <span className={styles.badge} aria-hidden="true">
                        {n > 99 ? "99+" : n}
                      </span>
                    )}
                  </span>
                  <span className={styles.text}>{t(`folder.${f}`)}</span>
                  {showCount && (
                    <span className="sr-only">
                      , {t("shell.unreadCount", { count: n })}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className={styles.bottom}>
        <button
          ref={menuButtonRef}
          type="button"
          className={styles.item}
          aria-label={t("shell.openMenu")}
          aria-expanded={menuOpen}
          aria-controls="mail-sidebar"
          onClick={onOpenMenu}
        >
          <span className={styles.icon}>
            <Icon name="menu" size={22} />
          </span>
          <span className={styles.text}>{t("shell.more")}</span>
        </button>
        <Link prefetch={false} href="/settings/" className={styles.item}>
          <span className={styles.icon}>
            <Icon name="settings" size={22} />
          </span>
          <span className={styles.text}>{t("shell.settings")}</span>
        </Link>
      </div>
    </div>
  );
}
