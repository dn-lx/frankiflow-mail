"use client";

// Actions that change flags and keep threads in place: read, star, pin and
// importance. Used by useThreadActions.

import { useCallback } from "react";
import type { Priority } from "@/lib/backend/types";
import {
  unreadCounted,
  type CountDelta,
  type ThreadActions,
} from "./thread-action-types";
import type { ActionContext } from "./use-action-context";

type FlagActions = Pick<
  ThreadActions,
  "setRead" | "setStarred" | "setPinned" | "setPriority"
>;

function useSetRead({
  backend,
  toast,
  ref,
  written,
  countDelta,
  unreadOf,
  fail,
  loadThreads,
}: ActionContext) {
  return useCallback(
    (ids: readonly string[], read: boolean) => {
      if (ids.length === 0) return;
      const d = ref.current.data;
      const view = ref.current.folder;
      const threads = d.threads.filter((th) => ids.includes(th.id));
      if (unreadCounted(view)) {
        const change = read
          ? -unreadOf(ids)
          : threads.filter((th) => th.unreadCount === 0).length;
        const delta: CountDelta = {};
        delta[view] = change;
        countDelta(delta);
      }
      const clear = d.override(ids, (th) => ({
        unreadCount: read ? 0 : Math.max(1, th.unreadCount),
      }));
      void (async () => {
        try {
          if (read) {
            const msgs = (await loadThreads(ids)).filter((m) => !m.isRead);
            if (msgs.length)
              await backend.updateMessages(
                msgs.map((m) => m.id),
                { isRead: true },
              );
          } else {
            await backend.updateMessages(
              threads.map((th) => th.latestMessageId),
              { isRead: false },
            );
          }
          toast({
            message: ref.current.t(
              read ? "list.done.read" : "list.done.unread",
            ),
          });
          written();
          await ref.current.data.refresh().catch(() => undefined);
        } catch (err) {
          fail(err);
          written();
        } finally {
          clear();
        }
      })();
    },
    [backend, toast, ref, written, countDelta, unreadOf, fail, loadThreads],
  );
}

function useSetStarred({
  backend,
  ref,
  written,
  fail,
  loadThreads,
}: ActionContext) {
  return useCallback(
    (ids: readonly string[], starred: boolean) => {
      if (ids.length === 0) return;
      const { data: d, folder: view } = ref.current;
      const threads = d.threads.filter((th) => ids.includes(th.id));
      const removes = view === "starred" && !starred;
      if (removes) ref.current.onRemoved(ids);
      const clear = removes
        ? d.hide(ids)
        : d.override(ids, () => ({ isStarred: starred }));
      void (async () => {
        try {
          if (starred) {
            await backend.updateMessages(
              threads.map((th) => th.latestMessageId),
              { isStarred: true },
            );
          } else {
            const msgs = (await loadThreads(ids)).filter((m) => m.isStarred);
            if (msgs.length)
              await backend.updateMessages(
                msgs.map((m) => m.id),
                { isStarred: false },
              );
          }
          written();
          await ref.current.data.refresh().catch(() => undefined);
        } catch (err) {
          fail(err);
        } finally {
          clear();
        }
      })();
    },
    [backend, ref, written, fail, loadThreads],
  );
}

/** Pin and importance apply to every message of the threads. */
function useSetOnAllMessages({
  backend,
  toast,
  ref,
  written,
  fail,
  loadThreads,
}: ActionContext) {
  return useCallback(
    (
      ids: readonly string[],
      patch: { isPinned: boolean } | { priority: Priority },
      doneKey: string,
    ) => {
      if (ids.length === 0) return;
      const clear = ref.current.data.override(ids, () => patch);
      void (async () => {
        try {
          const msgs = await loadThreads(ids);
          if (msgs.length)
            await backend.updateMessages(
              msgs.map((m) => m.id),
              patch,
            );
          toast({ message: ref.current.t(doneKey) });
          written();
          await ref.current.data.refresh().catch(() => undefined);
        } catch (err) {
          fail(err);
        } finally {
          clear();
        }
      })();
    },
    [backend, toast, ref, written, fail, loadThreads],
  );
}

export function useFlagActions(context: ActionContext): FlagActions {
  const setRead = useSetRead(context);
  const setStarred = useSetStarred(context);
  const setOnAllMessages = useSetOnAllMessages(context);
  const setPinned = useCallback(
    (ids: readonly string[], isPinned: boolean) =>
      setOnAllMessages(
        ids,
        { isPinned },
        isPinned ? "list.done.pinned" : "list.done.unpinned",
      ),
    [setOnAllMessages],
  );
  const setPriority = useCallback(
    (ids: readonly string[], priority: Priority) =>
      setOnAllMessages(
        ids,
        { priority },
        priority === "high" ? "list.done.important" : "list.done.notImportant",
      ),
    [setOnAllMessages],
  );
  return { setRead, setStarred, setPinned, setPriority };
}
