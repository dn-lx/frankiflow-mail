// The entries of the bulk bar's "more" menu: everything beyond archive, delete and
// read, so the bar fits a 320px column. Used by BulkBar.

import type { IconName, MenuItem } from "@/components/ui";
import type { Folder, Label, ThreadSummary } from "@/lib/backend/types";
import type { TranslateVars } from "@/lib/i18n";
import {
  bulkSelectionState,
  canCancelScheduled,
  MOVE_TARGETS,
  type BackendMode,
  type ConcreteFolder,
} from "./logic";
import type { ThreadActions } from "./use-thread-actions";

interface Options {
  folder: Folder;
  mode: BackendMode;
  labels: Label[];
  selectedIds: string[];
  selectedThreads: ThreadSummary[];
  actions: ThreadActions;
  t: (key: string, vars?: TranslateVars) => string;
  /** Wraps an action so it clears the selection, then runs on the selected ids. */
  bulk: (fn: (ids: string[]) => void) => () => void;
  clear: () => void;
}

const MOVE_ICONS: Partial<Record<ConcreteFolder, IconName>> = {
  inbox: "inbox",
  archive: "archive",
  spam: "alert",
};

function labelEntries({
  labels,
  selectedIds,
  selectedThreads,
  actions,
  t,
}: Options): MenuItem[] {
  if (!labels.length)
    return [
      {
        id: "none",
        label: t("list.noLabels"),
        disabled: true,
        onSelect: () => undefined,
      },
    ];
  return labels.map((l) => {
    const all =
      selectedThreads.length > 0 &&
      selectedThreads.every((th) => th.labelIds.includes(l.id));
    return {
      id: `label-${l.id}`,
      label: l.name,
      checked: all,
      onSelect: () => actions.setLabel(selectedIds, l.id, !all),
    };
  });
}

export function bulkMenuItems(options: Options): MenuItem[] {
  const { folder, mode, selectedThreads, actions, t, bulk, clear } = options;
  const { anyUnread, allPinned, allImportant } =
    bulkSelectionState(selectedThreads);
  return [
    ...(canCancelScheduled(folder, mode)
      ? [
          {
            id: "cancel-scheduled",
            icon: "x" as const,
            label: t("list.cancelScheduled"),
            onSelect: bulk((ids) => actions.cancelScheduled(ids)),
          },
        ]
      : []),
    {
      id: "unread",
      icon: "inbox",
      label: anyUnread ? t("list.markUnread") : t("list.markRead"),
      onSelect: bulk((ids) => actions.setRead(ids, !anyUnread)),
    },
    {
      id: "pin",
      icon: "pin",
      label: allPinned ? t("list.unpin") : t("list.pin"),
      onSelect: bulk((ids) => actions.setPinned(ids, !allPinned)),
    },
    {
      id: "important",
      icon: "alert",
      label: allImportant ? t("list.notImportant") : t("list.markImportant"),
      onSelect: bulk((ids) =>
        actions.setPriority(ids, allImportant ? "normal" : "high"),
      ),
    },
    ...(folder !== "spam" && folder !== "trash"
      ? [
          {
            id: "spam",
            icon: "alert" as const,
            label: t("list.spam"),
            onSelect: bulk((ids) => actions.spam(ids)),
          },
        ]
      : []),
    { id: "sep1", separator: true },
    ...MOVE_TARGETS.filter((f) => f !== folder).map<MenuItem>((f) => ({
      id: `move-${f}`,
      icon: MOVE_ICONS[f] ?? "trash",
      label: t("list.moveTo", { folder: t(`folder.${f}`) }),
      onSelect: bulk((ids) => actions.move(ids, f)),
    })),
    { id: "sep2", separator: true },
    ...labelEntries(options).map<MenuItem>((item) =>
      "separator" in item
        ? item
        : {
            ...item,
            icon: "tag",
            label: item.disabled
              ? item.label
              : t("list.labelItem", { label: item.label }),
          },
    ),
    { id: "sep3", separator: true },
    {
      id: "clear",
      icon: "x",
      label: t("list.clearSelection"),
      onSelect: clear,
    },
  ];
}
