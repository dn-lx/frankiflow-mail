"use client";

// What happens when you archive, delete, snooze, star or label conversations from
// the list. The screen changes immediately, the change is then saved, and moves
// offer an Undo button.

import { useMemo } from "react";
import type { ThreadActionOptions, ThreadActions } from "./thread-action-types";
import { useActionContext } from "./use-action-context";
import { useFlagActions } from "./use-flag-actions";
import { useLabelAction } from "./use-label-action";
import { useMoveActions } from "./use-move-actions";
import { useRemovalActions } from "./use-removal-actions";

export type { CountDelta, ThreadActions } from "./thread-action-types";

export function useThreadActions(options: ThreadActionOptions): ThreadActions {
  const context = useActionContext(options);
  const { cancelScheduled, deleteForever } = useRemovalActions(context);
  const { archive, trash, spam, move, snooze } = useMoveActions(
    context,
    cancelScheduled,
  );
  const { setRead, setStarred, setPinned, setPriority } =
    useFlagActions(context);
  const setLabel = useLabelAction(context);

  return useMemo(
    () => ({
      archive,
      trash,
      spam,
      move,
      snooze,
      setRead,
      setStarred,
      setPinned,
      setPriority,
      setLabel,
      deleteForever,
      cancelScheduled,
    }),
    [
      archive,
      trash,
      spam,
      move,
      snooze,
      setRead,
      setStarred,
      setPinned,
      setPriority,
      setLabel,
      deleteForever,
      cancelScheduled,
    ],
  );
}
