"use client";

// Actions that take threads out of a folder: archive, delete, spam, move and snooze,
// each with Undo. Used by useThreadActions.

import { useCallback } from "react";
import type { MailBackend, Message, MessagePatch } from "@/lib/backend/types";
import {
  groupBy,
  messagesToMove,
  staysInView,
  type ConcreteFolder,
} from "@/lib/mail/threads";
import {
  invertDelta,
  unreadCounted,
  type CountDelta,
  type ThreadActions,
} from "./thread-action-types";
import type { ActionContext } from "./use-action-context";

type Prev = {
  id: string;
  folder: Message["folder"];
  snoozedUntil: string | null;
};

type MoveActions = Pick<
  ThreadActions,
  "archive" | "trash" | "spam" | "move" | "snooze"
>;

/** Puts moved messages back, one write per previous folder and snooze time. */
async function restoreMessages(
  backend: MailBackend,
  prev: Prev[],
): Promise<void> {
  const groups = groupBy(prev, (p) => `${p.folder}|${p.snoozedUntil ?? ""}`);
  for (const group of groups.values()) {
    const first = group[0] as Prev;
    await backend.updateMessages(
      group.map((p) => p.id),
      { folder: first.folder, snoozedUntil: first.snoozedUntil },
    );
  }
}

/** Moves threads optimistically and offers Undo. */
function useMoveTo({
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
    (
      ids: readonly string[],
      target: ConcreteFolder | "snooze",
      message: string,
      until?: string,
    ) => {
      if (ids.length === 0) return;
      const { data: d, folder: view } = ref.current;
      const dest: ConcreteFolder = target === "snooze" ? "snoozed" : target;
      // Scheduled -> Drafts is "cancel scheduled send" (see cancelScheduled), never a plain move.
      if (view === "scheduled" && dest === "drafts") return;
      const removes = !staysInView(view, dest);
      // Sidebar counts move with the threads right away (the fetch after the write corrects them).
      const unread = unreadOf(ids);
      const delta: CountDelta = {};
      if (unread > 0 && unreadCounted(view) && view !== dest) {
        delta[view] = -unread;
        if (unreadCounted(dest)) delta[dest] = unread;
      }
      countDelta(delta);
      if (removes) ref.current.onRemoved(ids);
      const unhide = removes ? d.hide(ids) : () => undefined;
      let undone = false;

      const work = (async (): Promise<Prev[]> => {
        const msgs = messagesToMove(await loadThreads(ids), view, target);
        if (msgs.length === 0) return [];
        const prev = msgs.map((m) => ({
          id: m.id,
          folder: m.folder,
          snoozedUntil: m.snoozedUntil ?? null,
        }));
        const patch: MessagePatch =
          target === "snooze"
            ? { folder: "snoozed", snoozedUntil: until ?? null }
            : { folder: target };
        if (target !== "snooze" && view === "snoozed")
          patch.snoozedUntil = null;
        await backend.updateMessages(
          msgs.map((m) => m.id),
          patch,
        );
        return prev;
      })();

      const undo = async (prev: Prev[]) => {
        try {
          await restoreMessages(backend, prev);
          // Counts go back only once the restore has succeeded.
          countDelta(invertDelta(delta));
          toast({ message: ref.current.t("list.done.undone") });
        } catch (err) {
          fail(err, "list.undoFailed");
        } finally {
          written();
          ref.current.data.refresh().catch(() => undefined);
        }
      };

      work.then(
        async (prev) => {
          written();
          if (undone) return;
          toast({
            tone: "success",
            message,
            actionLabel:
              prev.length > 0 ? ref.current.t("common.undo") : undefined,
            onAction:
              prev.length > 0
                ? () => {
                    undone = true;
                    void undo(prev);
                  }
                : undefined,
          });
          await ref.current.data.refresh().catch(() => undefined);
          unhide();
        },
        (err: unknown) => {
          unhide();
          countDelta(invertDelta(delta));
          fail(err);
          written();
          ref.current.data.refresh().catch(() => undefined);
        },
      );
    },
    [backend, toast, ref, written, countDelta, unreadOf, fail, loadThreads],
  );
}

/** `cancelScheduled` handles the one move that is not a move: Scheduled to Drafts. */
export function useMoveActions(
  context: ActionContext,
  cancelScheduled: ThreadActions["cancelScheduled"],
): MoveActions {
  const { ref, countText } = context;
  const moveTo = useMoveTo(context);

  const archive = useCallback(
    (ids: readonly string[]) =>
      moveTo(
        ids,
        "archive",
        ref.current.t("list.done.archive", { count: countText(ids.length) }),
      ),
    [moveTo, ref, countText],
  );
  const trash = useCallback(
    (ids: readonly string[]) =>
      moveTo(
        ids,
        "trash",
        ref.current.t("list.done.trash", { count: countText(ids.length) }),
      ),
    [moveTo, ref, countText],
  );
  const spam = useCallback(
    (ids: readonly string[]) =>
      moveTo(
        ids,
        "spam",
        ref.current.t("list.done.spam", { count: countText(ids.length) }),
      ),
    [moveTo, ref, countText],
  );
  const move = useCallback(
    (ids: readonly string[], target: ConcreteFolder) => {
      if (ref.current.folder === "scheduled" && target === "drafts") {
        cancelScheduled(ids);
        return;
      }
      moveTo(
        ids,
        target,
        ref.current.t("list.done.move", {
          count: countText(ids.length),
          folder: ref.current.t(`folder.${target}`),
        }),
      );
    },
    [moveTo, ref, countText, cancelScheduled],
  );
  const snooze = useCallback(
    (ids: readonly string[], isoUntil: string) => {
      const time = new Intl.DateTimeFormat(
        ref.current.lang === "de" ? "de-DE" : "en-GB",
        {
          weekday: "short",
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        },
      ).format(new Date(isoUntil));
      moveTo(
        ids,
        "snooze",
        ref.current.t("list.done.snooze", {
          count: countText(ids.length),
          time,
        }),
        isoUntil,
      );
    },
    [moveTo, ref, countText],
  );

  return { archive, trash, spam, move, snooze };
}
