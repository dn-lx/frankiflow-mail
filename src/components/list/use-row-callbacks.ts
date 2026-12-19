"use client";

// The actions a thread row can trigger, as one stable object so memoised rows are
// not redrawn. Used by ThreadList.

import { useCallback, useMemo, useRef } from "react";
import type { Folder, ThreadSummary } from "@/lib/backend/types";
import { neighbourId, rangeIds } from "@/lib/mail/threads";
import { focusThreadRow } from "./focus-thread-row";
import { isDeleteForever, primaryActionFor, type BackendMode } from "./logic";
import { runPrimaryAction } from "./run-primary-action";
import type { RowCallbacks } from "./thread-row";
import type { ThreadActions } from "./use-thread-actions";

interface Options {
  order: string[];
  selection: ReadonlySet<string>;
  onSelectionChange: (next: Set<string>) => void;
  onActiveChange: (id: string) => void;
  onOpen: (thread: ThreadSummary) => void;
  actions: ThreadActions;
  folder: Folder;
  mode: BackendMode;
  askDeleteForever: (ids: string[]) => void;
}

export function useRowCallbacks(options: Options): RowCallbacks {
  const { askDeleteForever } = options;
  // Latest values for stable row callbacks (rows are memoised).
  const live = useRef(options);
  live.current = options;
  const anchorRef = useRef<string | null>(null);

  const toggleSelect = useCallback((tid: string, shift: boolean) => {
    const { order, selection, onSelectionChange } = live.current;
    const next = new Set(selection);
    if (shift && anchorRef.current && anchorRef.current !== tid) {
      for (const r of rangeIds(order, anchorRef.current, tid)) next.add(r);
    } else if (next.has(tid)) next.delete(tid);
    else next.add(tid);
    anchorRef.current = tid;
    onSelectionChange(next);
  }, []);

  return useMemo<RowCallbacks>(
    () => ({
      open: (thread) => live.current.onOpen(thread),
      toggleSelect,
      focusRow: (tid) => live.current.onActiveChange(tid),
      moveFocus: (tid, dir) => {
        const o = live.current.order;
        let target: string | undefined;
        if (dir === "first") target = o[0];
        else if (dir === "last") target = o[o.length - 1];
        else target = neighbourId(o, tid, dir);
        if (!target) return;
        live.current.onActiveChange(target);
        focusThreadRow(target);
      },
      archive: (tid) => {
        const { folder, mode, actions } = live.current;
        const primary = primaryActionFor(folder, mode);
        if (primary) runPrimaryAction(actions, folder, primary, [tid]);
      },
      trash: (tid) => {
        if (isDeleteForever(live.current.folder)) askDeleteForever([tid]);
        else live.current.actions.trash([tid]);
      },
      setRead: (tid, read) => live.current.actions.setRead([tid], read),
      setStarred: (tid, starred) =>
        live.current.actions.setStarred([tid], starred),
      snooze: (tid, iso) => live.current.actions.snooze([tid], iso),
    }),
    [askDeleteForever, toggleSelect],
  );
}
