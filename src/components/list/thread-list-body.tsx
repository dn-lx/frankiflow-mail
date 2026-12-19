"use client";

// The scrolling content of the list: loading skeleton, error, empty state or the
// rows with their "load more" footer. Used by ThreadList.

import type { ReactNode, RefObject } from "react";
import { useApp } from "@/components/providers/app-provider";
import { Button, EmptyState, Skeleton } from "@/components/ui";
import {
  ThreadListEmpty,
  type ThreadListEmptyProps,
} from "./thread-list-empty";
import styles from "./thread-list.module.css";
import "./strings";

const SKELETON_ROWS = 8;

interface ThreadListBodyProps extends ThreadListEmptyProps {
  listId: string;
  title: string;
  /** Number of threads shown after the client filter. */
  shownCount: number;
  hasSelection: boolean;
  sentinelRef: RefObject<HTMLLIElement | null>;
  /** The thread rows. */
  children: ReactNode;
}

export function ThreadListBody({
  listId,
  title,
  shownCount,
  hasSelection,
  sentinelRef,
  children,
  ...emptyProps
}: ThreadListBodyProps) {
  const { settings, t, online } = useApp();
  const { data } = emptyProps;
  const compact = settings.density === "compact";

  if (data.status === "loading") {
    return (
      <div className={styles.skeletons} aria-busy="true">
        <span className="sr-only" role="status">
          {t("list.loading")}
        </span>
        {Array.from({ length: SKELETON_ROWS }, (_, i) => (
          <div key={i} className={styles.skeletonRow} aria-hidden="true">
            <Skeleton circle width={compact ? 28 : 36} />
            <div className={styles.skeletonText}>
              <Skeleton width={`${50 + ((i * 17) % 35)}%`} height={14} />
              <Skeleton width={`${70 + ((i * 11) % 25)}%`} height={14} />
              <Skeleton width="90%" height={12} />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (data.status === "error") {
    return (
      <div role="alert">
        <EmptyState
          icon="alert"
          title={online ? t("list.errorTitle") : t("list.offlineTitle")}
          text={online ? data.error : t("list.offlineText")}
          action={
            <Button variant="primary" icon="refresh" onClick={data.retry}>
              {t("common.retry")}
            </Button>
          }
        />
      </div>
    );
  }
  if (shownCount === 0) return <ThreadListEmpty {...emptyProps} />;
  return (
    <ul
      role="list"
      className={styles.rows}
      aria-labelledby={hasSelection ? undefined : `${listId}-title`}
      aria-label={hasSelection ? title : undefined}
    >
      {children}
      <li ref={sentinelRef} className={styles.footer}>
        <ListFooter data={data} shownCount={shownCount} />
      </li>
    </ul>
  );
}

// Loading note, "load more" button or, for longer lists, the end mark.
function ListFooter({
  data,
  shownCount,
}: Pick<ThreadListBodyProps, "data" | "shownCount">) {
  const { t } = useApp();
  const { hasMore, loadingMore, loadMoreFailed, loadMore } = data;
  if (loadingMore) return <span role="status">{t("list.loadingMore")}</span>;
  if (loadMoreFailed) {
    return (
      <Button size="sm" icon="refresh" onClick={loadMore}>
        {t("list.loadMore")}
      </Button>
    );
  }
  if (hasMore) {
    return (
      <Button size="sm" variant="ghost" onClick={loadMore}>
        {t("list.loadMore")}
      </Button>
    );
  }
  if (shownCount > 10)
    return <span className={styles.end}>{t("list.end")}</span>;
  return null;
}
