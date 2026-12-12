"use client";

// Keeps the list usable while its content changes: infinite scroll, filtered
// auto-loading, focus and selection. Used by ThreadList.

import {
  useEffect,
  useRef,
  type MutableRefObject,
  type RefObject,
} from "react";
import { focusThreadRow } from "./focus-thread-row";
import { shouldAutoLoadFiltered } from "./logic";
import type { ThreadListData } from "./use-thread-list";

interface Options {
  data: ThreadListData;
  filter?: string;
  /** Number of threads left after the client filter. */
  shownCount: number;
  order: string[];
  effectiveActive: string | undefined;
  selection: ReadonlySet<string>;
  onSelectionChange: (next: Set<string>) => void;
}

interface ListRefs {
  scrollerRef: RefObject<HTMLDivElement | null>;
  sentinelRef: RefObject<HTMLLIElement | null>;
  focusInsideRef: MutableRefObject<boolean>;
}

export function useListEffects({
  data,
  filter,
  shownCount,
  order,
  effectiveActive,
  selection,
  onSelectionChange,
}: Options): ListRefs {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLLIElement>(null);
  const focusInsideRef = useRef(false);
  const { hasMore, loadingMore, loadMoreFailed, loadMore } = data;

  // Infinite scroll.
  useEffect(() => {
    const el = sentinelRef.current;
    const root = scrollerRef.current;
    if (!el || !root || !hasMore || loadingMore || loadMoreFailed) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) loadMore();
      },
      { root, rootMargin: "400px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, loadingMore, loadMoreFailed, loadMore, shownCount]);

  // Auto-load next pages when a client filter hides all currently loaded threads.
  useEffect(() => {
    if (
      shouldAutoLoadFiltered({
        filter,
        status: data.status,
        filteredCount: shownCount,
        loadedCount: data.threads.length,
        hasMore,
        loadingMore,
        loadMoreFailed,
      })
    ) {
      loadMore();
    }
  }, [
    filter,
    data.status,
    shownCount,
    data.threads.length,
    hasMore,
    loadingMore,
    loadMoreFailed,
    loadMore,
  ]);

  // If the focused row disappeared (archived, live update), keep focus in the list.
  useEffect(() => {
    if (!focusInsideRef.current || !effectiveActive) return;
    const ae = document.activeElement;
    if (!ae || ae === document.body) focusThreadRow(effectiveActive);
  }, [order, effectiveActive]);

  // Drop selected ids that are no longer listed.
  useEffect(() => {
    if (selection.size === 0) return;
    const present = new Set(order);
    let stale = false;
    for (const sid of selection) if (!present.has(sid)) stale = true;
    if (stale)
      onSelectionChange(
        new Set([...selection].filter((sid) => present.has(sid))),
      );
  }, [order, selection, onSelectionChange]);

  return { scrollerRef, sentinelRef, focusInsideRef };
}
