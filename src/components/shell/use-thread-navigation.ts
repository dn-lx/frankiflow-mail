"use client";

// Opening a thread, going back to the list, stepping to the neighbour and what
// happens to the open thread when it leaves the list. Used by AppShell.

import { useCallback, useRef, type MutableRefObject } from "react";
import { useComposer } from "@/components/composer";
import { focusThreadRow } from "@/components/list";
import { useApp } from "@/components/providers/app-provider";
import { useToast } from "@/components/ui";
import type { ThreadSummary } from "@/lib/backend/types";
import { describeError } from "@/lib/i18n";
import { neighbourId, successorId } from "@/lib/mail/threads";
import type { ShellState } from "./shell-state";

interface Options {
  stateRef: MutableRefObject<ShellState>;
  composerRef: MutableRefObject<ReturnType<typeof useComposer>>;
  setActiveId: (id: string | undefined) => void;
}

export function useThreadNavigation({
  stateRef,
  composerRef,
  setActiveId,
}: Options) {
  const { backend, lang } = useApp();
  const toast = useToast();
  const openedFromList = useRef(false);

  /** Moves the open / focused thread on before threads disappear from the list. */
  const onRemoved = useCallback(
    (ids: readonly string[]) => {
      const cur = stateRef.current;
      const next = successorId(cur.order, ids);
      if (cur.view.threadId && ids.includes(cur.view.threadId)) {
        cur.navigate(
          { threadId: cur.isPhone ? null : (next ?? null) },
          { replace: true },
        );
      }
      if (cur.activeId && ids.includes(cur.activeId)) setActiveId(next);
    },
    [stateRef, setActiveId],
  );

  const openDraft = useCallback(
    (threadId: string) => {
      backend
        .getThread(threadId)
        .then((msgs) => {
          const draft = [...msgs]
            .reverse()
            .find((m) => m.direction === "draft" || m.folder === "drafts");
          if (draft)
            composerRef.current.open({
              mode: "draft",
              draftId: draft.id,
              message: draft,
              mailboxId: draft.mailboxId,
            });
          else stateRef.current.navigate({ threadId });
        })
        .catch((err: unknown) =>
          toast({ tone: "error", message: describeError(lang, err) }),
        );
    },
    [backend, lang, toast, stateRef, composerRef],
  );

  const openThread = useCallback(
    (thread: ThreadSummary) => {
      const cur = stateRef.current;
      setActiveId(thread.id);
      if (cur.view.folder === "drafts") {
        openDraft(thread.id);
        return;
      }
      if (cur.view.threadId === thread.id) return;
      // First open from the list pushes a history entry; moving between threads replaces it.
      const replace = !!cur.view.threadId;
      if (!replace) openedFromList.current = true;
      cur.navigate({ threadId: thread.id }, { replace });
    },
    [openDraft, stateRef, setActiveId],
  );

  const backToList = useCallback(() => {
    const cur = stateRef.current;
    const id = cur.view.threadId;
    if (!id) return;
    if (openedFromList.current) {
      openedFromList.current = false;
      window.history.back();
    } else {
      cur.navigate({ threadId: null }, { replace: true });
    }
    window.setTimeout(() => focusThreadRow(id), 60);
  }, [stateRef]);

  const navigateThread = useCallback(
    (dir: "next" | "prev") => {
      const cur = stateRef.current;
      const id = neighbourId(cur.order, cur.view.threadId ?? cur.activeId, dir);
      if (id) {
        setActiveId(id);
        if (cur.view.threadId)
          cur.navigate({ threadId: id }, { replace: true });
        if (
          dir === "next" &&
          cur.order.indexOf(id) >= cur.order.length - 3 &&
          cur.data.hasMore
        )
          cur.data.loadMore();
      } else if (dir === "next" && cur.data.hasMore) {
        cur.data.loadMore();
      }
    },
    [stateRef, setActiveId],
  );

  const onReaderRemoved = useCallback(() => {
    const cur = stateRef.current;
    const id = cur.view.threadId;
    if (!id) return;
    onRemoved([id]);
    cur.reloadCounts();
    const unhide = cur.data.hide([id]);
    cur.data
      .refresh()
      .catch(() => undefined)
      .finally(unhide);
  }, [onRemoved, stateRef]);

  return { onRemoved, openThread, backToList, navigateThread, onReaderRemoved };
}
