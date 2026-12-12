"use client";

// What the list header shows while threads are selected: the count and the actions
// for all of them. Used by ThreadListHeader.

import { useApp } from "@/components/providers/app-provider";
import { IconButton, Menu } from "@/components/ui";
import type { Folder, Label, ThreadSummary } from "@/lib/backend/types";
import { bulkMenuItems } from "./bulk-menu-items";
import { bulkSelectionState, isDeleteForever, primaryActionFor } from "./logic";
import { runPrimaryAction } from "./run-primary-action";
import type { ThreadActions } from "./use-thread-actions";
import styles from "./thread-list-header.module.css";
import "./strings";

export interface BulkBarProps {
  folder: Folder;
  labels: Label[];
  actions: ThreadActions;
  selectedIds: string[];
  selectedThreads: ThreadSummary[];
  onClear: () => void;
  onDeleteForever: (ids: string[]) => void;
}

export function BulkBar({
  folder,
  labels,
  actions,
  selectedIds,
  selectedThreads,
  onClear,
  onDeleteForever,
}: BulkBarProps) {
  const { backend, t } = useApp();
  const mode = backend.mode;

  const bulk = (fn: (ids: string[]) => void) => () => {
    const ids = selectedIds;
    onClear();
    fn(ids);
  };

  const primary = primaryActionFor(folder, mode);
  const { anyUnread } = bulkSelectionState(selectedThreads);
  const moreItems = bulkMenuItems({
    folder,
    mode,
    labels,
    selectedIds,
    selectedThreads,
    actions,
    t,
    bulk,
    clear: onClear,
  });

  return (
    <>
      <span className={styles.bulkCount} aria-live="polite">
        <span className={styles.bulkCountLong}>
          {t("list.selected", { count: selectedIds.length })}
        </span>
        <span className={styles.bulkCountShort} aria-hidden="true">
          {selectedIds.length}
        </span>
      </span>
      <span className={styles.spacer} />
      <div className={styles.bulkActions}>
        {primary && (
          <IconButton
            icon={primary.icon}
            label={t(primary.labelKey, { folder: t("folder.inbox") })}
            onClick={bulk((ids) =>
              runPrimaryAction(actions, folder, primary, ids),
            )}
          />
        )}
        <IconButton
          icon="trash"
          label={
            isDeleteForever(folder) ? t("list.deleteForever") : t("list.delete")
          }
          onClick={() => {
            if (isDeleteForever(folder)) onDeleteForever(selectedIds);
            else bulk((ids) => actions.trash(ids))();
          }}
        />
        <IconButton
          icon={anyUnread ? "check" : "inbox"}
          label={anyUnread ? t("list.markRead") : t("list.markUnread")}
          onClick={bulk((ids) => actions.setRead(ids, anyUnread))}
        />
        <Menu label={t("common.more")} items={moreItems} />
      </div>
    </>
  );
}
