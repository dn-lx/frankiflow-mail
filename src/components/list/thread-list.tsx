"use client";

// The middle column: the list of conversations with its toolbar, selection boxes,
// filters and "load more". The data comes from useThreadList and the actions from
// useThreadActions, both set up in AppShell.

import {
  useCallback,
  useId,
  useMemo,
  useState,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import { Fragment } from "react";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui";
import type { Folder, Label, ThreadSummary } from "@/lib/backend/types";
import { showsRecipients, type OwnIdentity } from "@/lib/mail/threads";
import { matchesListFilter, type ListFilter } from "@/components/shell/view";
import { canEmptyFolder } from "./logic";
import { NotificationBanner } from "./notification-banner";
import { recipientsFor } from "./recipients";
import { ThreadListBody } from "./thread-list-body";
import { DeleteForeverDialog, EmptyFolderDialog } from "./thread-list-dialogs";
import { ThreadListHeader } from "./thread-list-header";
import { ThreadRow } from "./thread-row";
import { useEmptyFolder } from "./use-empty-folder";
import { useListEffects } from "./use-list-effects";
import { useRowCallbacks } from "./use-row-callbacks";
import type { ThreadActions } from "./use-thread-actions";
import type { ThreadListData } from "./use-thread-list";
import styles from "./thread-list.module.css";
import "./strings";

export { focusThreadRow } from "./focus-thread-row";

export interface ThreadListProps {
  id?: string;
  data: ThreadListData;
  actions: ThreadActions;
  folder: Folder;
  labelId?: string;
  search?: string;
  filter?: ListFilter;
  /** Heading shown above the list (folder, label or "Search results"). */
  title: string;
  /** Second line under the title, e.g. the selected mailbox. */
  subtitle?: string;
  labels: Label[];
  /** Link to the list of one label (null = no label); used by the label chips. */
  labelHrefFor?: (labelId: string | null) => string;
  /** The user's own mailboxes (Sent / Drafts rows show the other people). */
  ownMailboxes?: readonly OwnIdentity[] | null;
  openId?: string;
  activeId?: string;
  onActiveChange: (id: string) => void;
  selection: ReadonlySet<string>;
  onSelectionChange: (next: Set<string>) => void;
  onOpen: (thread: ThreadSummary) => void;
  hrefFor: (threadId: string) => string;
  onClearSearch: () => void;
  onFilterChange: (next: ListFilter | undefined) => void;
  onClearFilter: () => void;
}

export function ThreadList({
  id,
  data,
  actions,
  folder,
  labelId,
  search,
  filter,
  title,
  subtitle,
  labels,
  labelHrefFor,
  ownMailboxes,
  openId,
  activeId,
  onActiveChange,
  selection,
  onSelectionChange,
  onOpen,
  hrefFor,
  onClearSearch,
  onFilterChange,
  onClearFilter,
}: ThreadListProps) {
  const { backend, session, settings, t, lang } = useApp();
  const mode = backend.mode;
  const fallbackId = useId();
  const listId = id ?? fallbackId;
  const compact = settings.density === "compact";
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);
  const { confirmEmpty, setConfirmEmpty, isEmptying, emptyCurrentFolder } =
    useEmptyFolder({ folder, data, onSelectionChange });

  const threads = useMemo(
    () =>
      filter
        ? data.threads.filter((th) => matchesListFilter(th, filter))
        : data.threads,
    [data.threads, filter],
  );
  const order = useMemo(() => threads.map((th) => th.id), [threads]);
  const labelMap = useMemo(
    () => new Map(labels.map((l) => [l.id, l] as const)),
    [labels],
  );
  let effectiveActive = order[0];
  if (activeId && order.includes(activeId)) effectiveActive = activeId;
  else if (openId && order.includes(openId)) effectiveActive = openId;

  const askDeleteForever = useCallback(
    (ids: string[]) => setConfirmDelete(ids),
    [],
  );
  const cb = useRowCallbacks({
    order,
    selection,
    onSelectionChange,
    onActiveChange,
    onOpen,
    actions,
    folder,
    mode,
    askDeleteForever,
  });
  const { scrollerRef, sentinelRef, focusInsideRef } = useListEffects({
    data,
    filter,
    shownCount: threads.length,
    order,
    effectiveActive,
    selection,
    onSelectionChange,
  });

  const selectedIds = useMemo(
    () => order.filter((tid) => selection.has(tid)),
    [order, selection],
  );
  const selectedThreads = useMemo(
    () => threads.filter((th) => selection.has(th.id)),
    [threads, selection],
  );
  const clear = () => onSelectionChange(new Set());

  const toMode = showsRecipients(folder);
  // Day headings only where the list is sorted by date.
  const showGroups = folder !== "scheduled" && folder !== "snoozed" && !search;
  const showChips = settings.style === "taunus" && !!labelHrefFor && labels.length > 0;
  const showEmptyFolder = canEmptyFolder(folder, {
    labelId,
    search,
    filter,
    count: threads.length,
  });

  const onListKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && selection.size > 0) {
      e.preventDefault();
      clear();
    }
  };

  return (
    <section
      id={listId}
      className={styles.list}
      aria-labelledby={selectedIds.length === 0 ? `${listId}-title` : undefined}
      aria-label={selectedIds.length > 0 ? title : undefined}
      onKeyDown={onListKeyDown}
      onFocus={() => {
        focusInsideRef.current = true;
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          focusInsideRef.current = false;
      }}
    >
      <ThreadListHeader
        listId={listId}
        data={data}
        title={title}
        subtitle={subtitle}
        filter={filter}
        onFilterChange={onFilterChange}
        order={order}
        onSelectionChange={onSelectionChange}
        showEmptyFolder={showEmptyFolder}
        onEmptyFolder={() => setConfirmEmpty(true)}
        folder={folder}
        labels={labels}
        actions={actions}
        selectedIds={selectedIds}
        selectedThreads={selectedThreads}
        onClear={clear}
        onDeleteForever={askDeleteForever}
      />
      {showChips && (
        <nav
          aria-label={t("list.labelFilter")}
          className={styles.chips}
          data-part="label-chips"
        >
          <Link
            prefetch={false}
            href={labelHrefFor!(null)}
            className={styles.labelChipLink}
            aria-current={!labelId ? "page" : undefined}
          >
            {t("list.labelAll")}
          </Link>
          {labels.map((l) => (
            <Link
              key={l.id}
              prefetch={false}
              href={labelHrefFor!(l.id)}
              className={styles.labelChipLink}
              aria-current={labelId === l.id ? "page" : undefined}
            >
              <span
                className={styles.labelChipDot}
                style={{ background: l.color }}
                aria-hidden="true"
              />
              {l.name}
            </Link>
          ))}
        </nav>
      )}
      <div ref={scrollerRef} className={styles.scroller} data-list-scroller="">
        {mode === "live" && session && folder === "inbox" && !labelId && !search && (
          <NotificationBanner key={session.userId} userId={session.userId} />
        )}
        {showEmptyFolder && folder === "trash" && (
          <div className={styles.trashNotice}>
            <span>{t("list.trashNotice")}</span>
            <span aria-hidden="true">·</span>
            <Button
              size="sm"
              variant="ghost"
              className={styles.dangerGhost}
              onClick={() => setConfirmEmpty(true)}
            >
              {t("list.emptyTrash")}
            </Button>
          </div>
        )}
        <ThreadListBody
          listId={listId}
          title={title}
          shownCount={threads.length}
          hasSelection={selectedIds.length > 0}
          sentinelRef={sentinelRef}
          data={data}
          folder={folder}
          labelId={labelId}
          search={search}
          filter={filter}
          onClearSearch={onClearSearch}
          onClearFilter={onClearFilter}
        >
          {threads.map((th, i) => {
            const group = showGroups ? dayGroup(th.lastMessageAt) : null;
            const head =
              group && (i === 0 || group !== dayGroup(threads[i - 1]!.lastMessageAt));
            return (
            <Fragment key={th.id}>
            {head && (
              <li role="presentation" className={styles.groupHead} data-part="group-head">
                {t(`list.group.${group}`)}
              </li>
            )}
            <ThreadRow
              thread={th}
              href={hrefFor(th.id)}
              folder={folder}
              mode={mode}
              active={th.id === effectiveActive}
              open={th.id === openId}
              selected={selection.has(th.id)}
              selectionMode={selection.size > 0}
              compact={compact}
              labels={labelMap}
              extras={data.extras[th.id]}
              recipients={recipientsFor(th, {
                extras: data.extras,
                toMode,
                ownMailboxes,
              })}
              lang={lang}
              t={t}
              cb={cb}
            />
            </Fragment>
            );
          })}
        </ThreadListBody>
      </div>
      {confirmDelete && (
        <DeleteForeverDialog
          count={confirmDelete.length}
          onClose={() => setConfirmDelete(null)}
          onConfirm={() => {
            const ids = confirmDelete;
            setConfirmDelete(null);
            onSelectionChange(new Set());
            void actions.deleteForever(ids);
          }}
        />
      )}
      {confirmEmpty && (folder === "spam" || folder === "trash") && (
        <EmptyFolderDialog
          folder={folder}
          isEmptying={isEmptying}
          onClose={() => setConfirmEmpty(false)}
          onConfirm={() => void emptyCurrentFolder()}
        />
      )}
    </section>
  );
}

/** Day bucket of a thread: today, yesterday or earlier. */
function dayGroup(iso: string): "today" | "yesterday" | "earlier" {
  const d = new Date(iso);
  const now = new Date();
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(now) - start(d)) / 86400000);
  return diff <= 0 ? "today" : diff === 1 ? "yesterday" : "earlier";
}
