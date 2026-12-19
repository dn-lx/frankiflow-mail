"use client";

// Adds or removes a label on threads, with Undo. Used by useThreadActions.

import { useCallback } from "react";
import type { ThreadActions } from "./thread-action-types";
import type { ActionContext } from "./use-action-context";

export function useLabelAction({
  backend,
  toast,
  ref,
  written,
  fail,
  loadThreads,
}: ActionContext): ThreadActions["setLabel"] {
  return useCallback(
    (ids: readonly string[], labelId: string, add: boolean) => {
      if (ids.length === 0) return;
      const { data: d, labelId: viewLabel } = ref.current;
      const label = ref.current.labels.find((l) => l.id === labelId);
      const removes = !add && viewLabel === labelId;
      if (removes) ref.current.onRemoved(ids);
      const clear = removes
        ? d.hide(ids)
        : d.override(ids, (th) => ({
            labelIds: add
              ? Array.from(new Set([...th.labelIds, labelId]))
              : th.labelIds.filter((l) => l !== labelId),
          }));
      let undone = false;
      const work = (async (): Promise<string[]> => {
        const msgs = (await loadThreads(ids)).filter(
          (m) => m.labelIds.includes(labelId) !== add,
        );
        if (msgs.length === 0) return [];
        const changed = msgs.map((m) => m.id);
        await backend.updateMessages(
          changed,
          add ? { labelIdsAdd: [labelId] } : { labelIdsRemove: [labelId] },
        );
        return changed;
      })();
      work.then(
        async () => {
          written();
          if (undone) return;
          await ref.current.data.refresh().catch(() => undefined);
          clear();
        },
        (err: unknown) => {
          clear();
          fail(err);
        },
      );
      const undo = async () => {
        try {
          const changed = await work;
          if (changed.length) {
            await backend.updateMessages(
              changed,
              add ? { labelIdsRemove: [labelId] } : { labelIdsAdd: [labelId] },
            );
          }
          toast({ message: ref.current.t("list.done.undone") });
        } catch (err) {
          fail(err, "list.undoFailed");
        } finally {
          ref.current.data.refresh().catch(() => undefined);
        }
      };
      const name = label?.name ?? "";
      toast({
        tone: "success",
        message: ref.current.t(
          add ? "list.done.labelAdd" : "list.done.labelRemove",
          { label: name },
        ),
        actionLabel: ref.current.t("common.undo"),
        onAction: () => {
          undone = true;
          clear();
          void undo();
        },
      });
    },
    [backend, toast, ref, written, fail, loadThreads],
  );
}
