"use client";

// The button bar above an open conversation.
import { SnoozeMenu } from "@/components/list/snooze-menu";
import { IconButton, Menu, MenuItem } from "@/components/ui";
import buttonStyles from "@/components/ui/button.module.css";
import { primaryMoveAction } from "./reader-logic";
import "./strings";
import styles from "./thread-reader.module.css";
import { Label } from "@/lib/backend/types";
import { TranslateVars } from "@/lib/i18n";
import { RefObject } from "react";

export function ReaderToolbar({
  toolbarRef,
  t,
  showBackButton,
  onBack,
  isSnoozed,
  moveThread,
  isTrash,
  handleDelete,
  allInTrashOrSpam,
  isStarred,
  handleToggleStar,
  showSnoozeInline,
  handleSnooze,
  showUnreadInline,
  handleMarkUnread,
  showSpamInline,
  isSpam,
  showMoveAndLabelsInline,
  moveItems,
  labels,
  labelItems,
  moreItems,
}: {
  toolbarRef: RefObject<HTMLDivElement | null>;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  showBackButton: boolean;
  onBack: () => void;
  isSnoozed: boolean;
  moveThread: (
    targetFolder:
      | "snoozed"
      | "inbox"
      | "sent"
      | "drafts"
      | "scheduled"
      | "archive"
      | "spam"
      | "trash",
    toastKey: string,
    folderLabel?: string | undefined,
  ) => Promise<void>;
  isTrash: boolean;
  handleDelete: () => void;
  allInTrashOrSpam: boolean;
  isStarred: boolean;
  handleToggleStar: () => Promise<void>;
  showSnoozeInline: boolean;
  handleSnooze: (isoUntil: string) => Promise<void>;
  showUnreadInline: boolean;
  handleMarkUnread: () => Promise<void>;
  showSpamInline: boolean;
  isSpam: boolean;
  showMoveAndLabelsInline: boolean;
  moveItems: MenuItem[];
  labels: Label[];
  labelItems: MenuItem[];
  moreItems: MenuItem[];
}) {
  return (
    <header
      className={styles.toolbar}
      ref={toolbarRef}
      role="toolbar"
      aria-label={t("reader.toolbar")}
    >
      <div className={styles.toolbarGroup}>
        {showBackButton && (
          <IconButton
            icon="chevron-left"
            label={t("reader.back")}
            onClick={onBack}
          />
        )}
        <IconButton
          icon={isSnoozed ? "inbox" : "archive"}
          label={`${t(isSnoozed ? "reader.moveInbox" : "reader.archive")} (e)`}
          onClick={() => {
            const primary = primaryMoveAction(isSnoozed);
            void moveThread(primary.folder, primary.toastKey);
          }}
        />
        <IconButton
          icon="trash"
          label={
            isTrash
              ? `${t("reader.deleteForever")} (#)`
              : `${t("reader.delete")} (#)`
          }
          onClick={handleDelete}
        />
        {!allInTrashOrSpam && (
          <IconButton
            icon={isStarred ? "star-filled" : "star"}
            label={`${t(isStarred ? "reader.unstar" : "reader.star")} (s)`}
            pressed={isStarred}
            onClick={() => void handleToggleStar()}
          />
        )}
        {showSnoozeInline && (
          <>
            <span className={styles.divider} aria-hidden="true" />
            <SnoozeMenu onPick={(iso) => void handleSnooze(iso)} />
          </>
        )}
        {showUnreadInline && (
          <button
            type="button"
            className={[
              buttonStyles.button,
              buttonStyles.iconButton,
              buttonStyles.ghost,
              buttonStyles.md,
            ].join(" ")}
            aria-label={t("reader.markUnread")}
            title={t("reader.markUnread")}
            onClick={() => void handleMarkUnread()}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="2" y="5" width="20" height="14" rx="2" />
              <path d="m3 6 9 7 9-7" />
              <circle cx="19" cy="5" r="3" fill="currentColor" />
            </svg>
          </button>
        )}
        {showSpamInline && (
          <IconButton
            icon="alert"
            label={t(isSpam ? "reader.notSpam" : "reader.spam")}
            onClick={() =>
              void moveThread(
                isSpam ? "inbox" : "spam",
                isSpam ? "reader.toast.notSpam" : "reader.toast.spam",
              )
            }
          />
        )}
        {showMoveAndLabelsInline && (
          <>
            <span className={styles.divider} aria-hidden="true" />
            <Menu label={t("reader.move")} icon="inbox" items={moveItems} />
            {labels.length > 0 && (
              <Menu label={t("reader.labels")} icon="tag" items={labelItems} />
            )}
          </>
        )}
      </div>
      <div className={styles.toolbarGroup}>
        <Menu label={t("reader.more")} icon="more" items={moreItems} />
      </div>
    </header>
  );
}
