"use client";

// The phone navigation at the bottom: inbox, search, compose and folders. Used by
// AppShell.

import Link from "next/link";
import type { Ref } from "react";
import { useApp } from "@/components/providers/app-provider";
import { Icon } from "@/components/ui";
import type { MailView, ViewPatch } from "./view";
import styles from "./bottom-bar.module.css";
import "./strings";

interface BottomBarProps {
  view: MailView;
  hrefFor: (patch: ViewPatch) => string;
  inboxUnread: number;
  inert: boolean;
  onSearch: () => void;
  onCompose: () => void;
  drawerOpen: boolean;
  onOpenFolders: () => void;
  foldersButtonRef: Ref<HTMLButtonElement>;
}

export function BottomBar({
  view,
  hrefFor,
  inboxUnread,
  inert,
  onSearch,
  onCompose,
  drawerOpen,
  onOpenFolders,
  foldersButtonRef,
}: BottomBarProps) {
  const { t } = useApp();
  return (
    <nav
      className={styles.bottomBar}
      aria-label={t("shell.bottomNav")}
      inert={inert}
    >
      <Link
        prefetch={false}
        href={hrefFor({
          folder: "inbox",
          labelId: null,
          search: null,
          threadId: null,
        })}
        className={styles.bottomItem}
        aria-current={
          view.folder === "inbox" && !view.labelId && !view.search
            ? "page"
            : undefined
        }
      >
        <span className={styles.bottomIcon}>
          <Icon name="inbox" size={24} />
          {inboxUnread > 0 && (
            <span className={styles.bottomBadge} aria-hidden="true">
              {inboxUnread > 99 ? "99+" : inboxUnread}
            </span>
          )}
        </span>
        <span>{t("folder.inbox")}</span>
        {inboxUnread > 0 && (
          <span className="sr-only">
            , {t("shell.unreadCount", { count: inboxUnread })}
          </span>
        )}
      </Link>
      <button
        type="button"
        className={styles.bottomItem}
        aria-current={view.search ? "page" : undefined}
        onClick={onSearch}
      >
        <span className={styles.bottomIcon}>
          <Icon name="search" size={24} />
        </span>
        <span>{t("shell.search")}</span>
      </button>
      <button
        type="button"
        className={[styles.bottomItem, styles.bottomCompose].join(" ")}
        onClick={onCompose}
      >
        <span className={styles.bottomComposeIcon}>
          <Icon name="edit" size={24} />
        </span>
        <span>{t("shell.compose")}</span>
      </button>
      <button
        ref={foldersButtonRef}
        type="button"
        className={styles.bottomItem}
        aria-expanded={drawerOpen}
        aria-controls="mail-sidebar"
        onClick={onOpenFolders}
      >
        <span className={styles.bottomIcon}>
          <Icon name="menu" size={24} />
        </span>
        <span>
          {t("shell.folders")}
          <span className="sr-only"> – {t("shell.openMenu")}</span>
        </span>
      </button>
    </nav>
  );
}
