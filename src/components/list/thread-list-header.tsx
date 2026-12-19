"use client";

// The top of the list column: select-all and filter, then either the title with
// refresh or the bulk bar. Used by ThreadList.

import { useApp } from "@/components/providers/app-provider";
import { Button, Checkbox, IconButton } from "@/components/ui";
import type { ListFilter } from "@/components/shell/view";
import { BulkBar, type BulkBarProps } from "./bulk-bar";
import { FilterMenu } from "./filter-menu";
import type { ThreadListData } from "./use-thread-list";
import styles from "./thread-list-header.module.css";
import "./strings";

interface ThreadListHeaderProps extends BulkBarProps {
  listId: string;
  data: ThreadListData;
  title: string;
  subtitle?: string;
  filter?: ListFilter;
  onFilterChange: (next: ListFilter | undefined) => void;
  /** Ids of the listed threads. */
  order: string[];
  onSelectionChange: (next: Set<string>) => void;
  showEmptyFolder: boolean;
  onEmptyFolder: () => void;
}

export function ThreadListHeader({
  listId,
  data,
  title,
  subtitle,
  filter,
  onFilterChange,
  order,
  onSelectionChange,
  showEmptyFolder,
  onEmptyFolder,
  ...bulkProps
}: ThreadListHeaderProps) {
  const { t } = useApp();
  const { folder, selectedIds } = bulkProps;
  const allSelected = order.length > 0 && selectedIds.length === order.length;
  const someSelected = selectedIds.length > 0 && !allSelected;
  const toggleAll = () =>
    onSelectionChange(allSelected || someSelected ? new Set() : new Set(order));

  // One element for both states so the select control (and focus on its chevron) survives
  // switching between the title header and the bulk bar.
  const bulkMode = selectedIds.length > 0;
  const showSelect =
    bulkMode || data.status !== "ready" || order.length > 0 || !!filter;

  return (
    <div
      className={[styles.header, bulkMode && styles.bulk]
        .filter(Boolean)
        .join(" ")}
      role={bulkMode ? "toolbar" : undefined}
      aria-label={bulkMode ? t("list.bulkActions") : undefined}
    >
      {showSelect ? (
        <div className={styles.selectSplit}>
          <Checkbox
            className={styles.headerCheck}
            label={t("list.selectAll")}
            hideLabel
            checked={allSelected}
            indeterminate={someSelected}
            disabled={order.length === 0}
            onChange={toggleAll}
          />
          <FilterMenu value={filter} onChange={onFilterChange} />
        </div>
      ) : null}
      {bulkMode ? (
        <BulkBar {...bulkProps} />
      ) : (
        <>
          <div className={styles.titleBlock}>
            <h1 className={styles.title} id={`${listId}-title`}>
              {title}
            </h1>
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
          </div>
          <span className={styles.spacer} />
          {showEmptyFolder && folder === "spam" && (
            <Button
              size="sm"
              variant="ghost"
              className={styles.emptyFolderBtn}
              onClick={onEmptyFolder}
            >
              {t("list.emptySpam")}
            </Button>
          )}
          <IconButton
            icon="refresh"
            label={t("list.refresh")}
            loading={data.refreshing && data.status === "ready"}
            onClick={() => {
              data.refresh().catch(() => undefined);
            }}
          />
        </>
      )}
    </div>
  );
}
