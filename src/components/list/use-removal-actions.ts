"use client";

// The two actions without Undo: cancel a scheduled send and delete forever. Used by
// useThreadActions.

import { useCallback } from "react";
import { cancelScheduledMessages } from "@/lib/mail/cancel-scheduled";
import { canCancelScheduled } from "./logic";
import type { ThreadActions } from "./thread-action-types";
import type { ActionContext } from "./use-action-context";

type RemovalActions = Pick<ThreadActions, "cancelScheduled" | "deleteForever">;

export function useRemovalActions({
  backend,
  toast,
  ref,
  written,
  countText,
  fail,
  loadThreads,
}: ActionContext): RemovalActions {
  const cancelScheduled = useCallback(
    (ids: readonly string[]) => {
      if (ids.length === 0 || !canCancelScheduled("scheduled", backend.mode))
        return;
      const d = ref.current.data;
      const removes = ref.current.folder === "scheduled";
      if (removes) ref.current.onRemoved(ids);
      const unhide = removes ? d.hide(ids) : () => undefined;
      void (async () => {
        try {
          const cancelled = await cancelScheduledMessages(
            backend,
            await loadThreads(ids),
          );
          toast({
            tone: "success",
            message: ref.current.t("list.done.scheduledCancelled", {
              count: countText(cancelled || ids.length),
            }),
          });
          await ref.current.data.refresh().catch(() => undefined);
        } catch (err) {
          fail(err);
          ref.current.data.refresh().catch(() => undefined);
        } finally {
          written();
          unhide();
        }
      })();
    },
    [backend, toast, ref, written, countText, fail, loadThreads],
  );

  const deleteForever = useCallback(
    async (ids: readonly string[]) => {
      if (ids.length === 0) return;
      const d = ref.current.data;
      ref.current.onRemoved(ids);
      const unhide = d.hide(ids);
      try {
        const msgs = (await loadThreads(ids)).filter(
          (m) => m.folder === "trash" || m.folder === "spam",
        );
        if (msgs.length) await backend.deleteForever(msgs.map((m) => m.id));
        toast({
          tone: "success",
          message: ref.current.t("list.done.deleted", {
            count: countText(ids.length),
          }),
        });
        written();
        await ref.current.data.refresh().catch(() => undefined);
      } catch (err) {
        fail(err);
      } finally {
        unhide();
      }
    },
    [backend, toast, ref, written, countText, fail, loadThreads],
  );

  return { cancelScheduled, deleteForever };
}
