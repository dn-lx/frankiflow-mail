// Builds the Move, Label and More menus, and decides which buttons still fit in the toolbar.
import { SetStateAction, Dispatch, useMemo } from "react";
import { buildSnoozeOptions } from "@/components/list/snooze-menu";
import { type MenuItem } from "@/components/ui";
import "./strings";
import { Label, Message, Priority } from "@/lib/backend/types";
import { TranslateVars, Lang } from "@/lib/i18n";
import { ToolbarStage } from "./toolbar-layout";

export function useReaderMenus({
  t,
  moveThread,
  labels,
  threadLabelIds,
  handleToggleLabel,
  toolbarStage,
  lang,
  handleSnooze,
  setCustomSnoozeOpen,
  handleMarkUnread,
  isSpam,
  messages,
  setShowEarlier,
  setExpansion,
  isPinned,
  handleTogglePin,
  priority,
  handlePriority,
  handlePrint,
  onNavigate,
}: {
  t: (key: string, vars?: TranslateVars | undefined) => string;
  moveThread: (
    targetFolder:
      | "snoozed"
      | "inbox"
      | "sent"
      | "drafts"
      | "scheduled"
      | "archive"
      | "spam"
      | "trash",
    toastKey: string,
    folderLabel?: string | undefined,
  ) => Promise<void>;
  labels: Label[];
  threadLabelIds: Set<string>;
  handleToggleLabel: (labelId: string) => Promise<void>;
  toolbarStage: ToolbarStage;
  lang: Lang;
  handleSnooze: (isoUntil: string) => Promise<void>;
  setCustomSnoozeOpen: Dispatch<SetStateAction<boolean>>;
  handleMarkUnread: () => Promise<void>;
  isSpam: boolean;
  messages: Message[];
  setShowEarlier: Dispatch<SetStateAction<boolean>>;
  setExpansion: Dispatch<
    SetStateAction<{ expanded: boolean; version: number } | undefined>
  >;
  isPinned: boolean;
  handleTogglePin: () => Promise<void>;
  priority: Priority;
  handlePriority: (next: Priority) => Promise<void>;
  handlePrint: () => void;
  onNavigate: (dir: "next" | "prev") => void;
}) {
  const moveItems: MenuItem[] = useMemo(
    () => [
      {
        id: "move-inbox",
        label: t("reader.folder.inbox"),
        icon: "inbox",
        onSelect: () =>
          void moveThread(
            "inbox",
            "reader.toast.moved",
            t("reader.folder.inbox"),
          ),
      },
      {
        id: "move-archive",
        label: t("reader.folder.archive"),
        icon: "archive",
        onSelect: () =>
          void moveThread(
            "archive",
            "reader.toast.moved",
            t("reader.folder.archive"),
          ),
      },
      {
        id: "move-spam",
        label: t("reader.folder.spam"),
        icon: "alert",
        onSelect: () =>
          void moveThread(
            "spam",
            "reader.toast.moved",
            t("reader.folder.spam"),
          ),
      },
      {
        id: "move-trash",
        label: t("reader.folder.trash"),
        icon: "trash",
        danger: true,
        onSelect: () =>
          void moveThread(
            "trash",
            "reader.toast.moved",
            t("reader.folder.trash"),
          ),
      },
    ],
    [moveThread, t],
  );

  const labelItems: MenuItem[] = useMemo(
    () =>
      labels.map((l) => ({
        id: `label-${l.id}`,
        label: l.name,
        checked: threadLabelIds.has(l.id),
        onSelect: () => void handleToggleLabel(l.id),
      })),
    [labels, threadLabelIds, handleToggleLabel],
  );

  const showSnoozeInline = toolbarStage >= 1;
  const showUnreadInline = toolbarStage >= 2;
  const showSpamInline = toolbarStage >= 3;
  const showMoveAndLabelsInline = toolbarStage >= 4;

  const moreItems: MenuItem[] = useMemo(() => {
    const items: MenuItem[] = [];

    // Overflowed primary/secondary toolbar actions in priority order:
    // snooze, mark unread, spam, move/label
    if (!showSnoozeInline) {
      for (const option of buildSnoozeOptions(t, lang, new Date())) {
        items.push({
          id: `ov-snooze-${option.id}`,
          icon: option.date ? "alarm" : "edit",
          label: `${t("reader.snooze")}: ${option.label}`,
          onSelect: () =>
            option.date
              ? void handleSnooze(option.date.toISOString())
              : setCustomSnoozeOpen(true),
        });
      }
    }

    if (!showUnreadInline) {
      items.push({
        id: "unread",
        label: t("reader.markUnread"),
        onSelect: () => void handleMarkUnread(),
      });
    }

    if (!showSpamInline) {
      items.push({
        id: "ov-spam",
        icon: "alert",
        label: t(isSpam ? "reader.notSpam" : "reader.spam"),
        onSelect: () =>
          void moveThread(
            isSpam ? "inbox" : "spam",
            isSpam ? "reader.toast.notSpam" : "reader.toast.spam",
          ),
      });
    }

    if (!showMoveAndLabelsInline) {
      if (items.length > 0) items.push({ id: "sep-ov-move", separator: true });
      for (const m of moveItems) {
        if ("separator" in m) continue;
        items.push({
          ...m,
          id: `ov-${m.id}`,
          label: `${t("reader.move")}: ${m.label}`,
        });
      }
      if (labelItems.length > 0) {
        items.push({ id: "sep-ov-labels", separator: true });
        for (const l of labelItems) {
          if ("separator" in l) continue;
          items.push({
            ...l,
            id: `ov-${l.id}`,
            icon: "tag",
          });
        }
      }
    }

    if (items.length > 0) {
      items.push({ id: "sep-ov-end", separator: true });
    }

    items.push(
      {
        id: "expand-all",
        label: t("reader.expandAll"),
        disabled: messages.length < 2,
        onSelect: () => {
          setShowEarlier(true);
          setExpansion((prev) => ({
            expanded: true,
            version: (prev?.version ?? 0) + 1,
          }));
        },
      },
      {
        id: "collapse-all",
        label: t("reader.collapseAll"),
        disabled: messages.length < 2,
        onSelect: () => {
          setShowEarlier(false);
          setExpansion((prev) => ({
            expanded: false,
            version: (prev?.version ?? 0) + 1,
          }));
        },
      },
      {
        id: "pin",
        label: t(isPinned ? "reader.unpin" : "reader.pin"),
        icon: "pin",
        checked: isPinned,
        onSelect: () => void handleTogglePin(),
      },
      {
        id: "prio-high",
        label: t("reader.priority.high"),
        checked: priority === "high",
        onSelect: () => void handlePriority("high"),
      },
      {
        id: "prio-normal",
        label: t("reader.priority.normal"),
        checked: priority === "normal",
        onSelect: () => void handlePriority("normal"),
      },
      {
        id: "prio-low",
        label: t("reader.priority.low"),
        checked: priority === "low",
        onSelect: () => void handlePriority("low"),
      },
      { id: "sep-1", separator: true },
    );

    if (showUnreadInline) {
      items.push({
        id: "unread",
        label: t("reader.markUnread"),
        onSelect: () => void handleMarkUnread(),
      });
    }

    items.push(
      {
        id: "print",
        label: t("reader.print"),
        icon: "file",
        onSelect: handlePrint,
      },
      { id: "sep-2", separator: true },
      {
        id: "prev",
        label: t("reader.prev"),
        icon: "chevron-left",
        shortcut: "k",
        onSelect: () => onNavigate("prev"),
      },
      {
        id: "next",
        label: t("reader.next"),
        icon: "chevron-right",
        shortcut: "j",
        onSelect: () => onNavigate("next"),
      },
    );

    return items;
  }, [
    showSnoozeInline,
    showUnreadInline,
    showSpamInline,
    showMoveAndLabelsInline,
    t,
    lang,
    handleSnooze,
    handleMarkUnread,
    isSpam,
    moveThread,
    moveItems,
    labelItems,
    isPinned,
    handleTogglePin,
    priority,
    handlePriority,
    handlePrint,
    onNavigate,
    messages.length,
  ]);

  return {
    showSnoozeInline,
    showUnreadInline,
    showSpamInline,
    showMoveAndLabelsInline,
    moveItems,
    labelItems,
    moreItems,
  };
}
