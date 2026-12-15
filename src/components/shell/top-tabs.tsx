"use client";

// Evening on desktop: the first folders as tabs along the top, with compose and
// settings on the right. "More" opens the full sidebar as a drawer.

import Link from "next/link";
import type { Ref } from "react";
import { useApp } from "@/components/providers/app-provider";
import { Icon } from "@/components/ui";
import type { Counts } from "./hooks";
import { NAV_FOLDERS, type MailView, type ViewPatch } from "./view";
import styles from "./top-tabs.module.css";
import "./strings";

const TAB_FOLDERS = NAV_FOLDERS.slice(0, 6);

export interface TopTabsProps {
  view: MailView;
  counts: Counts;
  hrefFor: (patch: ViewPatch) => string;
  onCompose: () => void;
  onOpenMenu: () => void;
  menuOpen: boolean;
  menuButtonRef: Ref<HTMLButtonElement>;
  inert: boolean;
}

export function TopTabs({
  view,
  counts,
  hrefFor,
  onCompose,
  onOpenMenu,
  menuOpen,
  menuButtonRef,
  inert,
}: TopTabsProps) {
  const { t } = useApp();
  const activeFolder = view.labelId ? null : view.folder;
  return (
    <div className={styles.header} inert={inert}>
      <img src="/icon.svg" alt="" width={36} height={36} className={styles.logo} />
      <nav aria-label={t("shell.quickBar")} className={styles.nav}>
        <ul role="list" className={styles.list}>
          {TAB_FOLDERS.map((f) => {
            const n = counts[f] ?? 0;
            const showCount = n > 0 && f !== "drafts" && f !== "scheduled";
            return (
              <li key={f}>
                <Link
                  prefetch={false}
                  href={hrefFor({ folder: f, labelId: null, search: null, threadId: null })}
                  className={styles.tab}
                  aria-current={activeFolder === f ? "page" : undefined}
                >
                  {t(`folder.${f}`)}
                  {showCount && (
                    <>
                      <span className={styles.count} aria-hidden="true">
                        {n > 99 ? "99+" : n}
                      </span>
                      <span className="sr-only">
                        , {t("shell.unreadCount", { count: n })}
                      </span>
                    </>
                  )}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              ref={menuButtonRef}
              type="button"
              className={styles.tab}
              aria-label={t("shell.openMenu")}
              aria-expanded={menuOpen}
              aria-controls="mail-sidebar"
              onClick={onOpenMenu}
            >
              {t("shell.more")}
              <Icon name="chevron-down" size={16} />
            </button>
          </li>
        </ul>
      </nav>
      <div className={styles.right}>
        <button type="button" className={styles.compose} onClick={onCompose} aria-keyshortcuts="c">
          <Icon name="edit" size={18} />
          {t("shell.compose")}
        </button>
        <Link prefetch={false} href="/settings/" className={styles.settings} aria-label={t("shell.settings")} title={t("shell.settings")}>
          <Icon name="settings" size={22} />
        </Link>
      </div>
    </div>
  );
}
