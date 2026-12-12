"use client";

// What the list shows when there is nothing in it: nothing matches the filter, or
// the folder, label or search is empty. Used by ThreadListBody.

import { useApp } from "@/components/providers/app-provider";
import { Button, EmptyState, type IconName } from "@/components/ui";
import type { ListFilter } from "@/components/shell/view";
import type { Folder } from "@/lib/backend/types";
import type { ThreadListData } from "./use-thread-list";
import styles from "./thread-list.module.css";
import "./strings";

export interface ThreadListEmptyProps {
  data: ThreadListData;
  folder: Folder;
  labelId?: string;
  search?: string;
  filter?: ListFilter;
  onClearSearch: () => void;
  onClearFilter: () => void;
}

const EMPTY_ICONS: Partial<Record<Folder | "search" | "label", IconName>> = {
  search: "search",
  label: "tag",
  all: "list",
  starred: "star",
  snoozed: "alarm",
  sent: "send",
  drafts: "file",
  scheduled: "clock",
  archive: "archive",
  spam: "alert",
  trash: "trash",
};

export function ThreadListEmpty({
  data,
  folder,
  labelId,
  search,
  filter,
  onClearSearch,
  onClearFilter,
}: ThreadListEmptyProps) {
  const { t } = useApp();
  const { hasMore, loadingMore, loadMore } = data;

  if (filter) {
    const icon: IconName = filter === "starred" ? "star" : "inbox";
    return (
      <EmptyState
        icon={icon}
        title={t(`list.empty.filter.${filter}.title`)}
        text={t("list.empty.filter.text")}
        action={
          <div className={styles.emptyActions}>
            {hasMore && (
              <Button icon="refresh" loading={loadingMore} onClick={loadMore}>
                {t("list.loadMore")}
              </Button>
            )}
            <Button icon="x" onClick={onClearFilter}>
              {t("list.clearFilter")}
            </Button>
          </div>
        }
      />
    );
  }

  let kind: Folder | "search" | "label" = folder;
  if (search) kind = "search";
  else if (labelId) kind = "label";
  return (
    <EmptyState
      icon={EMPTY_ICONS[kind] ?? "inbox"}
      title={t(`list.empty.${kind}.title`)}
      text={t(`list.empty.${kind}.text`, { query: search ?? "" })}
      action={
        search ? (
          <Button icon="x" onClick={onClearSearch}>
            {t("search.clear")}
          </Button>
        ) : undefined
      }
    />
  );
}
